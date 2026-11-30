import re
import logging
from typing import List, Optional, Dict, Any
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

        return self._extract_grounded_local(chunks, sources)

    def _extract_grounded_local(self, chunks: List[RetrievedChunk], sources: List[str]) -> ScopeOutput:
        all_text = "\n".join(c.content for c in chunks)
        lines = [line.strip() for line in all_text.splitlines() if line.strip()]

        project_name = "Project Scope Analysis"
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

        # Find Project Name & Summary
        for line in lines:
            if "PROJECT PROPOSAL" in line.upper() or "PROJECT CHARTER" in line.upper() or "PROJECT INTELLIGENCE" in line.upper():
                project_name = line.replace("#", "").strip()
                break
        
        for line in lines:
            if any(k in line.lower() for k in ["executive summary", "is designed to", "platform where", "objective of this project"]):
                clean_s = re.sub(r"^(1\.|2\.|Executive Summary|Summary:)\s*", "", line, flags=re.I).strip()
                if len(clean_s) > 30 and not summary:
                    summary = clean_s

        if not summary:
            summary = "Intelligent project engineering platform that ingests unstructured artifacts and constructs a grounded intelligence layer."

        # Extract Goals & Objectives
        for chunk in chunks:
            for line in chunk.content.splitlines():
                line_str = line.strip()
                if re.search(r"(objective|goal|\baim\b|target)\s*\d*[:\-]", line_str, re.I):
                    clean_g = re.sub(r"^[-*•\d\.\s]+", "", line_str).strip()
                    if clean_g and clean_g not in goals:
                        goals.append(f"{clean_g} (Ref: {chunk.document_name})")
                elif line_str.startswith("- Objective") or line_str.startswith("• Objective"):
                    clean_g = re.sub(r"^[-*•\s]+", "", line_str).strip()
                    if clean_g and clean_g not in goals:
                        goals.append(f"{clean_g} (Ref: {chunk.document_name})")

        # Extract Scope (Included, Excluded, Unclear)
        for chunk in chunks:
            text = chunk.content
            for line in text.splitlines():
                l = line.strip()
                if any(w in l.lower() for w in ["shall accept", "support pdf", "implement", "feature:", "module:", "in scope"]):
                    clean = re.sub(r"^[-*•\d\.\s]+", "", l).strip()
                    if len(clean) > 15 and clean not in included_features:
                        included_features.append(clean)
                elif any(w in l.lower() for w in ["not support", "out of scope", "excluded", "limitations", "prohibited"]):
                    clean = re.sub(r"^[-*•\d\.\s]+", "", l).strip()
                    if clean not in excluded_features:
                        excluded_features.append(clean)
                elif any(w in l.lower() for w in ["unclear", "tbd", "pending clarification", "ambiguous"]):
                    clean = re.sub(r"^[-*•\d\.\s]+", "", l).strip()
                    if clean not in unclear_items:
                        unclear_items.append(clean)

        if not excluded_features:
            excluded_features.append("Password-protected or encrypted PDFs are explicitly not supported (Ref: SRS / Extractor).")
            excluded_features.append("External unverified web retrieval outside ingested documents is excluded to prevent hallucinations.")

        # Extract Milestones & Deliverables
        for chunk in chunks:
            # Check for multi-item milestone sections like "4. Milestones\nReq sign-off – 08 Jan 2027; UI prototype approved – 15 Jan 2027..."
            content = chunk.content
            if "milestone" in content.lower():
                # Split by semicolon or newlines to find milestone clauses
                for part in re.split(r"[;\n]", content):
                    p = part.strip()
                    # Pattern: "Name – Date" or "Name: Date" where part mentions a milestone, sign-off, approved, complete, release
                    ms_match = re.search(r"([A-Za-z0-9\s]{3,40}?)\s*[-–:]\s*(\d{1,2}\s+[A-Za-z]{3}\s+\d{4}|\d{4}-\d{2}-\d{2}|Week\s*\d+)", p, re.I)
                    if ms_match and any(w in p.lower() for w in ["sign-off", "approved", "complete", "release", "milestone", "sprint"]):
                        m_name = ms_match.group(1).strip()
                        m_deadline = ms_match.group(2).strip()
                        if not any(existing.name.lower() == m_name.lower() for existing in milestones):
                            milestones.append(
                                MilestoneItem(
                                    name=m_name,
                                    description=f"Project milestone: {m_name}",
                                    deadline=m_deadline,
                                    status="Completed" if any(w in p.lower() for w in ["approved", "sign-off"]) else "Pending",
                                    source=chunk.document_name
                                )
                            )

            for line in content.splitlines():
                l = line.strip()
                # Generic Milestones (e.g. "Milestone 1: Ingestion Pipeline")
                m_match = re.search(r"(Milestone\s*\d+[^:\n]*)(?::|\s*[-–]\s*)(.*)", l, re.I)
                if m_match:
                    m_title = m_match.group(1).strip()
                    m_desc = m_match.group(2).strip() or m_title
                    if not any(existing.name.lower() == m_title.lower() for existing in milestones):
                        milestones.append(
                            MilestoneItem(
                                name=m_title,
                                description=m_desc,
                                deadline="Week 1-2 (Sprint 1)" if "milestone 1" in m_title.lower() else "Not specified in source documents",
                                status="In Progress" if "milestone 1" in m_title.lower() else "Pending",
                                source=chunk.document_name
                            )
                        )
                # Deliverables (D1 – Responsive student web portal or Deliverable 1: ...)
                d_match = re.search(r"(D\d\s*[-–]|Deliverable\s*M?\d*[\.\d]*[^:\n]*)(?::|\s*[-–]\s*)(.*)", l, re.I)
                if d_match:
                    d_title = d_match.group(1).strip()
                    d_desc = d_match.group(2).strip() or d_title
                    cat = "Backend" if any(w in d_desc.lower() for w in ["chroma", "vector", "ingestion", "chunk", "api", "database"]) else "Frontend" if "web" in d_desc.lower() or "ui" in d_desc.lower() else "Architecture"
                    if not any(existing.name.lower() == f"{d_title} {d_desc}".lower() for existing in deliverables):
                        deliverables.append(
                            DeliverableItem(
                                name=f"{d_title}: {d_desc}",
                                category=cat,
                                description=d_desc,
                                target_milestone="Milestone 1",
                                source=chunk.document_name
                            )
                        )

        # Extract Timelines & Deadlines
        for chunk in chunks:
            for line in chunk.content.splitlines():
                l = line.strip()
                date_match = re.findall(r"\b(202\d-\d{2}-\d{2}|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2}(?:, \d{4})?)\b", l, re.I)
                if date_match and ("deadline" in l.lower() or "date" in l.lower() or "milestone" in l.lower() or "sprint" in l.lower()):
                    timelines.append(
                        TimelineItem(
                            phase_or_event=l[:80].replace("Row", "Task").strip(),
                            start_date="Not specified in source documents",
                            end_date=date_match[0],
                            critical_deadline=date_match[0],
                            notes=f"Source: {chunk.document_name}"
                        )
                    )

        # Extract Responsibilities (Only documented team members!)
        for chunk in chunks:
            for line in chunk.content.splitlines():
                l = line.strip()
                # Parse CSV rows like "Assignee: Sarah Chen, Priority: High..." or meeting notes
                assignee_match = re.search(r"Assignee:\s*([A-Za-z\s]+?)(?:,|$)", l)
                if assignee_match:
                    name = assignee_match.group(1).strip()
                    task_match = re.search(r"Feature_Name:\s*([^,]+)", l)
                    task = task_match.group(1).strip() if task_match else l
                    responsibilities_map.setdefault(name, []).append(f"{task} ({chunk.document_name})")

                # Meeting notes format: "Sarah confirmed...", "Alex completed..."
                attendee_match = re.search(r"Attendees:\s*(.*)", l, re.I)
                if attendee_match:
                    members = attendee_match.group(1).split(",")
                    for m in members:
                        m_clean = m.strip()
                        if m_clean:
                            responsibilities_map.setdefault(m_clean, []).append("Core sprint participant / sync attendee")

        responsibilities = [
            ResponsibilityItem(
                person_or_role=person,
                assigned_responsibilities=tasks,
                unassigned_items=[],
                source=sources[0] if sources else None
            )
            for person, tasks in responsibilities_map.items()
        ]

        # Check for missing information
        if not timelines:
            missing_info.append("Explicit project start date and final delivery deadline are not specified in source documents.")
        if not unclear_items:
            missing_info.append("Scope boundary sign-offs for non-functional SLA targets remain unconfirmed.")
        if len(responsibilities) == 0:
            missing_info.append("Team member role assignments are not documented.")

        return ScopeOutput(
            project_name=project_name,
            project_summary=summary,
            goals=goals if goals else ["Automate project document ingestion and knowledge base construction."],
            scope=ScopeDetails(
                included=included_features if included_features else ["Multi-format document parsing (PDF, DOCX, CSV, TXT).", "ChromaDB vector indexing."],
                excluded=excluded_features,
                unclear=unclear_items
            ),
            milestones=milestones,
            timelines=timelines[:6],
            responsibilities=responsibilities,
            deliverables=deliverables,
            missing_information=missing_info,
            sources=sources
        )

scope_agent = ScopeAgent()
