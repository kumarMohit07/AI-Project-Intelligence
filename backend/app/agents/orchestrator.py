import os
import json
import time
import uuid
import logging
from datetime import datetime
from typing import Optional, List, Dict, Any
from app.config import settings
from app.agents.schemas import (
    ScopeOutput,
    RiskOutput,
    BlockerOutput,
    CombinedAnalysisResponse
)
from app.agents.scope_agent import scope_agent
from app.agents.risk_agent import risk_agent
from app.agents.blocker_agent import blocker_agent
from app.agents.documentation_agent import documentation_agent
from app.models.milestone3 import (
    DocumentationBundle,
    ProjectHealthScore,
    AgentExecutionLogEntry,
    AgentMonitorStatus
)

logger = logging.getLogger(__name__)

AGENT_CATALOG = [
    {
        "agent_id": "agent-01-scope",
        "name": "Scope and Deliverable Extraction Agent",
        "role": "scope_deliverables_agent",
        "description": "Extracts project objectives, scope boundaries, milestones, timelines, deliverables, and team responsibilities."
    },
    {
        "agent_id": "agent-02-risk",
        "name": "Risk Detection and Delivery Forecasting Agent",
        "role": "risk_forecasting_agent",
        "description": "Detects schedule slippages, dependency bottlenecks, delivery challenges, and computes risk severity scores."
    },
    {
        "agent_id": "agent-03-blockers",
        "name": "Blocker and Action Item Identification Agent",
        "role": "blocker_action_items_agent",
        "description": "Mines meeting notes, standups, and task trackers for blockers, pending decisions, and assigned action items."
    },
    {
        "agent_id": "agent-04-documentation",
        "name": "Documentation Generation Agent",
        "role": "documentation_generation_agent",
        "description": "Generates structured User Stories, Risk Register, Action Items, and Missing Documentation insights with provenance."
    }
]


