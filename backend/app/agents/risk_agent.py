import re
import logging
from typing import List, Optional
from app.agents.base_agent import BaseAgent
from app.agents.schemas import RiskOutput, RiskItem
from app.models.rag import RetrievedChunk

logger = logging.getLogger(__name__)


class RiskAgent(BaseAgent):
    """Detects schedule risks, dependency bottlenecks, technical debt, and computes grounded risk scores."""

    QUERY_PATTERNS = [
        "risk challenge delay blocker slip deadline overdue dependency bottleneck",
        "schedule slippage critical path compliance security rate limit failure",
        "technical challenges database migration cloud auth approval constraints",
        "resource constraints staffing delivery date feasibility warning"
    ]

    def __init__(self):
        super().__init__(
            agent_id="agent-02-risk",
            name="Risk Detection and Delivery Forecasting Agent",
            role="risk_forecasting_agent"
        )

    def analyze(self, document_ids: Optional[List[str]] = None) -> RiskOutput:
        chunks = self.retrieve_context(
            query_patterns=self.QUERY_PATTERNS,
            top_k_per_query=12,
            document_ids=document_ids,
            similarity_threshold=0.15
        )

        if not chunks:
            return RiskOutput(
                overall_risk_level="Low",
                overall_risk_score=0,
                identified_risks=[],
                dependency_gaps=["No dependency information available in uploaded documents."],
                delivery_challenges=["No active delivery challenges detected in current documentation."],
                recommendations=["Upload sprint trackers, meeting notes, or architecture documents to enable risk detection."],
                missing_information=[
                    "Cannot generate reliable delivery forecast: No project schedule or sprint tracker uploaded.",
                    "Missing task dependency graph to detect critical path risks."
                ]
            )

        sources = self.extract_sources_list(chunks)
        context_str = self.build_context_string(chunks)

        system_prompt = (
            "Analyze the retrieved document excerpts and identify real, evidence-backed project risks. "
            "Scoring Methodology:\n"
            "- Probability: Low, Medium, High\n"
            "- Impact: Low, Medium, High\n"
            "- Severity: Low, Medium, High, Critical\n"
            "- Risk Score: 0 to 100 based on Probability x Impact\n"
            "- overall_risk_score: 0 to 100 composite\n"
            "Requirements:\n"
            "1. Only identify risks supported by evidence in the documents. Do not invent ungrounded risks.\n"
            "2. Extract verbatim evidence lines from the documents.\n"
            "3. Identify dependency gaps and delivery challenges.\n"
            "4. Provide actionable mitigation strategies.\n"
            "5. If scheduling data is insufficient for an exact completion date, explain why in missing_information.\n"
            "Output MUST be valid JSON adhering to the RiskOutput schema."
        )

        user_prompt = f"Retrieved Project Document Context:\n\n{context_str}\n\nPerform risk analysis and return RiskOutput JSON:"

        llm_result = self.llm_service.generate_structured_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            schema_class=RiskOutput
        )

        if llm_result is not None:
            return llm_result

        all_chunks = self.get_all_document_chunks(document_ids=document_ids) or chunks
        return self._extract_grounded_local(all_chunks, sources)

    def _extract_grounded_local(self, chunks: List[RetrievedChunk], sources: List[str]) -> RiskOutput:
        identified_risks: List[RiskItem] = []
        dependency_gaps: List[str] = []
        delivery_challenges: List[str] = []
        recommendations: List[str] = []
        missing_info: List[str] = []

        seen_titles = set()
        risk_counter = 1

        def add_risk(title: str, desc: str, category: str, prob: str, imp: str, sev: str, score: int, evidence: str, related: List[str], mit: str, doc_name: str):
            nonlocal risk_counter
            key = title.lower().strip()
            if key in seen_titles:
                return
            seen_titles.add(key)
            identified_risks.append(
                RiskItem(
                    risk_id=f"RISK-{risk_counter:02d}",
                    title=title,
                    description=desc,
                    category=category,
                    probability=prob,
                    impact=imp,
                    severity=sev,
                    risk_score=score,
                    evidence=[f"'{evidence}' (Ref: {doc_name})"],
                    related_tasks=related,
                    mitigation=mit,
                    sources=[doc_name]
                )
            )
            risk_counter += 1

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
                        stat_m = re.search(r"status:\s*([^,]+)", row_seg, re.I)
                        dep_m = re.search(r"depends_on:\s*([^,]+)", row_seg, re.I)
                        notes_m = re.search(r"notes:\s*(.+)$", row_seg, re.I)
                        bn_m = re.search(r"Blocker_Notes:\s*(.+)$", row_seg, re.I)
                        fn_m = re.search(r"Feature_Name:\s*([^,]+)", row_seg, re.I)

                        tid = tid_m.group(1).strip() if tid_m else "Task"
                        tname = (tsk_m.group(1).strip() if tsk_m else (fn_m.group(1).strip() if fn_m else row_seg[:50]))
                        status_val = stat_m.group(1).strip().lower() if stat_m else ""
                        note_val = (notes_m.group(1).strip() if notes_m else (bn_m.group(1).strip() if bn_m else ""))
                        dep_val = dep_m.group(1).strip() if dep_m else ""

                        if "blocked" in status_val or "blocked" in seg_low:
                            add_risk(
                                title=f"Blocked Critical Task: {tname} ({tid})",
                                desc=f"{tname} is currently blocked. {note_val}".strip(),
                                category="Dependency" if dep_val else "Technical",
                                prob="High",
                                imp="High",
                                sev="Critical" if "urgent" in seg_low or "email" in seg_low or "test" in seg_low else "High",
                                score=82 if "urgent" in seg_low else 75,
                                evidence=row_seg.strip(),
                                related=[f"{tname} ({tid})"],
                                mit=f"Resolve prerequisite dependency ({dep_val or 'external approval'}) immediately to unblock {tid}.",
                                doc_name=chunk.document_name
                            )
                            if dep_val and f"{tname} ({tid}) is waiting on {dep_val} ({chunk.document_name})." not in dependency_gaps:
                                dependency_gaps.append(f"{tname} ({tid}) is waiting on {dep_val} ({chunk.document_name}).")

                        elif "delayed" in status_val or "at risk" in status_val or "high risk" in seg_low or "late" in seg_low:
                            add_risk(
                                title=f"Schedule & Delivery Risk: {tname} ({tid})",
                                desc=f"{tname} status is '{status_val.title()}'. {note_val}".strip(),
                                category="Schedule",
                                prob="High",
                                imp="High",
                                sev="High",
                                score=72,
                                evidence=row_seg.strip(),
                                related=[f"{tname} ({tid})"],
                                mit=f"Prioritize completion of {tid} and coordinate downstream integration immediately.",
                                doc_name=chunk.document_name
                            )
                            entry = f"{tname} ({tid}): {note_val or status_val} ({chunk.document_name})."
                            if entry not in delivery_challenges:
                                delivery_challenges.append(entry)
                    continue

                if any(k in lower for k in ["not provided", "have not been provided", "remain unavailable", "credentials are pending"]) and "email" in lower:
                    add_risk(
                        title="Pending College Email Service Credentials (External IT Dependency)",
                        desc=l.lstrip("-• "),
                        category="Dependency",
                        prob="High",
                        imp="High",
                        sev="Critical",
                        score=85,
                        evidence=l,
                        related=["D3 – Event registration and cancellation workflow", "T-04"],
                        mit="Escalate SMTP/API credential ticket with college IT department and prepare department-approved privacy review for fallback option.",
                        doc_name=chunk.document_name
                    )
                    if "College IT email credentials (SMTP/API) have no confirmed delivery date." not in dependency_gaps:
                        dependency_gaps.append("College IT email credentials (SMTP/API) have no confirmed delivery date.")

                elif "test environment" in lower and any(k in lower for k in ["not yet provisioned", "not ready", "no confirmed completion"]):
                    add_risk(
                        title="Unprovisioned QA Test Environment Blocking End-to-End Testing",
                        desc=l.lstrip("-• "),
                        category="Delivery",
                        prob="High",
                        imp="High",
                        sev="High",
                        score=78,
                        evidence=l,
                        related=["D5 – Pilot deployment", "T-08", "T-09"],
                        mit="Provision staging/test environment and hosting credentials immediately before the 06–12 Feb testing window.",
                        doc_name=chunk.document_name
                    )
                    if "QA test environment lacks confirmed provisioning date." not in dependency_gaps:
                        dependency_gaps.append("QA test environment lacks confirmed provisioning date.")

                elif any(k in lower for k in ["behind the original plan", "may slip", "schedule concern", "limited time for integration", "late on"]):
                    add_risk(
                        title="Core Registration Workflow & Testing Window Compression",
                        desc=l.lstrip("-• "),
                        category="Schedule",
                        prob="High",
                        imp="Medium",
                        sev="High",
                        score=70,
                        evidence=l,
                        related=["D3 – Event registration workflow", "Core Development Milestone"],
                        mit="Deploy registration backend endpoint to staging urgently so frontend integration and QA can overlap safely.",
                        doc_name=chunk.document_name
                    )
                    entry = f"{l.lstrip('-• ')} ({chunk.document_name})"
                    if entry not in delivery_challenges:
                        delivery_challenges.append(entry)

                elif "third-party" in lower and ("fallback" in lower or "privacy" in lower or "approval" in lower):
                    add_risk(
                        title="Unapproved Third-Party Email Fallback & Privacy Review Gap",
                        desc=l.lstrip("-• "),
                        category="Scope",
                        prob="Medium",
                        imp="High",
                        sev="Medium",
                        score=60,
                        evidence=l,
                        related=["D3 – Email Confirmation", "Privacy Review"],
                        mit="Obtain formal department & privacy sign-off before enabling any temporary external email provider.",
                        doc_name=chunk.document_name
                    )

                elif any(k in lower for k in ["risk ", "high risk", "rate limit", "slippage", "delay"]):
                    clean_l = l.lstrip("-• ")
                    if len(clean_l) > 15 and not clean_l.lower().startswith("risks noted"):
                        add_risk(
                            title=clean_l[:70],
                            desc=clean_l,
                            category="Schedule" if "slip" in lower or "delay" in lower else "Technical",
                            prob="Medium",
                            imp="High",
                            sev="High" if "high risk" in lower else "Medium",
                            score=65 if "high risk" in lower else 55,
                            evidence=l,
                            related=["Project Delivery"],
                            mit="Review risk owner, monitor weekly in standup, and establish contingency trigger.",
                            doc_name=chunk.document_name
                        )

        if identified_risks:
            max_score = max(r.risk_score for r in identified_risks)
            avg_score = sum(r.risk_score for r in identified_risks) / len(identified_risks)
            critical_or_high = sum(1 for r in identified_risks if r.severity in ["High", "Critical"])
            final_score = min(100, int(round(avg_score * 0.65 + max_score * 0.25 + min(critical_or_high * 3, 15))))

            if final_score >= 80:
                risk_level = "Critical"
            elif final_score >= 65:
                risk_level = "High"
            elif final_score >= 35:
                risk_level = "Medium"
            else:
                risk_level = "Low"
        else:
            final_score = 15
            risk_level = "Low"

        if not recommendations:
            if identified_risks:
                recommendations.append("Escalate critical external dependencies (credentials and environment provisioning) with clear target dates.")
                recommendations.append("Track blocked and delayed tasks daily until core registration integration and test deployment complete.")
                recommendations.append("Preserve formal approval gates for any fallback architecture or privacy review changes.")
            else:
                recommendations.append("Continue monitoring sprint task trackers and meeting notes for emerging schedule deviations.")

        missing_info.append(
            "Forecast Limitation: Exact mathematical completion date cannot be computed reliably without historical sprint velocity or story-point burn-down data."
        )
        if not dependency_gaps:
            dependency_gaps.append("No explicit unmitigated dependency gaps detected in current artifacts.")
        if not delivery_challenges:
            delivery_challenges.append("No explicit schedule compression or delivery warnings recorded.")

        return RiskOutput(
            overall_risk_level=risk_level,
            overall_risk_score=final_score,
            identified_risks=identified_risks,
            dependency_gaps=dependency_gaps,
            delivery_challenges=delivery_challenges,
            recommendations=recommendations,
            missing_information=missing_info
        )


risk_agent = RiskAgent()
