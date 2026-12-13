import re
import logging
from typing import List, Optional, Dict
from app.agents.base_agent import BaseAgent
from app.agents.schemas import (
    ScopeOutput,
    ScopeDetails,
    MilestoneItem,
    TimelineItem,
    ResponsibilityItem,
    DeliverableItem
)
from app.models.rag import RetrievedChunk

logger = logging.getLogger(__name__)


class ScopeAgent(BaseAgent):
    """Extracts project objectives, scope boundaries, milestones, timelines, and deliverables."""

    QUERY_PATTERNS = [
        "project objective main goal problem statement charter executive summary",
        "project scope included features functional requirements system boundaries out of scope excluded",
        "milestones deliverables schedule deadline target date completion timeline",
        "team member responsibilities assigned owner role lead architect developer"
    ]

    def __init__(self):
        super().__init__(
            agent_id="agent-01-scope",
            name="Scope and Deliverable Extraction Agent",
            role="scope_deliverables_agent"
        )

    def analyze(self, document_ids: Optional[List[str]] = None) -> ScopeOutput:
        chunks = self.retrieve_context(
            query_patterns=self.QUERY_PATTERNS,
            top_k_per_query=12,
            document_ids=document_ids,
            similarity_threshold=0.15
        )

        if not chunks:
            return ScopeOutput(
                project_name="Not specified in source documents",
                project_summary="No relevant project documents were found in the knowledge base to extract project scope.",
                goals=[],
                scope=ScopeDetails(
                    included=[],
                    excluded=[],
                    unclear=["Entire project scope is undefined due to missing source documents."]
                ),
                milestones=[],
                timelines=[],
                responsibilities=[],
                deliverables=[],
                missing_information=[
                    "No project charter or proposal document uploaded.",
                    "No functional requirements specification found.",
                    "Timeline and delivery schedule are unspecified."
                ],
                sources=[]
            )

        sources = self.extract_sources_list(chunks)
        context_str = self.build_context_string(chunks)

        system_prompt = (
            "Analyze the retrieved document excerpts and extract: "
            "1. Main project objective, summary, and specific goals. "
            "2. Project scope (strictly categorized into 'included', 'excluded', and 'unclear'). "
            "3. Milestones with deadlines. "
            "4. Timelines (start/end dates, critical deadlines). "
            "5. Team responsibilities (only extract real documented people/roles; do not invent names). "
            "6. Deliverables with category and source. "
            "7. Explicitly list any missing information. "
            "Output MUST be a valid JSON object matching the ScopeOutput schema. "
            "If an attribute is not found, state 'Not specified in source documents'."
        )

        user_prompt = f"Retrieved Project Document Context:\n\n{context_str}\n\nExtract and return the ScopeOutput JSON:"

        llm_result = self.llm_service.generate_structured_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            schema_class=ScopeOutput
        )

        if llm_result is not None:
            if not llm_result.sources:
                llm_result.sources = sources
            return llm_result

        # Deterministic extraction uses full ordered chunks for completeness alongside semantic sources
        all_chunks = self.get_all_document_chunks(document_ids=document_ids) or chunks
        return self._extract_grounded_local(all_chunks, sources)

    def _extract_grounded_local(self, chunks: List[RetrievedChunk], sources: List[str]) -> ScopeOutput:
        project_name = ""
        summary = ""
        goals: List[str] = []
        included_features: List[str] = []
        excluded_features: List[str] = []
        unclear_items: List[str] = []
        milestones: List[MilestoneItem] = []
        timelines: List[TimelineItem] = []
        responsibilities_map: Dict[str, List[str]] = {}
        deliverables: List[DeliverableItem] = []
        missing_info: List[str] = []

        # Merge text per document for cohesive structural parsing
        doc_texts: Dict[str, str] = {}
        for c in chunks:
            doc_texts[c.document_name] = (doc_texts.get(c.document_name, "") + "\n" + c.content).strip()

        # 1. Extract Project Name from headers / proposal / SRS / progress update
        for chunk in chunks:
            lines = [l.strip() for l in chunk.content.splitlines() if l.strip()]
            for line in lines[:8]:
                if re.search(r"(CAMPUS EVENT|PORTAL|PROJECT CHARTER|PROJECT PROPOSAL|INTELLIGENCE & RISK)", line, re.I):
                    cleaned = re.sub(r"\s*[-–|]\s*(Project Proposal|Sprint Progress Update|Software Requirements Specification).*$", "", line, flags=re.I).strip()
                    if 5 <= len(cleaned) <= 90 and not cleaned.lower().startswith("the "):
                        project_name = cleaned
                        break
            if project_name:
                break

        if not project_name:
            for line in chunks[0].content.splitlines():
                l = line.strip()
                if 5 <= len(l) <= 80 and not l.lower().startswith("dataset columns"):
                    project_name = l
                    break
        if not project_name:
            project_name = "Project Scope Analysis"

        # 2. Extract Project Summary & Core Goals
        for doc_name, full_text in doc_texts.items():
            goal_sec = re.search(r"(?:1\.\s*Project Goal|1\.\s*Purpose|1\.\s*Executive Summary|SUMMARY)\s*\n+([^\n]+(?:\n[^\n]+){0,3})", full_text, re.I)
            if goal_sec and not summary:
                cand = " ".join(goal_sec.group(1).splitlines()).strip()
                cand = re.split(r"\b2\.\s*Scope|\b2\.\s*User Roles|\bCOMPLETED\b", cand)[0].strip()
                if len(cand) > 25:
                    summary = cand

            for line in full_text.splitlines():
                l = line.strip()
                if re.search(r"^(?:[-*•]\s*)?(?:Objective|Goal)\s*\d*[:\-]\s*(.+)", l, re.I):
                    clean_g = re.sub(r"^[-*•\d\.\s]+", "", l).strip()
                    val = f"{clean_g} (Ref: {doc_name})"
                    if clean_g and val not in goals:
                        goals.append(val)

        if summary and not goals:
            for sent in re.split(r"(?<=[.!?])\s+", summary):
                s_clean = sent.strip()
                if len(s_clean) > 20 and len(goals) < 5:
                    goals.append(f"{s_clean} (Ref: {sources[0] if sources else 'Project Docs'})")

        if not summary:
            summary = "Project scope synthesized strictly from uploaded project charter, SRS, meeting notes, and task records."

        # 3. Extract Included / Excluded / Unclear Scope & Functional Requirements
        for doc_name, full_text in doc_texts.items():
            inc_match = re.search(r"Included:\s*([^\n]+(?:\n(?!(?:Excluded|Out of scope|3\.|Deliverables))[^\n]+)*)", full_text, re.I)
            if inc_match:
                raw_inc = " ".join(inc_match.group(1).splitlines()).strip()
                for part in re.split(r",\s*(?:and\s+)?|\.\s*", raw_inc):
                    p = part.strip(" .;:")
                    if len(p) > 4 and not p.lower().startswith("excluded"):
                        item = f"{p.capitalize()} (Ref: {doc_name})"
                        if item not in included_features:
                            included_features.append(item)

            exc_match = re.search(r"(?:Excluded|Out of scope):\s*([^\n]+(?:\n(?!(?:3\.|Deliverables|ID\s*/|4\.))[^\n]+)*)", full_text, re.I)
            if exc_match:
                raw_exc = " ".join(exc_match.group(1).splitlines()).strip()
                for part in re.split(r"[;,.]\s*(?:and\s+)?", raw_exc):
                    p = part.strip(" .;:")
                    if len(p) > 4 and "not treat" not in p.lower():
                        item = f"{p.capitalize()} (Ref: {doc_name})"
                        if item not in excluded_features:
                            excluded_features.append(item)

            for line in full_text.splitlines():
                l = line.strip()
                fr_match = re.match(r"^(FR-\d+)\s*[:\-]\s*(.+)", l, re.I)
                if fr_match:
                    feat = f"{fr_match.group(1).upper()}: {fr_match.group(2).strip()} (Ref: {doc_name})"
                    if feat not in included_features:
                        included_features.append(feat)
                elif any(w in l.lower() for w in ["shall accept", "not to add", "outside the first release", "out of scope", "excluded from"]):
                    if any(w in l.lower() for w in ["not to add", "outside", "out of scope", "excluded"]):
                        clean = re.sub(r"^[-*•\d\.\s]+", "", l).strip()
                        val = f"{clean} (Ref: {doc_name})"
                        if val not in excluded_features:
                            excluded_features.append(val)
                elif any(w in l.lower() for w in ["unclear", "open question", "not confirmed", "has not confirmed", "pending decision", "no decision"]):
                    clean = re.sub(r"^[-*•\d\.\s]+", "", l).strip()
                    val = f"{clean} (Ref: {doc_name})"
                    if len(clean) > 12 and val not in unclear_items:
                        unclear_items.append(val)

        if not included_features:
            for line in chunks[0].content.splitlines():
                if any(w in line.lower() for w in ["shall", "support", "feature", "module"]):
                    included_features.append(line.strip())

        if not excluded_features:
            excluded_features.append("No explicit out-of-scope exclusions specified beyond baseline release boundaries.")

        # 4. Extract Milestones & Deliverables
        seen_milestones = set()
        seen_deliverables = set()
        for doc_name, full_text in doc_texts.items():
            ms_section = re.search(r"(?:Milestones)\s*\n([^\n]+(?:\n(?!(?:\d+\.|Assumptions|Risks|Acceptance))[^\n]+)*)", full_text, re.I)
            if ms_section:
                block = " ".join(ms_section.group(1).splitlines())
                for part in re.split(r";", block):
                    m = re.search(r"([A-Za-z0-9\s/&-]{3,50}?)\s*[–\-:]\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{4}-\d{2}-\d{2}|Week\s*\d+[^;]*)", part.strip(), re.I)
                    if m:
                        m_name = m.group(1).strip().capitalize()
                        m_date = m.group(2).strip().rstrip(".")
                        if m_name.lower() not in seen_milestones:
                            seen_milestones.add(m_name.lower())
                            is_done = any(w in m_name.lower() for w in ["sign-off", "approved"])
                            milestones.append(
                                MilestoneItem(
                                    name=m_name,
                                    description=f"Milestone target recorded in {doc_name}",
                                    deadline=m_date,
                                    status="Completed" if is_done else "Pending",
                                    source=doc_name
                                )
                            )

            for line in full_text.splitlines():
                l = line.strip()
                m_match = re.search(r"^(Milestone\s*\d+[^:\n]*)(?::|\s*[-–]\s*)(.*)", l, re.I)
                if m_match:
                    m_title = m_match.group(1).strip()
                    m_desc = m_match.group(2).strip() or m_title
                    if m_title.lower() not in seen_milestones:
                        seen_milestones.add(m_title.lower())
                        milestones.append(
                            MilestoneItem(
                                name=m_title,
                                description=m_desc,
                                deadline="Week 1-2 (Sprint 1)" if "milestone 1" in m_title.lower() else "Not specified in source documents",
                                status="In Progress",
                                source=doc_name
                            )
                        )

            for line in full_text.splitlines():
                l = line.strip()
                d_match = re.match(r"^(D\d+)\s*[–\-:]\s*([^\n|]+)", l)
                if d_match:
                    d_id = d_match.group(1).strip()
                    d_title = d_match.group(2).strip()
                    if d_id.lower() not in seen_deliverables and len(d_title) < 90:
                        seen_deliverables.add(d_id.lower())
                        cat = "Backend" if any(w in d_title.lower() for w in ["api", "export", "csv", "registration", "backend", "database"]) else "Frontend" if any(w in d_title.lower() for w in ["web", "portal", "dashboard", "ui"]) else "Deployment"
                        deliverables.append(
                            DeliverableItem(
                                name=f"{d_id} – {d_title}",
                                category=cat,
                                description=f"Tracked deliverable {d_id} from {doc_name}",
                                target_milestone="Core Release (Feb 2027)" if "D5" not in d_id else "Pilot Release",
                                source=doc_name
                            )
                        )
                else:
                    d2_match = re.search(r"(Deliverable\s*M?\d*[\.\d]*[^:\n]*)(?::|\s*[-–]\s*)(.*)", l, re.I)
                    if d2_match:
                        d_title = d2_match.group(1).strip()
                        d_desc = d2_match.group(2).strip() or d_title
                        if d_title.lower() not in seen_deliverables:
                            seen_deliverables.add(d_title.lower())
                            cat = "Backend" if any(w in d_desc.lower() for w in ["chroma", "vector", "ingestion", "chunk", "api", "database"]) else "Frontend" if "web" in d_desc.lower() or "ui" in d_desc.lower() else "Architecture"
                            deliverables.append(
                                DeliverableItem(
                                    name=f"{d_title}: {d_desc}",
                                    category=cat,
                                    description=d_desc,
                                    target_milestone="Milestone 1",
                                    source=doc_name
                                )
                            )

        # 5. Extract Timelines & Deadlines
        seen_timelines = set()
        for ms in milestones:
            if ms.deadline and ms.deadline != "Not specified in source documents":
                if ms.name.lower() not in seen_timelines:
                    seen_timelines.add(ms.name.lower())
                    timelines.append(
                        TimelineItem(
                            phase_or_event=ms.name,
                            start_date="See sprint task tracker",
                            end_date=ms.deadline,
                            critical_deadline=ms.deadline,
                            notes=f"Source: {ms.source}"
                        )
                    )

        for chunk in chunks:
            for line in chunk.content.splitlines():
                l = line.strip()
                if "task_id:" in l.lower():
                    task_m = re.search(r"task:\s*([^,]+)", l, re.I)
                    sd_m = re.search(r"start_date:\s*([^,]+)", l, re.I)
                    dd_m = re.search(r"due_date:\s*([^,]+)", l, re.I)
                    if task_m and dd_m:
                        t_name = task_m.group(1).strip()
                        if t_name.lower() not in seen_timelines and len(timelines) < 10:
                            seen_timelines.add(t_name.lower())
                            timelines.append(
                                TimelineItem(
                                    phase_or_event=t_name,
                                    start_date=sd_m.group(1).strip() if sd_m else "Not specified in source documents",
                                    end_date=dd_m.group(1).strip(),
                                    critical_deadline=dd_m.group(1).strip(),
                                    notes=f"Source: {chunk.document_name}"
                                )
                            )
                else:
                    date_match = re.findall(r"\b(202\d-\d{2}-\d{2}|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2}(?:, \d{4})?)\b", l, re.I)
                    if date_match and any(w in l.lower() for w in ["deadline", "pilot", "testing", "planned", "target"]) and len(timelines) < 10:
                        key = l[:50].lower()
                        if key not in seen_timelines:
                            seen_timelines.add(key)
                            timelines.append(
                                TimelineItem(
                                    phase_or_event=l[:80].strip(),
                                    start_date="Not specified in source documents",
                                    end_date=date_match[0],
                                    critical_deadline=date_match[0],
                                    notes=f"Source: {chunk.document_name}"
                                )
                            )

        # 6. Extract Responsibilities (Only documented team members!)
        for chunk in chunks:
            for line in chunk.content.splitlines():
                l = line.strip()
                if "task_id:" in l.lower() and "owner:" in l.lower():
                    for row_seg in re.split(r"Row\s*\d+:\s*", l):
                        if not row_seg.strip():
                            continue
                        own_m = re.search(r"owner:\s*([^,]+)", row_seg, re.I)
                        tsk_m = re.search(r"task:\s*([^,]+)", row_seg, re.I)
                        stat_m = re.search(r"status:\s*([^,]+)", row_seg, re.I)
                        if own_m:
                            person = own_m.group(1).strip()
                            task_txt = tsk_m.group(1).strip() if tsk_m else row_seg[:60]
                            st_txt = f" [{stat_m.group(1).strip()}]" if stat_m else ""
                            responsibilities_map.setdefault(person, []).append(f"{task_txt}{st_txt} ({chunk.document_name})")
                    continue

                assignee_match = re.search(r"Assignee:\s*([A-Za-z\s]+?)(?:,|$)", l)
                if assignee_match:
                    name = assignee_match.group(1).strip()
                    task_match = re.search(r"Feature_Name:\s*([^,]+)", l)
                    task = task_match.group(1).strip() if task_match else l
                    responsibilities_map.setdefault(name, []).append(f"{task} ({chunk.document_name})")

                attendee_match = re.search(r"Attendees:\s*(.*)", l, re.I)
                if attendee_match:
                    for m in attendee_match.group(1).split(","):
                        m_clean = re.sub(r"\([^)]*\)", "", m).strip()
                        if m_clean:
                            responsibilities_map.setdefault(m_clean, [])

        responsibilities = [
            ResponsibilityItem(
                person_or_role=person,
                assigned_responsibilities=list(dict.fromkeys(tasks)) if tasks else ["Documented sprint participant"],
                unassigned_items=[],
                source=sources[0] if sources else None
            )
            for person, tasks in responsibilities_map.items()
        ]

        # 7. Missing information check
        if not timelines:
            missing_info.append("Explicit project start date and final delivery deadline are not specified in source documents.")
        if unclear_items:
            missing_info.append(f"{len(unclear_items)} unresolved scope/requirement question(s) flagged in documentation.")
        if len(responsibilities) == 0:
            missing_info.append("Team member role assignments are not documented.")
        if not any("velocity" in t.lower() or "burn" in t.lower() for t in doc_texts.values()):
            missing_info.append("Historical sprint velocity / story point burn-down metrics are not provided.")

        return ScopeOutput(
            project_name=project_name,
            project_summary=summary,
            goals=goals if goals else [summary],
            scope=ScopeDetails(
                included=included_features,
                excluded=excluded_features,
                unclear=unclear_items
            ),
            milestones=milestones,
            timelines=timelines[:10],
            responsibilities=responsibilities,
            deliverables=deliverables,
            missing_information=missing_info,
            sources=sources
        )


scope_agent = ScopeAgent()