class AgentOrchestrator:
    def __init__(self):
        self.scope_agent = scope_agent
        self.risk_agent = risk_agent
        self.blocker_agent = blocker_agent
        self.documentation_agent = documentation_agent
        self.storage_dir = settings.AGENT_RESULTS_DIR
        self.logs_dir = settings.AGENT_LOGS_DIR
        os.makedirs(self.storage_dir, exist_ok=True)
        os.makedirs(self.logs_dir, exist_ok=True)

    def _result_file_path(self, project_id: str) -> str:
        safe_id = "".join(c for c in (project_id or "default") if c.isalnum() or c in "-_")
        return os.path.join(self.storage_dir, f"{safe_id}_analysis.json")

    def _log_file_path(self, project_id: str) -> str:
        safe_id = "".join(c for c in (project_id or "default") if c.isalnum() or c in "-_")
        return os.path.join(self.logs_dir, f"{safe_id}_logs.json")

    def _get_effective_id(self, project_id: str, document_ids: Optional[List[str]] = None) -> str:
        if document_ids and len(document_ids) == 1:
            return f"{project_id}_doc_{document_ids[0]}"
        return project_id

    def _resolve_project_document_ids(self, project_id: str, document_ids: Optional[List[str]] = None) -> List[str]:
        from app.services.document_manager import document_manager
        from app.services.project_service import project_service

        project_docs = document_manager.list_documents(project_id=project_id)
        # Backward compatibility: if caller uses an unregistered legacy cache ID (e.g. "test_proj"), use default docs
        if not project_docs and project_id != "default" and project_service.get_project(project_id) is None:
            project_docs = document_manager.list_documents(project_id="default")

        if not project_docs:
            raise ValueError("No project documents available to analyze. Please upload documents first.")

        if document_ids is not None:
            existing_ids = {d.id for d in project_docs}
            valid_ids = [d_id for d_id in document_ids if d_id in existing_ids]
            if not valid_ids:
                raise ValueError("Selected document does not exist in this project workspace.")
            return valid_ids

        return [d.id for d in project_docs if d.status.value == "completed"]

    # ---------------------------------------------------------
    # Real Execution Logging
    # ---------------------------------------------------------
    def _load_logs(self, project_id: str) -> Dict[str, List[AgentExecutionLogEntry]]:
        path = self._log_file_path(project_id)
        if not os.path.exists(path):
            return {}
        try:
            with open(path, "r", encoding="utf-8") as f:
                raw = json.load(f)
                return {
                    aid: [AgentExecutionLogEntry.model_validate(item) for item in items]
                    for aid, items in raw.items()
                }
        except Exception:
            return {}

    def _save_logs(self, project_id: str, logs: Dict[str, List[AgentExecutionLogEntry]]):
        path = self._log_file_path(project_id)
        os.makedirs(self.logs_dir, exist_ok=True)
        serializable = {aid: [e.model_dump(mode="json") for e in items[-15:]] for aid, items in logs.items()}
        with open(path, "w", encoding="utf-8") as f:
            json.dump(serializable, f, indent=2)

    def _record_execution(
        self,
        project_id: str,
        agent_id: str,
        status: str,
        started_at: str,
        duration_ms: float,
        processed_docs: int,
        generated_count: int,
        warnings: Optional[List[str]] = None,
        error_message: Optional[str] = None,
        execution_id: Optional[str] = None
    ):
        logs = self._load_logs(project_id)
        agent_meta = next((a for a in AGENT_CATALOG if a["agent_id"] == agent_id), {"name": agent_id})
        history = logs.get(agent_id, [])

        eid = execution_id or f"exec-{uuid.uuid4().hex[:8]}"
        entry = AgentExecutionLogEntry(
            execution_id=eid,
            agent_id=agent_id,
            agent_name=agent_meta["name"],
            project_id=project_id,
            status=status,
            started_at=started_at,
            completed_at=datetime.utcnow().isoformat() if status in ("Completed", "Failed") else None,
            duration_ms=round(duration_ms, 2),
            processed_documents=processed_docs,
            generated_results_count=generated_count,
            warnings=warnings or [],
            error_message=error_message
        )

        # Replace existing running entry with same execution_id if present
        replaced = False
        for idx, existing in enumerate(history):
            if existing.execution_id == eid:
                history[idx] = entry
                replaced = True
                break
        if not replaced:
            history.append(entry)

        logs[agent_id] = history[-15:]
        self._save_logs(project_id, logs)

    def get_agents_monitor_status(self, project_id: str = "default") -> List[AgentMonitorStatus]:
        logs = self._load_logs(project_id)
        statuses: List[AgentMonitorStatus] = []
        for meta in AGENT_CATALOG:
            aid = meta["agent_id"]
            hist = logs.get(aid, [])
            latest = hist[-1] if hist else None
            statuses.append(
                AgentMonitorStatus(
                    agent_id=aid,
                    name=meta["name"],
                    role=meta["role"],
                    description=meta["description"],
                    status=latest.status if latest else "Idle",
                    last_execution_time=latest.completed_at or latest.started_at if latest else None,
                    execution_duration_ms=latest.duration_ms if latest else 0.0,
                    processed_documents=latest.processed_documents if latest else 0,
                    generated_results_count=latest.generated_results_count if latest else 0,
                    warnings=latest.warnings if latest else [],
                    error_message=latest.error_message if latest else None,
                    recent_history=list(reversed(hist[-8:]))
                )
            )
        return statuses

    # ---------------------------------------------------------
    # Individual Agent Runners
    # ---------------------------------------------------------
    def run_scope_agent(
        self,
        project_id: str = "default",
        document_ids: Optional[List[str]] = None
    ) -> ScopeOutput:
        scoped_ids = self._resolve_project_document_ids(project_id, document_ids)
        effective_id = self._get_effective_id(project_id, document_ids)
        t0 = time.time()
        started = datetime.utcnow().isoformat()
        eid = f"exec-{uuid.uuid4().hex[:8]}"
        self._record_execution(project_id, "agent-01-scope", "Running", started, 0.0, len(scoped_ids), 0, execution_id=eid)
        try:
            result = self.scope_agent.analyze(document_ids=scoped_ids)
            self._update_cached_component(effective_id, "scope", result)
            dur = (time.time() - t0) * 1000
            count = len(result.goals) + len(result.deliverables) + len(result.milestones)
            self._record_execution(project_id, "agent-01-scope", "Completed", started, dur, len(scoped_ids), count, warnings=result.missing_information[:2], execution_id=eid)
            self._refresh_health_safely(project_id)
            return result
        except Exception as e:
            dur = (time.time() - t0) * 1000
            self._record_execution(project_id, "agent-01-scope", "Failed", started, dur, len(scoped_ids), 0, error_message=str(e), execution_id=eid)
            raise

    def run_risk_agent(
        self,
        project_id: str = "default",
        document_ids: Optional[List[str]] = None
    ) -> RiskOutput:
        scoped_ids = self._resolve_project_document_ids(project_id, document_ids)
        effective_id = self._get_effective_id(project_id, document_ids)
        t0 = time.time()
        started = datetime.utcnow().isoformat()
        eid = f"exec-{uuid.uuid4().hex[:8]}"
        self._record_execution(project_id, "agent-02-risk", "Running", started, 0.0, len(scoped_ids), 0, execution_id=eid)
        try:
            result = self.risk_agent.analyze(document_ids=scoped_ids)
            self._update_cached_component(effective_id, "risk", result)
            dur = (time.time() - t0) * 1000
            self._record_execution(project_id, "agent-02-risk", "Completed", started, dur, len(scoped_ids), len(result.identified_risks), warnings=result.missing_information[:2], execution_id=eid)
            self._refresh_health_safely(project_id)
            return result
        except Exception as e:
            dur = (time.time() - t0) * 1000
            self._record_execution(project_id, "agent-02-risk", "Failed", started, dur, len(scoped_ids), 0, error_message=str(e), execution_id=eid)
            raise

    def run_blocker_agent(
        self,
        project_id: str = "default",
        document_ids: Optional[List[str]] = None
    ) -> BlockerOutput:
        scoped_ids = self._resolve_project_document_ids(project_id, document_ids)
        effective_id = self._get_effective_id(project_id, document_ids)
        t0 = time.time()
        started = datetime.utcnow().isoformat()
        eid = f"exec-{uuid.uuid4().hex[:8]}"
        self._record_execution(project_id, "agent-03-blockers", "Running", started, 0.0, len(scoped_ids), 0, execution_id=eid)
        try:
            result = self.blocker_agent.analyze(document_ids=scoped_ids)
            self._update_cached_component(effective_id, "blockers", result)
            dur = (time.time() - t0) * 1000
            count = len(result.blockers) + len(result.action_items)
            self._record_execution(project_id, "agent-03-blockers", "Completed", started, dur, len(scoped_ids), count, execution_id=eid)
            self._refresh_health_safely(project_id)
            return result
        except Exception as e:
            dur = (time.time() - t0) * 1000
            self._record_execution(project_id, "agent-03-blockers", "Failed", started, dur, len(scoped_ids), 0, error_message=str(e), execution_id=eid)
            raise

    def run_documentation_agent(
        self,
        project_id: str = "default",
        document_ids: Optional[List[str]] = None,
        doc_types: Optional[List[str]] = None,
        overwrite_manual: bool = False
    ) -> DocumentationBundle:
        from app.services.documentation_service import documentation_service
        scoped_ids = self._resolve_project_document_ids(project_id, document_ids)
        t0 = time.time()
        started = datetime.utcnow().isoformat()
        eid = f"exec-{uuid.uuid4().hex[:8]}"
        self._record_execution(project_id, "agent-04-documentation", "Running", started, 0.0, len(scoped_ids), 0, execution_id=eid)
        try:
            cached = self.get_results(project_id)
            bundle = documentation_service.generate_and_save(
                project_id=project_id,
                doc_types=doc_types or ["all"],
                overwrite_manual=overwrite_manual,
                document_ids=scoped_ids,
                scope_output=cached.scope if cached else None,
                risk_output=cached.risk if cached else None,
                blocker_output=cached.blockers if cached else None
            )
            dur = (time.time() - t0) * 1000
            count = len(bundle.user_stories) + len(bundle.risk_register) + len(bundle.action_items)
            self._record_execution(project_id, "agent-04-documentation", "Completed", started, dur, len(scoped_ids), count, warnings=bundle.generation_warnings, execution_id=eid)
            if cached:
                cached.documentation = bundle.model_dump(mode="json")
                self._save_results(project_id, cached)
            return bundle
        except Exception as e:
            dur = (time.time() - t0) * 1000
            self._record_execution(project_id, "agent-04-documentation", "Failed", started, dur, len(scoped_ids), 0, error_message=str(e), execution_id=eid)
            raise

    def run_agent_by_id(
        self,
        agent_id: str,
        project_id: str = "default",
        document_ids: Optional[List[str]] = None
    ) -> Any:
        if agent_id in ("agent-01-scope", "scope", "scope_deliverables_agent"):
            return self.run_scope_agent(project_id=project_id, document_ids=document_ids)
        elif agent_id in ("agent-02-risk", "risk", "risk_forecasting_agent"):
            return self.run_risk_agent(project_id=project_id, document_ids=document_ids)
        elif agent_id in ("agent-03-blockers", "blockers", "blocker_action_items_agent"):
            return self.run_blocker_agent(project_id=project_id, document_ids=document_ids)
        elif agent_id in ("agent-04-documentation", "documentation", "documentation_generation_agent"):
            return self.run_documentation_agent(project_id=project_id, document_ids=document_ids)
        else:
            raise ValueError(f"Unknown agent ID: '{agent_id}'")

    def _refresh_health_safely(self, project_id: str):
        try:
            from app.services.health_scoring_service import health_scoring_service
            health_scoring_service.recalculate_health(project_id=project_id, save_history=True)
        except Exception as e:
            logger.warning(f"Health recalculation skipped for '{project_id}': {e}")

    # ---------------------------------------------------------
    # Full 4-Agent + Health Scoring Pipeline
    # ---------------------------------------------------------
    def run_all(
        self,
        project_id: str = "default",
        document_ids: Optional[List[str]] = None,
        force_refresh: bool = False,
        preserve_previous_on_failure: bool = True
    ) -> CombinedAnalysisResponse:
        from app.services.documentation_service import documentation_service
        from app.services.health_scoring_service import health_scoring_service

        scoped_ids = self._resolve_project_document_ids(project_id, document_ids)
        effective_id = self._get_effective_id(project_id, document_ids if (document_ids and len(document_ids) == 1) else None)
        start_time = time.time()

        prev_cached = self.get_results(effective_id)
        if not force_refresh:
            if prev_cached and prev_cached.scope and prev_cached.risk and prev_cached.blockers:
                return prev_cached

        errors: Dict[str, str] = {}
        scope_res: Optional[ScopeOutput] = None
        risk_res: Optional[RiskOutput] = None
        blocker_res: Optional[BlockerOutput] = None
        doc_bundle: Optional[DocumentationBundle] = None
        health_res: Optional[ProjectHealthScore] = None

        # Agent 1: Scope
        t1 = time.time()
        s1 = datetime.utcnow().isoformat()
        e1 = f"exec-{uuid.uuid4().hex[:8]}"
        self._record_execution(project_id, "agent-01-scope", "Running", s1, 0.0, len(scoped_ids), 0, execution_id=e1)
        try:
            scope_res = self.scope_agent.analyze(document_ids=scoped_ids)
            cnt1 = len(scope_res.goals) + len(scope_res.deliverables) + len(scope_res.milestones)
            self._record_execution(project_id, "agent-01-scope", "Completed", s1, (time.time() - t1) * 1000, len(scoped_ids), cnt1, warnings=scope_res.missing_information[:2], execution_id=e1)
        except Exception as e:
            logger.error(f"Scope Agent failed: {str(e)}")
            errors["scope_agent"] = str(e)
            self._record_execution(project_id, "agent-01-scope", "Failed", s1, (time.time() - t1) * 1000, len(scoped_ids), 0, error_message=str(e), execution_id=e1)

        # Agent 2: Risk
        t2 = time.time()
        s2 = datetime.utcnow().isoformat()
        e2 = f"exec-{uuid.uuid4().hex[:8]}"
        self._record_execution(project_id, "agent-02-risk", "Running", s2, 0.0, len(scoped_ids), 0, execution_id=e2)
        try:
            risk_res = self.risk_agent.analyze(document_ids=scoped_ids)
            self._record_execution(project_id, "agent-02-risk", "Completed", s2, (time.time() - t2) * 1000, len(scoped_ids), len(risk_res.identified_risks), warnings=risk_res.missing_information[:2], execution_id=e2)
        except Exception as e:
            logger.error(f"Risk Agent failed: {str(e)}")
            errors["risk_agent"] = str(e)
            self._record_execution(project_id, "agent-02-risk", "Failed", s2, (time.time() - t2) * 1000, len(scoped_ids), 0, error_message=str(e), execution_id=e2)

        # Agent 3: Blockers
        t3 = time.time()
        s3 = datetime.utcnow().isoformat()
        e3 = f"exec-{uuid.uuid4().hex[:8]}"
        self._record_execution(project_id, "agent-03-blockers", "Running", s3, 0.0, len(scoped_ids), 0, execution_id=e3)
        try:
            blocker_res = self.blocker_agent.analyze(document_ids=scoped_ids)
            cnt3 = len(blocker_res.blockers) + len(blocker_res.action_items)
            self._record_execution(project_id, "agent-03-blockers", "Completed", s3, (time.time() - t3) * 1000, len(scoped_ids), cnt3, execution_id=e3)
        except Exception as e:
            logger.error(f"Blocker Agent failed: {str(e)}")
            errors["blocker_agent"] = str(e)
            self._record_execution(project_id, "agent-03-blockers", "Failed", s3, (time.time() - t3) * 1000, len(scoped_ids), 0, error_message=str(e), execution_id=e3)

        # Agent 4: Documentation Generation (reusing Scope, Risk, Blocker outputs)
        t4 = time.time()
        s4 = datetime.utcnow().isoformat()
        e4 = f"exec-{uuid.uuid4().hex[:8]}"
        self._record_execution(project_id, "agent-04-documentation", "Running", s4, 0.0, len(scoped_ids), 0, execution_id=e4)
        try:
            doc_bundle = documentation_service.generate_and_save(
                project_id=effective_id,
                doc_types=["all"],
                overwrite_manual=False,
                document_ids=scoped_ids,
                scope_output=scope_res,
                risk_output=risk_res,
                blocker_output=blocker_res
            )
            cnt4 = len(doc_bundle.user_stories) + len(doc_bundle.risk_register) + len(doc_bundle.action_items)
            self._record_execution(project_id, "agent-04-documentation", "Completed", s4, (time.time() - t4) * 1000, len(scoped_ids), cnt4, warnings=doc_bundle.generation_warnings, execution_id=e4)
        except Exception as e:
            logger.error(f"Documentation Agent failed: {str(e)}")
            errors["documentation_agent"] = str(e)
            self._record_execution(project_id, "agent-04-documentation", "Failed", s4, (time.time() - t4) * 1000, len(scoped_ids), 0, error_message=str(e), execution_id=e4)

        # Preserve last successful agent outputs if an incremental refresh step failed
        if preserve_previous_on_failure and prev_cached:
            if scope_res is None and prev_cached.scope is not None:
                scope_res = prev_cached.scope
            if risk_res is None and prev_cached.risk is not None:
                risk_res = prev_cached.risk
            if blocker_res is None and prev_cached.blockers is not None:
                blocker_res = prev_cached.blockers
            if doc_bundle is None and prev_cached.documentation is not None:
                try:
                    doc_bundle = DocumentationBundle.model_validate(prev_cached.documentation)
                except Exception:
                    pass

        # Combined Analysis Payload
        interim = CombinedAnalysisResponse(
            project_id=effective_id,
            timestamp=datetime.utcnow().isoformat(),
            status="completed" if not errors else ("partial" if (scope_res or risk_res or blocker_res) else "failed"),
            execution_time_ms=round((time.time() - start_time) * 1000, 2),
            scope=scope_res,
            risk=risk_res,
            blockers=blocker_res,
            documentation=doc_bundle.model_dump(mode="json") if doc_bundle else None,
            errors=errors
        )

        # Project Health Scoring Module
        try:
            health_res = health_scoring_service.recalculate_health(
                project_id=effective_id,
                analysis=interim,
                save_history=True
            )
            interim.health = health_res.model_dump(mode="json")
        except Exception as e:
            logger.error(f"Project Health calculation failed: {str(e)}")
            errors["health_scoring"] = str(e)

        interim.execution_time_ms = round((time.time() - start_time) * 1000, 2)
        self._save_results(effective_id, interim)
        return interim

    def get_results(self, project_id: str = "default") -> Optional[CombinedAnalysisResponse]:
        from app.services.document_manager import document_manager
        from app.services.project_service import project_service
        base_pid = project_id.split("_doc_")[0] if "_doc_" in project_id else project_id
        docs = document_manager.list_documents(project_id=base_pid)
        if not docs and base_pid != "default" and project_service.get_project(base_pid) is None:
            docs = document_manager.list_documents(project_id="default")

        if not docs:
            path = self._result_file_path(project_id)
            if os.path.exists(path):
                try:
                    os.remove(path)
                except Exception:
                    pass
            return None

        if "_doc_" in project_id:
            doc_id = project_id.split("_doc_")[-1]
            if not any(d.id == doc_id for d in docs):
                path = self._result_file_path(project_id)
                if os.path.exists(path):
                    try:
                        os.remove(path)
                    except Exception:
                        pass
                return None

        path = self._result_file_path(project_id)
        if not os.path.exists(path):
            return None
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
                return CombinedAnalysisResponse.model_validate(data)
        except Exception as e:
            logger.warning(f"Failed to load cached analysis for '{project_id}': {str(e)}")
            return None

    def purge_all_results(self):
        if os.path.exists(self.storage_dir):
            for fname in os.listdir(self.storage_dir):
                if fname.endswith(".json"):
                    try:
                        os.remove(os.path.join(self.storage_dir, fname))
                    except Exception:
                        pass

    def get_document_results(self, doc_id: str, project_id: str = "default") -> Optional[CombinedAnalysisResponse]:
        cache_id = f"{project_id}_doc_{doc_id}"
        return self.get_results(cache_id)

    def get_all_documents_breakdown(self, project_id: str = "default") -> Dict[str, Any]:
        from app.services.document_manager import document_manager
        docs = document_manager.list_documents(project_id=project_id)
        breakdown: Dict[str, Any] = {}
        for d in docs:
            doc_res = self.get_document_results(d.id, project_id)
            breakdown[d.id] = {
                "document": d.model_dump(mode="json"),
                "analysis": doc_res.model_dump(mode="json") if doc_res else None
            }
        return breakdown

    def get_status(self, project_id: str = "default") -> Dict[str, Any]:
        from app.services.document_manager import document_manager
        results = self.get_results(project_id)
        monitor_agents = self.get_agents_monitor_status(project_id)
        kb_last_updated_at = document_manager.get_kb_last_updated_at(project_id)
        is_stale = bool(
            kb_last_updated_at
            and (results is None or not results.timestamp or kb_last_updated_at > results.timestamp)
        )
        if not results:
            return {
                "project_id": project_id,
                "has_analysis": False,
                "status": "not_started",
                "timestamp": None,
                "kb_last_updated_at": kb_last_updated_at,
                "is_stale": is_stale,
                "agents": [a.model_dump(mode="json") for a in monitor_agents]
            }
        return {
            "project_id": project_id,
            "has_analysis": True,
            "status": results.status,
            "timestamp": results.timestamp,
            "kb_last_updated_at": kb_last_updated_at,
            "is_stale": is_stale,
            "execution_time_ms": results.execution_time_ms,
            "has_scope": results.scope is not None,
            "has_risk": results.risk is not None,
            "has_blockers": results.blockers is not None,
            "has_documentation": results.documentation is not None,
            "has_health": results.health is not None,
            "errors": results.errors,
            "agents": [a.model_dump(mode="json") for a in monitor_agents]
        }

    def _update_cached_component(self, project_id: str, component_key: str, component_obj: Any):
        cached = self.get_results(project_id) or CombinedAnalysisResponse(
            project_id=project_id,
            timestamp=datetime.utcnow().isoformat(),
            status="partial"
        )
        setattr(cached, component_key, component_obj)
        cached.timestamp = datetime.utcnow().isoformat()
        if cached.scope and cached.risk and cached.blockers:
            cached.status = "completed"
        self._save_results(project_id, cached)

    def _save_results(self, project_id: str, results: CombinedAnalysisResponse):
        os.makedirs(self.storage_dir, exist_ok=True)
        path = self._result_file_path(project_id)
        with open(path, "w", encoding="utf-8") as f:
            f.write(results.model_dump_json(indent=2))


orchestrator = AgentOrchestrator()
