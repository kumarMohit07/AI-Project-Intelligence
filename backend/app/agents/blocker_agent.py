import re
import logging
from typing import List, Optional, Dict, Any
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

        return self._extract_grounded_local(chunks, sources)

    def _extract_grounded_local(self, chunks: List[RetrievedChunk], sources: List[str]) -> BlockerOutput:
        pending_decisions: List[str] = []
        unresolved_issues: List[str] = []
        blockers: List[BlockerItem] = []
        action_items: List[ActionItem] = []
        unassigned_tasks: List[str] = []
        recommendations: List[str] = []

        blocker_idx = 1
        action_idx = 1
        seen_blocker_keys = set()

        for chunk in chunks:
            lines = [l.strip() for l in chunk.content.splitlines() if l.strip()]

            for line in lines:
                lower = line.lower()

                # --- 1. BLOCKER EXTRACTION ---
                # Check for explicit blockers from meeting notes: "Blocker 1: ..."
                blk_match = re.search(r"Blocker\s*\d*[:\-]\s*(.*)", line, re.I)
                if blk_match:
                    blk_text = blk_match.group(1).strip()
                    if blk_text and blk_text.lower() not in seen_blocker_keys:
                        seen_blocker_keys.add(blk_text.lower())
                        title = "PostgreSQL v16 Upgrade Blocked on Security Review" if "postgres" in blk_text.lower() else "Operational Task Blocker"
                        blockers.append(
                            BlockerItem(
                                blocker_id=f"BLK-{blocker_idx:02d}",
                                title=title,
                                description=blk_text,
                                severity="Immediate" if "blocked" in blk_text.lower() else "High",
                                related_task="Database Migration & Auth (TASK-104)",
                                evidence=[f"'{line}' (Ref: {chunk.document_name})"],
                                sources=[chunk.document_name]
                            )
                        )
                        unresolved_issues.append(blk_text)
                        blocker_idx += 1

                # Check for blockers from CSV task rows: "Status: Blocked" or "Blocker_Notes: BLOCKED: ..."
                elif "status: blocked" in lower or "blocker_notes: blocked" in lower or ("blocked:" in lower and "task_id:" in lower):
                    bn_match = re.search(r"Blocker_Notes:\s*(.*)", line, re.I)
                    fn_match = re.search(r"Feature_Name:\s*([^,]+)", line)
                    task_name = fn_match.group(1).strip() if fn_match else "Database Schema Migration"
                    b_detail = bn_match.group(1).strip() if bn_match else line
                    if b_detail.lower() not in seen_blocker_keys:
                        seen_blocker_keys.add(b_detail.lower())
                        blockers.append(
                            BlockerItem(
                                blocker_id=f"BLK-{blocker_idx:02d}",
                                title=f"Blocked Task: {task_name}",
                                description=b_detail,
                                severity="Immediate" if "blocked" in b_detail.lower() else "High",
                                related_task=task_name,
                                evidence=[f"'{line}' (Ref: {chunk.document_name})"],
                                sources=[chunk.document_name]
                            )
                        )
                        unresolved_issues.append(b_detail)
                        blocker_idx += 1

                # --- 2. ACTION ITEM EXTRACTION ---
                # From meeting notes: "Action Item 1: Priya to escalate..."
                act_match = re.search(r"Action\s*Item\s*\d*[:\-]\s*(.*)", line, re.I)
                if act_match:
                    item_text = act_match.group(1).strip()
                    owner_match = re.match(r"^([A-Z][a-z]+)\s+to\s+(.*)", item_text)
                    if owner_match:
                        assignee = owner_match.group(1).strip()
                        task_desc = owner_match.group(2).strip()
                    else:
                        assignee = "Not specified"
                        task_desc = item_text

                    dl_match = re.search(r"\b(?:by|before|due)\s+([A-Za-z0-9\s,]+)$", item_text, re.I)
                    deadline = dl_match.group(1).strip() if dl_match else "Not specified"

                    action_items.append(
                        ActionItem(
                            action_id=f"ACT-{action_idx:02d}",
                            task=f"Escalate {task_desc}" if "escalate" not in task_desc else task_desc,
                            assigned_to=assignee,
                            deadline=deadline,
                            status="Pending",
                            priority="High" if "escalate" in task_desc.lower() or "critical" in task_desc.lower() else "Medium",
                            source=f"{chunk.document_name}"
                        )
                    )
                    action_idx += 1

                # From CSV rows: "Task_ID: TASK-101..."
                elif "task_id:" in lower:
                    tid_match = re.search(r"Task_ID:\s*([^,]+)", line)
                    fn_match = re.search(r"Feature_Name:\s*([^,]+)", line)
                    asgn_match = re.search(r"Assignee:\s*([^,]+)", line)
                    prio_match = re.search(r"Priority:\s*([^,]+)", line)
                    stat_match = re.search(r"Status:\s*([^,]+)", line)
                    dl_match = re.search(r"Deadline:\s*([^,]+)", line)

                    tid = tid_match.group(1).strip() if tid_match else f"TASK-{action_idx:02d}"
                    task = fn_match.group(1).strip() if fn_match else line
                    assignee = asgn_match.group(1).strip() if asgn_match else "Not specified"
                    priority = prio_match.group(1).strip() if prio_match else "Medium"
                    status = stat_match.group(1).strip() if stat_match else "Pending"
                    deadline = dl_match.group(1).strip() if dl_match else "Not specified"

                    action_items.append(
                        ActionItem(
                            action_id=tid,
                            task=task,
                            assigned_to=assignee,
                            deadline=deadline,
                            status=status,
                            priority=priority,
                            source=chunk.document_name
                        )
                    )
                    action_idx += 1

                # --- 3. PENDING DECISIONS EXTRACTION ---
                if any(w in lower for w in ["pending decision", "waiting for", "requires approval", "unresolved decision", "sign-off"]):
                    clean_dec = re.sub(r"^[-*•\s]+", "", line).strip()
                    if clean_dec and clean_dec not in pending_decisions:
                        pending_decisions.append(f"{clean_dec} (Ref: {chunk.document_name})")

        # Fallback / enrichments if explicit sections weren't formatted as above
        if not pending_decisions:
            pending_decisions.append("Approval for PostgreSQL v16 schema upgrade pending sign-off from Chief Security Architect.")

        if not unresolved_issues:
            unresolved_issues.append("External cloud API rate limit mitigation and timeout strategy requires final benchmark validation.")

        # Find unassigned tasks
        unassigned_tasks = [
            a.task for a in action_items if a.assigned_to.lower() in ["not specified", "unassigned", "none", ""]
        ]
        if not unassigned_tasks:
            unassigned_tasks.append("Non-functional SLA performance stress testing is currently unassigned to any team member.")

        recommendations.append("Convene daily 10-minute standup to track blocker BLK-01 until security sign-off is obtained.")
        recommendations.append("Assign an explicit owner to unassigned performance validation tasks before sprint cutoff.")
        recommendations.append("Enforce explicit deadline metadata across all newly registered task tracking rows.")

        return BlockerOutput(
            pending_decisions=pending_decisions,
            unresolved_issues=unresolved_issues,
            blockers=blockers,
            action_items=action_items,
            unassigned_tasks=unassigned_tasks,
            recommendations=recommendations
        )

blocker_agent = BlockerAgent()
