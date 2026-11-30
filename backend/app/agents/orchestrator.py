import os
import json
import time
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

logger = logging.getLogger(__name__)

class AgentOrchestrator:
    def __init__(self):
        self.scope_agent = scope_agent
        self.risk_agent = risk_agent
        self.blocker_agent = blocker_agent
        self.storage_dir = settings.AGENT_RESULTS_DIR
        os.makedirs(self.storage_dir, exist_ok=True)

    def _result_file_path(self, project_id: str) -> str:
        safe_id = "".join(c for c in project_id if c.isalnum() or c in "-_")
        return os.path.join(self.storage_dir, f"{safe_id}_analysis.json")

    def _get_effective_id(self, project_id: str, document_ids: Optional[List[str]] = None) -> str:
        if document_ids and len(document_ids) == 1:
            return f"{project_id}_doc_{document_ids[0]}"
        return project_id

    def run_scope_agent(
        self,
        project_id: str = "default",
        document_ids: Optional[List[str]] = None
    ) -> ScopeOutput:
        from app.services.document_manager import document_manager
        docs = document_manager.list_documents()
        if not docs:
            raise ValueError("No project documents available to analyze. Please upload documents first.")

        effective_id = self._get_effective_id(project_id, document_ids)
        result = self.scope_agent.analyze(document_ids=document_ids)
        self._update_cached_component(effective_id, "scope", result)
        return result

    def run_risk_agent(
        self,
        project_id: str = "default",
        document_ids: Optional[List[str]] = None
    ) -> RiskOutput:
        from app.services.document_manager import document_manager
        docs = document_manager.list_documents()
        if not docs:
            raise ValueError("No project documents available to analyze. Please upload documents first.")

        effective_id = self._get_effective_id(project_id, document_ids)
        result = self.risk_agent.analyze(document_ids=document_ids)
        self._update_cached_component(effective_id, "risk", result)
        return result

    def run_blocker_agent(
        self,
        project_id: str = "default",
        document_ids: Optional[List[str]] = None
    ) -> BlockerOutput:
        from app.services.document_manager import document_manager
        docs = document_manager.list_documents()
        if not docs:
            raise ValueError("No project documents available to analyze. Please upload documents first.")

        effective_id = self._get_effective_id(project_id, document_ids)
        result = self.blocker_agent.analyze(document_ids=document_ids)
        self._update_cached_component(effective_id, "blockers", result)
        return result

    def run_all(
        self,
        project_id: str = "default",
        document_ids: Optional[List[str]] = None,
        force_refresh: bool = False
    ) -> CombinedAnalysisResponse:
        from app.services.document_manager import document_manager
        docs = document_manager.list_documents()
        if not docs:
            raise ValueError("No project documents available to analyze. Please upload documents first.")

        if document_ids:
            existing_ids = {d.id for d in docs}
            valid_ids = [d_id for d_id in document_ids if d_id in existing_ids]
            if not valid_ids:
                raise ValueError("Selected document does not exist in the project knowledge base.")
            document_ids = valid_ids

        effective_id = self._get_effective_id(project_id, document_ids)
        start_time = time.time()

        if not force_refresh:
            cached = self.get_results(effective_id)
            if cached and cached.scope and cached.risk and cached.blockers:
                return cached

        errors: Dict[str, str] = {}
        scope_res: Optional[ScopeOutput] = None
        risk_res: Optional[RiskOutput] = None
        blocker_res: Optional[BlockerOutput] = None

        try:
            scope_res = self.scope_agent.analyze(document_ids=document_ids)
        except Exception as e:
            logger.error(f"Scope Agent failed: {str(e)}")
            errors["scope_agent"] = str(e)

        try:
            risk_res = self.risk_agent.analyze(document_ids=document_ids)
        except Exception as e:
            logger.error(f"Risk Agent failed: {str(e)}")
            errors["risk_agent"] = str(e)

        try:
            blocker_res = self.blocker_agent.analyze(document_ids=document_ids)
        except Exception as e:
            logger.error(f"Blocker Agent failed: {str(e)}")
            errors["blocker_agent"] = str(e)

        duration = round((time.time() - start_time) * 1000, 2)
        overall_status = "completed" if not errors else ("partial" if (scope_res or risk_res or blocker_res) else "failed")

        combined = CombinedAnalysisResponse(
            project_id=effective_id,
            timestamp=datetime.utcnow().isoformat(),
            status=overall_status,
            execution_time_ms=duration,
            scope=scope_res,
            risk=risk_res,
            blockers=blocker_res,
            errors=errors
        )

        self._save_results(effective_id, combined)
        return combined

    def get_results(self, project_id: str = "default") -> Optional[CombinedAnalysisResponse]:
        from app.services.document_manager import document_manager
        docs = document_manager.list_documents()

        if not docs:
            self.purge_all_results()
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
        docs = document_manager.list_documents()
        breakdown: Dict[str, Any] = {}
        for d in docs:
            doc_res = self.get_document_results(d.id, project_id)
            breakdown[d.id] = {
                "document": d.model_dump(mode="json"),
                "analysis": doc_res.model_dump(mode="json") if doc_res else None
            }
        return breakdown

    def get_status(self, project_id: str = "default") -> Dict[str, Any]:
        results = self.get_results(project_id)
        if not results:
            return {
                "project_id": project_id,
                "has_analysis": False,
                "status": "not_started",
                "timestamp": None
            }
        return {
            "project_id": project_id,
            "has_analysis": True,
            "status": results.status,
            "timestamp": results.timestamp,
            "execution_time_ms": results.execution_time_ms,
            "has_scope": results.scope is not None,
            "has_risk": results.risk is not None,
            "has_blockers": results.blockers is not None,
            "errors": results.errors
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
        path = self._result_file_path(project_id)
        with open(path, "w", encoding="utf-8") as f:
            f.write(results.model_dump_json(indent=2))

orchestrator = AgentOrchestrator()
