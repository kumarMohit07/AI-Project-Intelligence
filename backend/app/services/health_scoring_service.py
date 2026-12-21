import os
import re
import json
import threading
from datetime import datetime
from typing import List, Optional, Dict, Any, Tuple
from app.config import settings
from app.models.milestone3 import (
    ProjectHealthScore,
    DimensionScoreDetail,
    HealthWeights,
    HealthHistoryEntry,
    PortfolioHealthSummary
)
from app.agents.schemas import ScopeOutput, RiskOutput, BlockerOutput, CombinedAnalysisResponse


class HealthScoringService:
    """
    Deterministic Project Health Scoring Module.
    Computes Scope Clarity (40%), Timeline Health (35%), and Blocker Health (25%)
    strictly from real project documents and multi-agent intelligence outputs.
    """

    def __init__(self):
        self.storage_dir = settings.HEALTH_DIR
        os.makedirs(self.storage_dir, exist_ok=True)
        self._locks_guard = threading.Lock()
        self._project_locks: Dict[str, threading.Lock] = {}

    def _get_lock(self, project_id: str) -> threading.Lock:
        key = project_id or "default"
        with self._locks_guard:
            if key not in self._project_locks:
                self._project_locks[key] = threading.Lock()
            return self._project_locks[key]

    def _health_path(self, project_id: str) -> str:
        safe_id = "".join(c for c in (project_id or "default") if c.isalnum() or c in "-_")
        return os.path.join(self.storage_dir, f"{safe_id}_health.json")

    def _history_path(self, project_id: str) -> str:
        safe_id = "".join(c for c in (project_id or "default") if c.isalnum() or c in "-_")
        return os.path.join(self.storage_dir, f"{safe_id}_health_history.json")

    def get_health(self, project_id: str = "default") -> Optional[ProjectHealthScore]:
        from app.services.document_manager import document_manager
        docs = document_manager.list_documents(project_id=project_id)
        if not docs:
            return self._unavailable_score(project_id, HealthWeights())

        path = self._health_path(project_id)
        if os.path.exists(path):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    return ProjectHealthScore.model_validate(json.load(f))
            except Exception:
                pass

        with self._get_lock(project_id):
            if os.path.exists(path):
                try:
                    with open(path, "r", encoding="utf-8") as f:
                        return ProjectHealthScore.model_validate(json.load(f))
                except Exception:
                    pass
            return self._recalculate_unlocked(project_id=project_id, save_history=True)

    def get_history(self, project_id: str = "default") -> List[HealthHistoryEntry]:
        path = self._history_path(project_id)
        if not os.path.exists(path):
            return []
        try:
            with open(path, "r", encoding="utf-8") as f:
                raw = json.load(f)
                return [HealthHistoryEntry.model_validate(x) for x in raw]
        except Exception:
            return []

    def _append_history(self, project_id: str, health: ProjectHealthScore):
        history = self.get_history(project_id)
        if history:
            last = history[-1]
            if (
                last.overall_score == health.overall_score
                and last.scope_clarity_score == health.scope_clarity.score
                and last.timeline_health_score == health.timeline_health.score
                and last.blocker_health_score == health.blocker_health.score
            ):
                try:
                    delta_s = abs((datetime.fromisoformat(health.calculated_at) - datetime.fromisoformat(last.timestamp)).total_seconds())
                    if delta_s < 2.0:
                        return
                except Exception:
                    pass

        entry = HealthHistoryEntry(
            timestamp=health.calculated_at,
            overall_score=health.overall_score,
            classification=health.classification,
            scope_clarity_score=health.scope_clarity.score,
            timeline_health_score=health.timeline_health.score,
            blocker_health_score=health.blocker_health.score,
            is_provisional=health.is_provisional
        )
        history.append(entry)
        history = history[-30:]  # Keep last 30 snapshots
        with open(self._history_path(project_id), "w", encoding="utf-8") as f:
            json.dump([h.model_dump(mode="json") for h in history], f, indent=2)

    def _normalize_weights(self, weights: Optional[HealthWeights]) -> HealthWeights:
        w = weights or HealthWeights()
        total = w.scope_clarity + w.timeline_health + w.blocker_health
        if total <= 0:
            return HealthWeights()
        return HealthWeights(
            scope_clarity=round(w.scope_clarity / total, 4),
            timeline_health=round(w.timeline_health / total, 4),
            blocker_health=round(w.blocker_health / total, 4),
        )

    def _unavailable_score(self, project_id: str, weights: HealthWeights) -> ProjectHealthScore:
        now = datetime.utcnow().isoformat()
        empty_dim = lambda name, wt: DimensionScoreDetail(
            dimension=name,
            score=None,
            weight=wt,
            weighted_contribution=0.0,
            explanation=f"Insufficient project data to evaluate {name}.",
            positive_factors=[],
            negative_factors=[],
            missing_data_notes=["No uploaded project documents found in this workspace."]
        )
        return ProjectHealthScore(
            project_id=project_id,
            overall_score=None,
            classification="Unavailable",
            color="gray",
            is_provisional=True,
            weights=weights,
            scope_clarity=empty_dim("Scope Clarity", weights.scope_clarity),
            timeline_health=empty_dim("Timeline Health", weights.timeline_health),
            blocker_health=empty_dim("Blocker Health", weights.blocker_health),
            positive_factors=[],
            negative_factors=["No uploaded project documents exist in this workspace."],
            recommendations=["Upload project proposal, SRS, meeting notes, or sprint task trackers to compute real project health."],
            missing_information=["Knowledge base is empty for this project."],
            metrics_snapshot={"documents_count": 0},
            calculated_at=now
        )

    def recalculate_health(
        self,
        project_id: str = "default",
        weights: Optional[HealthWeights] = None,
        analysis: Optional[CombinedAnalysisResponse] = None,
        save_history: bool = True
    ) -> ProjectHealthScore:
        if analysis is not None:
            return self._recalculate_unlocked(
                project_id=project_id,
                weights=weights,
                analysis=analysis,
                save_history=save_history,
            )
        with self._get_lock(project_id):
            return self._recalculate_unlocked(
                project_id=project_id,
                weights=weights,
                analysis=None,
                save_history=save_history,
            )

    def _recalculate_unlocked(
        self,
        project_id: str = "default",
        weights: Optional[HealthWeights] = None,
        analysis: Optional[CombinedAnalysisResponse] = None,
        save_history: bool = True
    ) -> ProjectHealthScore:
        from app.services.document_manager import document_manager
        from app.agents.orchestrator import orchestrator

        norm_weights = self._normalize_weights(weights)
        docs = document_manager.list_documents(project_id=project_id)
        if not docs:
            res = self._unavailable_score(project_id, norm_weights)
            self._save_health(project_id, res)
            return res

        doc_ids = [d.id for d in docs]
        if analysis is None:
            analysis = orchestrator.get_results(project_id)
            status_info = orchestrator.get_status(project_id)
            is_stale = bool(status_info.get("is_stale"))
            if not analysis or is_stale or not (analysis.scope and analysis.risk and analysis.blockers):
                analysis = orchestrator.run_all(project_id=project_id, document_ids=doc_ids, force_refresh=True)

        scope = analysis.scope
        risk = analysis.risk
        blockers = analysis.blockers

        chunks = document_manager.get_all_project_chunks(project_id=project_id, document_ids=doc_ids)
        combined_text = "\n".join(c.content for c in chunks)

        return self.compute_from_outputs(
            project_id=project_id,
            docs_count=len(docs),
            combined_text=combined_text,
            scope=scope,
            risk=risk,
            blockers=blockers,
            weights=norm_weights,
            save_history=save_history
        )

    def compute_from_outputs(
        self,
        project_id: str,
        docs_count: int,
        combined_text: str,
        scope: Optional[ScopeOutput],
        risk: Optional[RiskOutput],
        blockers: Optional[BlockerOutput],
        weights: Optional[HealthWeights] = None,
        save_history: bool = True
    ) -> ProjectHealthScore:
        norm_weights = self._normalize_weights(weights)
        now = datetime.utcnow().isoformat()

        if docs_count == 0 or (scope is None and risk is None and blockers is None):
            res = self._unavailable_score(project_id, norm_weights)
            self._save_health(project_id, res)
            return res

        # Evaluate each dimension deterministically
        scope_detail, scope_provisional = self._score_scope_clarity(combined_text, scope, norm_weights.scope_clarity)
        timeline_detail, timeline_metrics, timeline_provisional = self._score_timeline_health(combined_text, scope, risk, blockers, norm_weights.timeline_health)
        blocker_detail, blocker_metrics, blocker_provisional = self._score_blocker_health(blockers, norm_weights.blocker_health)

        is_provisional = scope_provisional or timeline_provisional or blocker_provisional

        overall = round(
            (scope_detail.score or 0.0) * norm_weights.scope_clarity
            + (timeline_detail.score or 0.0) * norm_weights.timeline_health
            + (blocker_detail.score or 0.0) * norm_weights.blocker_health,
            1
        )
        overall = max(0.0, min(100.0, overall))

        if overall >= 80.0:
            classification = "Healthy"
            color = "green"
        elif overall >= 60.0:
            classification = "At Risk"
            color = "amber"
        else:
            classification = "Critical"
            color = "red"

        pos_factors = scope_detail.positive_factors + timeline_detail.positive_factors + blocker_detail.positive_factors
        neg_factors = scope_detail.negative_factors + timeline_detail.negative_factors + blocker_detail.negative_factors
        missing_notes = scope_detail.missing_data_notes + timeline_detail.missing_data_notes + blocker_detail.missing_data_notes

        recommendations: List[str] = []
        if (blocker_detail.score or 0) < 70:
            recommendations.append("Resolve active immediate blockers and pending external approvals before continuing downstream feature work.")
        if (timeline_detail.score or 0) < 70:
            recommendations.append("Re-baseline delayed or blocked critical-path tasks and accelerate QA environment readiness.")
        if (scope_detail.score or 0) < 80:
            recommendations.append("Close open scope questions and document explicit sign-offs for unconfirmed deliverables and NFR targets.")
        if risk and risk.recommendations:
            for r_rec in risk.recommendations[:2]:
                if r_rec not in recommendations:
                    recommendations.append(r_rec)

        snapshot = {
            "documents_count": docs_count,
            **timeline_metrics,
            **blocker_metrics,
            "risk_score": risk.overall_risk_score if risk else None,
            "deliverables_count": len(scope.deliverables) if scope else 0,
            "milestones_count": len(scope.milestones) if scope else 0,
        }

        health = ProjectHealthScore(
            project_id=project_id,
            overall_score=overall,
            classification=classification,
            color=color,
            is_provisional=is_provisional,
            weights=norm_weights,
            scope_clarity=scope_detail,
            timeline_health=timeline_detail,
            blocker_health=blocker_detail,
            positive_factors=pos_factors[:10],
            negative_factors=neg_factors[:10],
            recommendations=recommendations[:6],
            missing_information=list(dict.fromkeys(missing_notes)),
            metrics_snapshot=snapshot,
            calculated_at=now
        )

        self._save_health(project_id, health)
        if save_history:
            self._append_history(project_id, health)
        return health

    def _score_scope_clarity(
        self,
        combined_text: str,
        scope: Optional[ScopeOutput],
        weight: float
    ) -> Tuple[DimensionScoreDetail, bool]:
        pos: List[str] = []
        neg: List[str] = []
        missing: List[str] = []

        if scope is None:
            missing.append("Scope extraction analysis has not been run yet.")
            return DimensionScoreDetail(
                dimension="Scope Clarity",
                score=25.0,
                weight=weight,
                weighted_contribution=round(25.0 * weight, 2),
                explanation="Provisional baseline because Scope Agent output is missing; missing scope data is never scored as healthy.",
                positive_factors=[],
                negative_factors=["Scope extraction output missing."],
                missing_data_notes=missing
            ), True

        score = 0.0
        # 1. Defined objectives (up to 18 pts)
        if scope.goals:
            pts = min(18.0, 10.0 + len(scope.goals) * 2.0)
            score += pts
            pos.append(f"{len(scope.goals)} project objective(s) clearly documented.")
        else:
            neg.append("No clear project objectives documented.")
            missing.append("Project objectives missing.")

        # 2. Scope boundaries: included & excluded (up to 22 pts)
        if scope.scope.included:
            score += min(14.0, 6.0 + len(scope.scope.included) * 1.0)
            pos.append(f"{len(scope.scope.included)} in-scope features/requirements defined.")
        else:
            neg.append("In-scope functional features are poorly defined.")
        if scope.scope.excluded and not any("no explicit out-of-scope" in e.lower() for e in scope.scope.excluded):
            score += 8.0
            pos.append("Explicit out-of-scope boundaries defined to prevent scope creep.")

        # 3. Deliverables & acceptance criteria (up to 25 pts)
        has_ac = "acceptance criteria" in combined_text.lower() or "acceptance tests" in combined_text.lower()
        if scope.deliverables:
            score += min(15.0, 5.0 + len(scope.deliverables) * 2.0)
            pos.append(f"{len(scope.deliverables)} concrete deliverable(s) identified.")
        else:
            neg.append("No numbered deliverables found in uploaded documentation.")
            missing.append("Deliverables list is missing.")
        if has_ac:
            score += 10.0
            pos.append("Measurable acceptance criteria / tests documented in specifications.")
        else:
            neg.append("Explicit acceptance criteria missing for deliverables.")
            missing.append("Acceptance criteria missing.")

        # 4. Assigned responsibilities (up to 20 pts)
        if scope.responsibilities:
            score += min(20.0, 8.0 + len(scope.responsibilities) * 2.5)
            pos.append(f"Responsibilities mapped across {len(scope.responsibilities)} documented team role(s)/owner(s).")
        else:
            neg.append("Team member roles and responsibilities are unassigned.")
            missing.append("Responsibility assignments missing.")

        # 5. Milestones presence (up to 15 pts)
        if scope.milestones:
            score += min(15.0, 7.0 + len(scope.milestones) * 2.0)
            pos.append(f"{len(scope.milestones)} project milestone(s) established.")
        else:
            missing.append("Formal milestone schedule missing.")

        # Penalties for unclear scope / open questions / missing_information
        unclear_count = len(scope.scope.unclear)
        if unclear_count > 0:
            penalty = min(22.0, unclear_count * 3.5)
            score -= penalty
            neg.append(f"{unclear_count} scope ambiguity / open question(s) remain unresolved (-{penalty:.0f} pts).")

        if len(scope.missing_information) > 1:
            info_pen = min(10.0, (len(scope.missing_information) - 1) * 3.0)
            score -= info_pen
            neg.append(f"{len(scope.missing_information)} documentation gaps detected (-{info_pen:.0f} pts).")

        score = round(max(0.0, min(100.0, score)), 1)
        provisional = len(scope.deliverables) == 0 and len(scope.goals) == 0

        explanation = (
            f"Scored {score}/100 based on {len(scope.goals)} objectives, {len(scope.deliverables)} deliverables, "
            f"{len(scope.responsibilities)} assigned owners, and a penalty for {unclear_count} unresolved scope ambiguities."
        )
        return DimensionScoreDetail(
            dimension="Scope Clarity",
            score=score,
            weight=weight,
            weighted_contribution=round(score * weight, 2),
            explanation=explanation,
            positive_factors=pos,
            negative_factors=neg,
            missing_data_notes=missing
        ), provisional

    def _score_timeline_health(
        self,
        combined_text: str,
        scope: Optional[ScopeOutput],
        risk: Optional[RiskOutput],
        blockers: Optional[BlockerOutput],
        weight: float
    ) -> Tuple[DimensionScoreDetail, Dict[str, Any], bool]:
        pos: List[str] = []
        neg: List[str] = []
        missing: List[str] = []

        action_items = blockers.action_items if blockers else []
        total_tasks = len(action_items)
        completed_tasks = sum(1 for a in action_items if "completed" in a.status.lower() or "done" in a.status.lower())
        blocked_tasks = sum(1 for a in action_items if "block" in a.status.lower())
        delayed_tasks = sum(1 for a in action_items if "delay" in a.status.lower() or "slip" in a.status.lower() or "at risk" in a.status.lower())
        in_prog_tasks = sum(1 for a in action_items if "progress" in a.status.lower())

        # Determine reference date from reporting date in text or current UTC date
        ref_date = datetime.utcnow().date()
        rep_m = re.search(r"(?:Reporting date|Date|snapshot recorded|snapshot dated)[:\s]+(\d{1,2}\s+[A-Za-z]+\s+\d{4})", combined_text, re.I)
        if rep_m:
            for fmt in ("%d %B %Y", "%d %b %Y"):
                try:
                    ref_date = datetime.strptime(rep_m.group(1).strip(), fmt).date()
                    break
                except Exception:
                    pass

        overdue_tasks = 0
        for a in action_items:
            if "completed" in a.status.lower() or "done" in a.status.lower():
                continue
            dl = (a.deadline or "").strip()
            parsed_dl = None
            for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%d %b %Y", "%d %B %Y", "%B %d, %Y", "%m/%d/%Y", "%d/%m/%Y", "%d-%m-%Y"):
                try:
                    parsed_dl = datetime.strptime(dl, fmt).date()
                    break
                except Exception:
                    continue
            if parsed_dl and parsed_dl < ref_date:
                overdue_tasks += 1

        # Missing timeline data check (never treat missing timeline as healthy 100)
        has_schedule_evidence = total_tasks > 0 or (scope and len(scope.milestones) > 0) or (scope and len(scope.timelines) > 0)
        if not has_schedule_evidence:
            missing.append("No task tracker, sprint progress, or milestone deadlines found; scoring capped as provisional.")
            score = 35.0
            return DimensionScoreDetail(
                dimension="Timeline Health",
                score=score,
                weight=weight,
                weighted_contribution=round(score * weight, 2),
                explanation="Provisional score (35/100): missing task deadlines and milestone schedule prevents verifying schedule adherence.",
                positive_factors=[],
                negative_factors=["Schedule and milestone deadlines are missing from uploaded documents."],
                missing_data_notes=missing
            ), {
                "total_tasks": 0, "completed_tasks": 0, "overdue_tasks": 0,
                "blocked_tasks": 0, "delayed_tasks": 0
            }, True

        # Start from 92 if schedule evidence exists, deduct objectively for overdue/blocked/delayed/slippage
        score = 90.0

        if total_tasks > 0:
            completion_ratio = completed_tasks / total_tasks
            if completion_ratio >= 0.4:
                pos.append(f"{completed_tasks}/{total_tasks} tasks completed ({completion_ratio*100:.0f}% completion rate).")
            elif completed_tasks > 0:
                pos.append(f"{completed_tasks} task(s) completed and {in_prog_tasks} actively in progress.")
                score -= 6.0
            else:
                score -= 15.0
                neg.append("Zero tasks verified as completed in current task trackers.")

            if overdue_tasks > 0:
                pen = min(28.0, overdue_tasks * 8.0)
                score -= pen
                neg.append(f"{overdue_tasks} task(s) are overdue past {ref_date.isoformat()} (-{pen:.0f} pts).")

            if delayed_tasks > 0:
                pen = min(20.0, delayed_tasks * 10.0)
                score -= pen
                neg.append(f"{delayed_tasks} task(s) explicitly marked Delayed / At Risk (-{pen:.0f} pts).")

            if blocked_tasks > 0:
                pen = min(20.0, blocked_tasks * 6.5)
                score -= pen
                neg.append(f"{blocked_tasks} scheduled task(s) blocked on unresolved dependencies (-{pen:.0f} pts).")
        else:
            score -= 20.0
            missing.append("Granular task list CSV/XLSX missing; timeline evaluated only from milestone prose.")

        # Risk Agent delivery forecast impact
        if risk:
            sched_risks = [r for r in risk.identified_risks if r.category in ("Schedule", "Delivery", "Dependency")]
            if risk.delivery_challenges and not any("no major" in c.lower() or "no explicit" in c.lower() for c in risk.delivery_challenges):
                pen = min(15.0, len(risk.delivery_challenges) * 5.0)
                score -= pen
                neg.append(f"{len(risk.delivery_challenges)} delivery/schedule compression challenge(s) flagged (-{pen:.0f} pts).")
            elif sched_risks:
                pen = min(12.0, len(sched_risks) * 4.0)
                score -= pen

            if risk.overall_risk_score >= 70:
                score -= 8.0
                neg.append(f"High composite delivery risk ({risk.overall_risk_score}/100) indicates elevated slippage risk.")

        if "not started" in combined_text.lower() and "pilot" in combined_text.lower():
            pos.append("Pilot deployment date remains tracked as a fixed review gate.")

        if "velocity" not in combined_text.lower() and "burn" not in combined_text.lower():
            missing.append("Historical sprint velocity / burn-down metrics are missing; forecast relies on task status snapshots.")

        score = round(max(0.0, min(100.0, score)), 1)
        explanation = (
            f"Scored {score}/100 evaluating {total_tasks} tasks ({completed_tasks} completed, {overdue_tasks} overdue, "
            f"{delayed_tasks} delayed, {blocked_tasks} blocked) relative to reference date {ref_date.isoformat()}."
        )
        metrics = {
            "total_tasks": total_tasks,
            "completed_tasks": completed_tasks,
            "overdue_tasks": overdue_tasks,
            "blocked_tasks": blocked_tasks,
            "delayed_tasks": delayed_tasks,
            "reference_date": ref_date.isoformat()
        }
        return DimensionScoreDetail(
            dimension="Timeline Health",
            score=score,
            weight=weight,
            weighted_contribution=round(score * weight, 2),
            explanation=explanation,
            positive_factors=pos,
            negative_factors=neg,
            missing_data_notes=missing
        ), metrics, (total_tasks == 0)

    def _score_blocker_health(
        self,
        blockers: Optional[BlockerOutput],
        weight: float
    ) -> Tuple[DimensionScoreDetail, Dict[str, Any], bool]:
        pos: List[str] = []
        neg: List[str] = []
        missing: List[str] = []

        if blockers is None:
            missing.append("Blocker analysis has not been executed; missing blocker visibility cannot be treated as zero blockers.")
            return DimensionScoreDetail(
                dimension="Blocker Health",
                score=40.0,
                weight=weight,
                weighted_contribution=round(40.0 * weight, 2),
                explanation="Provisional score (40/100): Blocker Agent output is unavailable.",
                positive_factors=[],
                negative_factors=["No blocker tracking analysis available."],
                missing_data_notes=missing
            ), {"active_blockers_count": 0, "immediate_blockers_count": 0, "pending_decisions_count": 0}, True

        active_blockers = blockers.blockers
        immediate_count = sum(1 for b in active_blockers if b.severity.lower() in ("immediate", "critical"))
        high_count = sum(1 for b in active_blockers if b.severity.lower() == "high")
        pending_decisions = [p for p in blockers.pending_decisions if "no explicit pending" not in p.lower() and "no pending decisions found" not in p.lower()]
        unresolved_issues = [u for u in blockers.unresolved_issues if "no explicit unresolved" not in u.lower() and "no unresolved issues" not in u.lower()]

        score = 100.0
        if len(active_blockers) == 0 and len(pending_decisions) == 0:
            pos.append("Zero active blocking issues or unresolved approvals reported.")
        else:
            # Penalty per immediate/critical and high blocker
            blk_pen = immediate_count * 9.0 + high_count * 6.0 + max(0, len(active_blockers) - immediate_count - high_count) * 4.0
            blk_pen = min(60.0, blk_pen)
            score -= blk_pen
            if active_blockers:
                neg.append(f"{len(active_blockers)} active blocker(s) ({immediate_count} immediate/critical) impeding delivery (-{blk_pen:.0f} pts).")

            dec_pen = min(15.0, len(pending_decisions) * 2.5)
            if pending_decisions:
                score -= dec_pen
                neg.append(f"{len(pending_decisions)} pending decision(s) / unconfirmed approvals (-{dec_pen:.0f} pts).")

            if len(unresolved_issues) > len(active_blockers):
                extra = len(unresolved_issues) - len(active_blockers)
                iss_pen = min(10.0, extra * 2.5)
                score -= iss_pen
                neg.append(f"{extra} additional open technical/operational issue(s) noted (-{iss_pen:.0f} pts).")

        # Positive contrast if blockers have owners/action items assigned
        total_acts = len(blockers.action_items)
        assigned_acts = sum(1 for a in blockers.action_items if a.assigned_to.lower() not in ("not specified", "unassigned", "none", ""))
        if total_acts > 0 and assigned_acts == total_acts:
            pos.append(f"All {total_acts} extracted action items have explicit assigned owners.")
        elif total_acts > 0:
            pos.append(f"{assigned_acts}/{total_acts} action items have assigned owners.")

        score = round(max(0.0, min(100.0, score)), 1)
        explanation = (
            f"Scored {score}/100 reflecting {len(active_blockers)} active blocker(s) "
            f"({immediate_count} Immediate/Critical, {high_count} High) and {len(pending_decisions)} pending decision(s)."
        )
        metrics = {
            "active_blockers_count": len(active_blockers),
            "immediate_blockers_count": immediate_count,
            "pending_decisions_count": len(pending_decisions),
            "unresolved_issues_count": len(unresolved_issues)
        }
        return DimensionScoreDetail(
            dimension="Blocker Health",
            score=score,
            weight=weight,
            weighted_contribution=round(score * weight, 2),
            explanation=explanation,
            positive_factors=pos,
            negative_factors=neg,
            missing_data_notes=missing
        ), metrics, False

    def _save_health(self, project_id: str, health: ProjectHealthScore):
        os.makedirs(self.storage_dir, exist_ok=True)
        with open(self._health_path(project_id), "w", encoding="utf-8") as f:
            f.write(health.model_dump_json(indent=2))

    def get_portfolio_health(self) -> PortfolioHealthSummary:
        from app.services.project_service import project_service
        projects = project_service.list_projects()

        valid_scores: List[float] = []
        unavailable = 0
        summaries: List[Dict[str, Any]] = []

        for p in projects:
            h = self.get_health(p.id)
            if h and h.overall_score is not None:
                valid_scores.append(h.overall_score)
                summaries.append({
                    "project_id": p.id,
                    "project_name": p.name,
                    "overall_score": h.overall_score,
                    "classification": h.classification,
                    "color": h.color,
                    "is_provisional": h.is_provisional
                })
            else:
                unavailable += 1
                summaries.append({
                    "project_id": p.id,
                    "project_name": p.name,
                    "overall_score": None,
                    "classification": "Unavailable",
                    "color": "gray",
                    "is_provisional": True
                })

        if valid_scores:
            avg = round(sum(valid_scores) / len(valid_scores), 1)
            cls = "Healthy" if avg >= 80 else ("At Risk" if avg >= 60 else "Critical")
        else:
            avg = None
            cls = "Unavailable"

        return PortfolioHealthSummary(
            aggregation_method="Arithmetic mean of computed project-level health scores (projects with insufficient evidence are excluded from the numerator and reported separately).",
            portfolio_score=avg,
            portfolio_classification=cls,
            evaluated_projects_count=len(valid_scores),
            unavailable_projects_count=unavailable,
            project_scores=summaries
        )


health_scoring_service = HealthScoringService()
