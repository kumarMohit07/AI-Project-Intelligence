import re
import logging
from datetime import datetime
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from app.agents.base_agent import BaseAgent
from app.agents.schemas import ScopeOutput, RiskOutput, BlockerOutput
from app.models.rag import RetrievedChunk
from app.models.milestone3 import (
    UserStoryRecord,
    RiskRegisterRecord,
    ActionItemRecord,
    DocumentationBundle
)

logger = logging.getLogger(__name__)


class _LLMDocumentationPayload(BaseModel):
    user_stories: List[UserStoryRecord] = Field(default_factory=list)
    risk_register: List[RiskRegisterRecord] = Field(default_factory=list)
    action_items: List[ActionItemRecord] = Field(default_factory=list)
    missing_documentation: List[str] = Field(default_factory=list)


class DocumentationGenerationAgent(BaseAgent):
    """
    Agent 4: Documentation Generation Agent.
    Synthesizes structured User Stories, Risk Register, Action Items, and Missing Documentation
    by combining RAG document retrieval with Milestone 2 Scope, Risk, and Blocker Agent outputs.
    """

    QUERY_PATTERNS = [
        "user roles student organizer administrator functional requirements FR acceptance tests criteria",
        "deliverables milestones scope proposal requirements specification",
        "risks blockers schedule slippage dependencies open issues privacy approval",
        "action items tasks owner assignee due date status notes next actions"
    ]

    def __init__(self):
        super().__init__(
            agent_id="agent-04-documentation",
            name="Documentation Generation Agent",
            role="documentation_generation_agent"
        )

    def analyze(
        self,
        document_ids: Optional[List[str]] = None,
        project_id: str = "default",
        scope_output: Optional[ScopeOutput] = None,
        risk_output: Optional[RiskOutput] = None,
        blocker_output: Optional[BlockerOutput] = None,
        doc_types: Optional[List[str]] = None
    ) -> DocumentationBundle:
        target_types = set(doc_types or ["all"])
        if "all" in target_types:
            target_types = {"user_stories", "risk_register", "action_items"}

        chunks = self.retrieve_context(
            query_patterns=self.QUERY_PATTERNS,
            top_k_per_query=12,
            document_ids=document_ids,
            similarity_threshold=0.12
        )

        if not chunks:
            return DocumentationBundle(
                project_id=project_id,
                user_stories=[],
                risk_register=[],
                action_items=[],
                missing_documentation=[
                    "No project documents available in this workspace to generate documentation.",
                    "Upload SRS, project proposal, meeting notes, or task trackers first."
                ],
                sources_used=[],
                generation_warnings=["No documents found in project knowledge base."]
            )

        all_chunks = self.get_all_document_chunks(document_ids=document_ids) or chunks
        sources = self.extract_sources_list(all_chunks)

        # Ensure upstream M2 agent outputs exist if not supplied
        if scope_output is None:
            from app.agents.scope_agent import scope_agent
            scope_output = scope_agent.analyze(document_ids=document_ids)
        if risk_output is None:
            from app.agents.risk_agent import risk_agent
            risk_output = risk_agent.analyze(document_ids=document_ids)
        if blocker_output is None:
            from app.agents.blocker_agent import blocker_agent
            blocker_output = blocker_agent.analyze(document_ids=document_ids)

        context_str = self.build_context_string(chunks[:16])
        upstream_summary = (
            f"Project: {scope_output.project_name}\n"
            f"Deliverables count: {len(scope_output.deliverables)}\n"
            f"Identified Risks count: {len(risk_output.identified_risks)}\n"
            f"Active Blockers count: {len(blocker_output.blockers)}\n"
            f"Extracted Action Items count: {len(blocker_output.action_items)}\n"
        )

        system_prompt = (
            "You are Agent 4: Documentation Generation Agent.\n"
            "Generate grounded project documentation from the retrieved documents and prior agent summaries.\n"
            "Strict rules:\n"
            "1. User stories MUST follow: 'As a [user role], I want [functionality], so that [business value].'\n"
            "   Include specific, measurable, testable acceptance_criteria and exact source_document.\n"
            "   Set is_ai_suggested=true ONLY for gap-filling suggestions not explicitly stated as FRs.\n"
            "2. Risk register MUST reuse existing risk IDs where possible, cite exact source_document and evidence, "
            "   and mark origin_type as 'Documented' vs 'AI-Predicted'.\n"
            "3. Action items MUST NOT invent assignees, deadlines, or completion statuses. Use 'Not specified' when missing.\n"
            "4. Identify missing_documentation grounded in actual gaps.\n"
            "Output valid JSON matching the schema."
        )

        user_prompt = (
            f"Upstream Agent Summary:\n{upstream_summary}\n\n"
            f"Document Context:\n{context_str}\n\n"
            f"Generate structured documentation for: {', '.join(sorted(target_types))}."
        )

        llm_payload = self.llm_service.generate_structured_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            schema_class=_LLMDocumentationPayload
        )

        if llm_payload is not None and (
            llm_payload.user_stories or llm_payload.risk_register or llm_payload.action_items
        ):
            now = datetime.utcnow().isoformat()
            return DocumentationBundle(
                project_id=project_id,
                generated_at=now,
                updated_at=now,
                user_stories=llm_payload.user_stories if "user_stories" in target_types else [],
                risk_register=llm_payload.risk_register if "risk_register" in target_types else [],
                action_items=llm_payload.action_items if "action_items" in target_types else [],
                missing_documentation=llm_payload.missing_documentation,
                sources_used=sources
            )

        return self._generate_grounded_local(
            project_id=project_id,
            chunks=all_chunks,
            sources=sources,
            scope_output=scope_output,
            risk_output=risk_output,
            blocker_output=blocker_output,
            target_types=target_types
        )

    def _generate_grounded_local(
        self,
        project_id: str,
        chunks: List[RetrievedChunk],
        sources: List[str],
        scope_output: ScopeOutput,
        risk_output: RiskOutput,
        blocker_output: BlockerOutput,
        target_types: set
    ) -> DocumentationBundle:
        now = datetime.utcnow().isoformat()
        doc_texts: Dict[str, str] = {}
        for c in chunks:
            doc_texts[c.document_name] = (doc_texts.get(c.document_name, "") + "\n" + c.content).strip()

        user_stories: List[UserStoryRecord] = []
        risk_register: List[RiskRegisterRecord] = []
        action_items: List[ActionItemRecord] = []
        missing_docs: List[str] = []

        # ---------------------------------------------------------
        # 1. USER STORIES GENERATION (SRS FRs, User Roles, Deliverables)
        # ---------------------------------------------------------
        if "user_stories" in target_types:
            user_stories = self._build_user_stories(doc_texts, scope_output, blocker_output, now)

        # ---------------------------------------------------------
        # 2. RISK REGISTER GENERATION (Risk Agent + Doc Gaps -> Zero Duplicates)
        # ---------------------------------------------------------
        if "risk_register" in target_types:
            risk_register = self._build_risk_register(doc_texts, scope_output, risk_output, blocker_output, now)

        # ---------------------------------------------------------
        # 3. ACTION ITEM GENERATION (Blocker Agent + Meeting Notes + Task CSV)
        # ---------------------------------------------------------
        if "action_items" in target_types:
            action_items = self._build_action_items(doc_texts, blocker_output, now)

        # ---------------------------------------------------------
        # 4. MISSING DOCUMENTATION IDENTIFICATION
        # ---------------------------------------------------------
        missing_docs = self._identify_missing_documentation(doc_texts, scope_output, risk_output, blocker_output)

        return DocumentationBundle(
            project_id=project_id,
            generated_at=now,
            updated_at=now,
            user_stories=user_stories,
            risk_register=risk_register,
            action_items=action_items,
            missing_documentation=missing_docs,
            sources_used=sources
        )

    def _build_user_stories(
        self,
        doc_texts: Dict[str, str],
        scope_output: ScopeOutput,
        blocker_output: BlockerOutput,
        now: str
    ) -> List[UserStoryRecord]:
        stories: List[UserStoryRecord] = []
        seen_keys = set()
        story_idx = 1

        # Extract acceptance tests list from SRS if present
        acceptance_pool: List[str] = []
        for doc_name, txt in doc_texts.items():
            at_sec = re.search(r"Acceptance Tests\s*\n(.*?)(?:\n\d+\.\s*Project Deliverables|\Z)", txt, re.S | re.I)
            if at_sec:
                for line in at_sec.group(1).splitlines():
                    l = line.strip().lstrip("-• ")
                    if len(l) > 15 and "fictional" not in l.lower():
                        acceptance_pool.append(l)

        # Map deliverable status from docs
        def infer_status(text_blob: str) -> str:
            low = text_blob.lower()
            if "implemented" in low or "completed" in low:
                return "In Review"
            if "in progress" in low or "partially complete" in low:
                return "In Progress"
            return "Planned"

        # A. Extract FR-XX requirements from SRS / specs
        for doc_name, txt in doc_texts.items():
            for line in txt.splitlines():
                l = line.strip()
                fr_m = re.match(r"^(FR-\d+)\s*[:\-]\s*(.+)", l, re.I)
                if fr_m:
                    fr_id = fr_m.group(1).upper()
                    req_text = fr_m.group(2).strip().rstrip(".")
                    low = req_text.lower()

                    if "organizer" in low:
                        role = "Organizer"
                        val = "I can manage campus events, capacity, and attendee lists efficiently"
                        module = "Organizer Dashboard"
                    elif "admin" in low or "moderate" in low or "access" in low:
                        role = "Administrator"
                        val = "I can govern organizer permissions and platform compliance"
                        module = "Administration & Access Control"
                    elif "email" in low or "confirmation" in low:
                        role = "Student"
                        val = "I have verifiable proof and delivery status of my event registration"
                        module = "Notification & Registration"
                    else:
                        role = "Student"
                        val = "I can discover and participate in campus events seamlessly"
                        module = "Student Event Portal"

                    # Strip leading "Students shall be able to " / "The system shall "
                    clean_action = re.sub(
                        r"^(?:a\s+)?(?:student|students|organizer|organizers|administrator|the system)\s+(?:shall|should|must)\s+(?:be able to\s+)?",
                        "",
                        req_text,
                        flags=re.I
                    ).strip()
                    clean_action = clean_action[0].lower() + clean_action[1:] if len(clean_action) > 1 else req_text

                    story_desc = f"As a {role}, I want to {clean_action}, so that {val}."
                    if story_desc.lower() in seen_keys:
                        continue
                    seen_keys.add(story_desc.lower())

                    # Match specific acceptance criteria
                    criteria = []
                    for ac in acceptance_pool:
                        if any(k in ac.lower() for k in [w for w in clean_action.lower().split() if len(w) > 4][:4]):
                            criteria.append(ac)
                    if not criteria:
                        criteria.append(f"System enforces requirement {fr_id}: {req_text}.")
                        criteria.append("Validated with documented test cases in the staging environment before pilot release.")

                    deps = []
                    if "email" in low or "confirmation" in low:
                        deps.append("College IT SMTP/API credentials")
                    if "export" in low or "csv" in low:
                        deps.append("Organizer registration view")
                    if "register" in low or "cancel" in low:
                        deps.append("Backend registration endpoint")

                    stories.append(
                        UserStoryRecord(
                            story_id=f"US-{story_idx:02d}",
                            story_title=f"{fr_id}: {req_text[:68]}",
                            user_role=role,
                            user_requirement=req_text,
                            business_value=val,
                            description=story_desc,
                            acceptance_criteria=criteria,
                            priority="High" if any(w in low for w in ["shall", "prevent", "register", "create"]) else "Medium",
                            related_module=module,
                            dependencies=deps or ["Requirements baseline"],
                            source_document=doc_name,
                            status=infer_status(req_text),
                            is_ai_suggested=False,
                            created_at=now,
                            updated_at=now
                        )
                    )
                    story_idx += 1

        # B. Generate stories from Objectives / Deliverables not yet covered
        if len(stories) < 3:
            for d in scope_output.deliverables:
                key = d.name.lower()
                if key in seen_keys:
                    continue
                seen_keys.add(key)
                role = "Project Stakeholder" if d.category == "Deployment" else "Team Member"
                action = d.description or d.name
                val = f"deliverable '{d.name}' achieves milestone acceptance criteria"
                stories.append(
                    UserStoryRecord(
                        story_id=f"US-{story_idx:02d}",
                        story_title=d.name[:72],
                        user_role=role,
                        user_requirement=action,
                        business_value=val,
                        description=f"As a {role}, I want {action.lower()}, so that {val}.",
                        acceptance_criteria=[
                            f"Deliverable {d.name} demonstrated and reviewed against documented acceptance criteria.",
                            f"Verified source tracking in {d.source or 'project documentation'}."
                        ],
                        priority="High",
                        related_module=d.category,
                        dependencies=["Core milestone dependencies"],
                        source_document=d.source or (list(doc_texts.keys())[0] if doc_texts else "Project Docs"),
                        status="In Progress",
                        is_ai_suggested=False,
                        created_at=now,
                        updated_at=now
                    )
                )
                story_idx += 1

        # C. Explicitly labeled AI-Suggested Gap Story (if non-functional SLA / security / fallback has open question)
        combined_text = "\n".join(doc_texts.values()).lower()
        if ("load within" in combined_text or "concurrent" in combined_text) and not any("performance" in s.story_title.lower() for s in stories):
            stories.append(
                UserStoryRecord(
                    story_id=f"US-{story_idx:02d}",
                    story_title="[AI Suggested] Performance & Concurrency Verification (NFR)",
                    user_role="QA Engineer",
                    user_requirement="load-test event listing and registration workflows under 300 concurrent student users",
                    business_value="event listing pages consistently load within 3 seconds under normal campus network load",
                    description="As a QA Engineer, I want to load-test event listing and registration workflows under 300 concurrent student users, so that event listing pages consistently load within 3 seconds under normal campus network load.",
                    acceptance_criteria=[
                        "Event listing endpoint responds in <= 3.0 seconds under 300 simulated concurrent users.",
                        "Zero plain-text password storage verified in security audit."
                    ],
                    priority="High",
                    related_module="Non-Functional Quality & Security",
                    dependencies=["Provisioned test environment"],
                    source_document=next((k for k in doc_texts if "srs" in k.lower()), list(doc_texts.keys())[0]),
                    status="Suggested",
                    is_ai_suggested=True,
                    created_at=now,
                    updated_at=now
                )
            )

        return stories

    def _build_risk_register(
        self,
        doc_texts: Dict[str, str],
        scope_output: ScopeOutput,
        risk_output: RiskOutput,
        blocker_output: BlockerOutput,
        now: str
    ) -> List[RiskRegisterRecord]:
        records: List[RiskRegisterRecord] = []
        seen_ids = set()
        seen_titles = set()

        # Infer risk owners from action items / responsibilities where documented
        def match_owner(related_tasks: List[str], desc: str) -> str:
            blob = (" ".join(related_tasks) + " " + desc).lower()
            for a in blocker_output.action_items:
                if a.assigned_to and a.assigned_to.lower() != "not specified":
                    if any(w in blob for w in a.task.lower().split() if len(w) > 4):
                        return a.assigned_to
            for r in scope_output.responsibilities:
                for task_desc in r.assigned_responsibilities:
                    if any(w in blob for w in task_desc.lower().split() if len(w) > 4):
                        return r.person_or_role
            return "Not specified"

        valid_cats = {"Technical", "Schedule", "Resource", "Dependency", "Scope", "Documentation", "Quality", "Delivery"}

        for r in risk_output.identified_risks:
            rid = r.risk_id
            tkey = r.title.lower().strip()
            if rid in seen_ids or tkey in seen_titles:
                continue
            seen_ids.add(rid)
            seen_titles.add(tkey)

            cat = r.category if r.category in valid_cats else "Technical"
            owner = match_owner(r.related_tasks, r.description)
            records.append(
                RiskRegisterRecord(
                    risk_id=rid,
                    risk_title=r.title,
                    risk_description=r.description,
                    risk_category=cat,
                    probability=r.probability,
                    impact=r.impact,
                    severity=r.severity,
                    risk_owner=owner,
                    mitigation_strategy=r.mitigation,
                    contingency_plan=f"Escalate {rid} to Project Lead and re-plan impacted deliverables if unresolved within 48 hours.",
                    current_status="Open",
                    related_tasks_or_milestones=r.related_tasks or ["Core Delivery"],
                    source_document=", ".join(r.sources) if r.sources else "Project Documents",
                    evidence=r.evidence,
                    origin_type="Documented",
                    created_at=now,
                    updated_at=now
                )
            )

        # Add distinct AI-Predicted Documentation / Quality Risks derived from missing info & open questions
        next_num = len(records) + 1
        if scope_output.missing_information:
            title = "Incomplete Historical Velocity & Documentation Gaps"
            if title.lower() not in seen_titles:
                records.append(
                    RiskRegisterRecord(
                        risk_id=f"RISK-{next_num:02d}",
                        risk_title=title,
                        risk_description="Absence of historical velocity / burn-down metrics and pending documentation sign-offs limits deterministic schedule forecasting.",
                        risk_category="Documentation",
                        probability="Medium",
                        impact="Medium",
                        severity="Medium",
                        risk_owner="Not specified",
                        mitigation_strategy="Record sprint task completion velocity weekly and close documented open questions.",
                        contingency_plan="Use milestone gate reviews rather than velocity projections until 2 sprints of metrics exist.",
                        current_status="Open",
                        related_tasks_or_milestones=["Pilot Deployment Checklist"],
                        source_document="Multi-Agent Gap Analysis",
                        evidence=scope_output.missing_information[:2],
                        origin_type="AI-Predicted",
                        created_at=now,
                        updated_at=now
                    )
                )

        return records

    def _build_action_items(
        self,
        doc_texts: Dict[str, str],
        blocker_output: BlockerOutput,
        now: str
    ) -> List[ActionItemRecord]:
        items: List[ActionItemRecord] = []
        seen_ids = set()
        seen_tasks = set()

        blocker_lookup = {b.related_task.lower(): b for b in blocker_output.blockers}

        for a in blocker_output.action_items:
            aid = a.action_id
            tkey = re.sub(r"\W+", "", a.task.lower())[:50]
            if aid in seen_ids or tkey in seen_tasks:
                continue
            seen_ids.add(aid)
            seen_tasks.add(tkey)

            rel_blocker = "None"
            for b_key, b_obj in blocker_lookup.items():
                if aid.lower() in b_key or any(w in b_key for w in a.task.lower().split() if len(w) > 4):
                    rel_blocker = f"{b_obj.blocker_id}: {b_obj.title}"
                    break

            next_step = (
                f"Resolve blocker ({rel_blocker}) before continuing."
                if rel_blocker != "None"
                else f"Complete task and verify acceptance criteria with {a.assigned_to if a.assigned_to != 'Not specified' else 'team'}."
            )
            if "completed" in a.status.lower():
                next_step = "Verified completed in source records."

            items.append(
                ActionItemRecord(
                    action_id=aid,
                    task_title=a.task[:80],
                    description=a.task,
                    assigned_to=a.assigned_to or "Not specified",
                    priority=a.priority or "Medium",
                    due_date=a.deadline or "Not specified",
                    status=a.status or "Pending",
                    related_blocker=rel_blocker,
                    dependencies=[],
                    recommended_next_step=next_step,
                    source_document=a.source or "Project Documents",
                    created_at=now,
                    updated_at=now
                )
            )

        return items

    def _identify_missing_documentation(
        self,
        doc_texts: Dict[str, str],
        scope_output: ScopeOutput,
        risk_output: RiskOutput,
        blocker_output: BlockerOutput
    ) -> List[str]:
        gaps: List[str] = []
        combined = "\n".join(doc_texts.values()).lower()

        if "no decision was made" in combined or "pending approval" in combined:
            gaps.append("Formal sign-off / decision record for third-party email fallback and privacy review.")
        if "not yet provisioned" in combined or "hosting credentials" in combined:
            gaps.append("Test/Staging Environment Provisioning Runbook & hosting access schedule.")
        if "deployment checklist" in combined and "no draft recorded" in combined:
            gaps.append("Pilot Deployment Checklist and Student/Organizer User Guide (marked as 'no draft recorded').")
        if "velocity" not in combined and "burn-down" not in combined:
            gaps.append("Historical sprint velocity and burn-down metrics for predictive schedule forecasting.")
        if "test scenarios" in combined and ("cannot execute" in combined or "not ready" in combined):
            gaps.append("Executed End-to-End Test Report / QA Sign-Off Evidence (blocked on test environment).")

        for m in scope_output.missing_information:
            if m not in gaps and len(gaps) < 8:
                gaps.append(m)

        return gaps or ["No critical missing documentation gaps detected across uploaded artifacts."]


documentation_agent = DocumentationGenerationAgent()
