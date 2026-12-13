import re
import logging
from typing import List, Optional
from app.agents.base_agent import BaseAgent
from app.agents.schemas import BlockerOutput, BlockerItem, ActionItem
from app.models.rag import RetrievedChunk

logger = logging.getLogger(__name__)


class BlockerAgent(BaseAgent):
    """Mines meeting notes, standups, and task trackers for blockers, action items, and pending decisions."""

    QUERY_PATTERNS = [
        "action item action items todo next steps assignee deadline owner",
        "blocker blocked pending decision unresolved issue approval waiting roadblock",
        "meeting notes standup discussion task status in progress completed",
        "questions open decisions architecture review escalations"
    ]

    def __init__(self):
        super().__init__(
            agent_id="agent-03-blockers",
            name="Blocker and Action Item Identification Agent",
            role="blocker_action_items_agent"
        )

    def analyze(self, document_ids: Optional[List[str]] = None) -> BlockerOutput:
        chunks = self.retrieve_context(
            query_patterns=self.QUERY_PATTERNS,
            top_k_per_query=12,
            document_ids=document_ids,
            similarity_threshold=0.15
        )

        if not chunks:
            return BlockerOutput(
                pending_decisions=["No pending decisions found in uploaded documents."],
                unresolved_issues=["No unresolved issues documented."],
                blockers=[],
                action_items=[],
                unassigned_tasks=["No task records currently available."],
                recommendations=["Upload meeting notes, sprint retrospectives, or task logs to extract active action items."]
            )

        sources = self.extract_sources_list(chunks)
        context_str = self.build_context_string(chunks)

        system_prompt = (
            "Analyze the retrieved document excerpts and extract: "
            "1. Pending decisions and missing approvals. "
            "2. Unresolved technical issues. "
            "3. Active project blockers with severity and related tasks. "
            "4. Concrete action items with assigned_to, deadline, status (Pending, In Progress, Completed, Blocked, Unassigned), and priority (Low, Medium, High, Urgent). "
            "5. Explicitly identify any unassigned tasks. "
            "Requirements:\n"
            "- Only mark a task as 'Completed' if the documents provide explicit evidence.\n"
            "- If assignee or deadline is missing, use 'Not specified'.\n"
            "Output MUST be valid JSON adhering to the BlockerOutput schema."
        )

        user_prompt = f"Retrieved Project Document Context:\n\n{context_str}\n\nExtract and return BlockerOutput JSON:"

        llm_result = self.llm_service.generate_structured_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            schema_class=BlockerOutput
        )

        if llm_result is not None:
            return llm_result

        all_chunks = self.get_all_document_chunks(document_ids=document_ids) or chunks
        return self._extract_grounded_local(all_chunks, sources)

    def _extract_grounded_local(self, chunks: List[RetrievedChunk], sources: List[str]) -> BlockerOutput:
        pending_decisions: List[str] = []
        unresolved_issues: List[str] = []
        blockers: List[BlockerItem] = []
        action_items: List[ActionItem] = []
        recommendations: List[str] = []

        blocker_idx = 1
        action_idx = 1
        seen_blocker_keys = set()
        seen_action_ids = set()

        doc_texts = {}
        for c in chunks:
            doc_texts[c.document_name] = (doc_texts.get(c.document_name, "") + "\n" + c.content).strip()

        def add_blocker(title: str, desc: str, severity: str, related: str, ev: str, doc_name: str):
            nonlocal blocker_idx
            norm = re.sub(r"\W+", "", desc.lower())[:50]
            if not norm or norm in seen_blocker_keys:
                return
            seen_blocker_keys.add(norm)
            blockers.append(
                BlockerItem(
                    blocker_id=f"BLK-{blocker_idx:02d}",
                    title=title,
                    description=desc,
                    severity=severity,
                    related_task=related,
                    evidence=[f"'{ev}' (Ref: {doc_name})"],
                    sources=[doc_name]
                )
            )
            if desc not in unresolved_issues:
                unresolved_issues.append(desc)
            blocker_idx += 1

        for chunk in chunks:
            for line in chunk.content.splitlines():
                l = line.strip()
                if not l:
                    continue
                lower = l.lower()

                if "task_id:" in lower:
                    for row_seg in re.split(r"Row\s*\d+:\s*", l):
                        if not row_seg.strip():
                            continue
                        seg_low = row_seg.lower()
                        tid_m = re.search(r"task_id:\s*([^,]+)", row_seg, re.I)
                        tsk_m = re.search(r"task:\s*([^,]+)", row_seg, re.I)
                        fn_m = re.search(r"Feature_Name:\s*([^,]+)", row_seg, re.I)
                        own_m = re.search(r"(?:owner|Assignee):\s*([^,]+)", row_seg, re.I)
                        prio_m = re.search(r"priority:\s*([^,]+)", row_seg, re.I)
                        stat_m = re.search(r"status:\s*([^,]+)", row_seg, re.I)
                        dl_m = re.search(r"(?:due_date|Deadline):\s*([^,]+)", row_seg, re.I)
                        notes_m = re.search(r"(?:notes|Blocker_Notes):\s*(.+)$", row_seg, re.I)

                        tid = tid_m.group(1).strip() if tid_m else f"ACT-{action_idx:02d}"
                        task_name = tsk_m.group(1).strip() if tsk_m else (fn_m.group(1).strip() if fn_m else row_seg[:80])
                        owner = own_m.group(1).strip() if own_m else "Not specified"
                        priority = prio_m.group(1).strip() if prio_m else "Medium"
                        status = stat_m.group(1).strip() if stat_m else "Pending"
                        deadline = dl_m.group(1).strip() if dl_m else "Not specified"
                        notes = notes_m.group(1).strip() if notes_m else ""

                        if tid not in seen_action_ids:
                            seen_action_ids.add(tid)
                            action_items.append(
                                ActionItem(
                                    action_id=tid,
                                    task=task_name,
                                    assigned_to=owner,
                                    deadline=deadline,
                                    status=status,
                                    priority=priority,
                                    source=chunk.document_name
                                )
                            )
                            action_idx += 1

                        if "blocked" in status.lower() or "blocked:" in seg_low or "delayed" in status.lower():
                            add_blocker(
                                title=f"{status}: {task_name} ({tid})",
                                desc=notes or row_seg.strip(),
                                severity="Immediate" if "urgent" in priority.lower() or "blocked" in status.lower() else "High",
                                related=f"{task_name} ({tid})",
                                ev=row_seg.strip(),
                                doc_name=chunk.document_name
                            )
                    continue

                blk_match = re.search(r"Blocker\s*\d*[:\-]\s*(.*)", l, re.I)
                if blk_match:
                    blk_text = blk_match.group(1).strip()
                    add_blocker(
                        title=blk_text[:70],
                        desc=blk_text,
                        severity="Immediate",
                        related="Reported Blocker",
                        ev=l,
                        doc_name=chunk.document_name
                    )

                act_match = re.search(r"Action\s*Item\s*\d*[:\-]\s*(.*)", l, re.I)
                if act_match:
                    item_text = act_match.group(1).strip()
                    owner_match = re.match(r"^([A-Z][a-z]+)\s+to\s+(.*)", item_text)
                    assignee = owner_match.group(1).strip() if owner_match else "Not specified"
                    task_desc = owner_match.group(2).strip() if owner_match else item_text
                    dl_match = re.search(r"\b(?:by|before|due)\s+([A-Za-z0-9\s,:]+)$", item_text, re.I)
                    deadline = dl_match.group(1).strip() if dl_match else "Not specified"
                    aid = f"ACT-{action_idx:02d}"
                    seen_action_ids.add(aid)
                    action_items.append(
                        ActionItem(
                            action_id=aid,
                            task=task_desc,
                            assigned_to=assignee,
                            deadline=deadline,
                            status="Pending",
                            priority="High" if "escalate" in lower or "urgent" in lower else "Medium",
                            source=chunk.document_name
                        )
                    )
                    action_idx += 1

                if any(w in lower for w in ["pending decision", "requires department approval", "requires approval", "no decision was made", "not confirmed", "open question", "pending approval"]):
                    clean_dec = re.sub(r"^[-*•\s]+", "", l).strip()
                    entry = f"{clean_dec} (Ref: {chunk.document_name})"
                    if clean_dec and entry not in pending_decisions:
                        pending_decisions.append(entry)

        for doc_name, full_text in doc_texts.items():
            blk_sec = re.search(r"BLOCKERS\s*\n(.*?)(?:\n[A-Z\s]{5,}\n|\Z)", full_text, re.S)
            if blk_sec:
                for b_line in blk_sec.group(1).splitlines():
                    bl = b_line.strip().lstrip("-• ").strip()
                    if len(bl) > 10:
                        add_blocker(
                            title=bl[:75],
                            desc=bl,
                            severity="Immediate" if "not been provided" in bl.lower() or "not yet provisioned" in bl.lower() else "High",
                            related="Sprint Delivery",
                            ev=b_line.strip(),
                            doc_name=doc_name
                        )

            for line in full_text.splitlines():
                if "|" in line and "Action | Owner" not in line and "Deliverable | Current" not in line:
                    parts = [p.strip() for p in line.split("|") if p.strip()]
                    if len(parts) == 4 and any(s in parts[3].lower() for s in ["pending", "progress", "blocked", "completed"]):
                        task_txt, owner_txt, due_txt, stat_txt = parts
                        if not any(task_txt.lower() in a.task.lower() or a.task.lower() in task_txt.lower() for a in action_items):
                            aid = f"MTG-{action_idx:02d}"
                            action_items.append(
                                ActionItem(
                                    action_id=aid,
                                    task=task_txt,
                                    assigned_to=owner_txt or "Not specified",
                                    deadline=due_txt or "Not specified",
                                    status=stat_txt,
                                    priority="High" if "blocked" in stat_txt.lower() or "it" in task_txt.lower() else "Medium",
                                    source=doc_name
                                )
                            )
                            action_idx += 1

            oi_sec = re.search(r"Open Issues\s*\n([^\n]+)", full_text, re.I)
            if oi_sec:
                for item in re.split(r"\d+\.\s*", oi_sec.group(1)):
                    it = item.strip(" .")
                    if len(it) > 8 and it not in unresolved_issues:
                        unresolved_issues.append(it)

        unassigned_tasks = [
            f"{a.action_id}: {a.task}"
            for a in action_items
            if a.assigned_to.lower() in ["not specified", "unassigned", "none", ""]
        ]

        if blockers:
            recommendations.append(f"Escalate top blocker ({blockers[0].blocker_id}: {blockers[0].title}) immediately in daily sync.")
        if pending_decisions:
            recommendations.append("Resolve pending stakeholder/department approvals before sprint cutoff.")
        if action_items:
            blocked_or_pending = sum(1 for a in action_items if "block" in a.status.lower() or "delay" in a.status.lower())
            if blocked_or_pending > 0:
                recommendations.append(f"Unblock {blocked_or_pending} blocked/delayed action item(s) gating downstream QA testing.")
        if not recommendations:
            recommendations.append("Continue tracking sprint action items and open decisions in weekly syncs.")

        return BlockerOutput(
            pending_decisions=pending_decisions or ["No explicit pending decisions recorded in uploaded artifacts."],
            unresolved_issues=unresolved_issues or ["No explicit unresolved issues recorded."],
            blockers=blockers,
            action_items=action_items,
            unassigned_tasks=unassigned_tasks or ["All extracted tasks have an assigned owner."],
            recommendations=recommendations
        )


blocker_agent = BlockerAgent()
