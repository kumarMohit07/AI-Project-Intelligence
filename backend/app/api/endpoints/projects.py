from typing import List, Optional
from fastapi import APIRouter, HTTPException, Body
from app.models.milestone3 import (
    ProjectWorkspace,
    ProjectWorkspaceSummary,
    CreateProjectRequest,
    ProjectHealthScore,
    HealthHistoryEntry,
    HealthRecalculateRequest,
    PortfolioHealthSummary
)
from app.services.project_service import project_service
from app.services.health_scoring_service import health_scoring_service
from app.services.document_manager import document_manager
from app.services.documentation_service import documentation_service
from app.agents.orchestrator import orchestrator

router = APIRouter(prefix="/projects", tags=["Projects & Health"])


@router.get("", response_model=List[ProjectWorkspaceSummary])
def list_projects():
    projects = project_service.list_projects()
    summaries: List[ProjectWorkspaceSummary] = []
    for p in projects:
        docs = document_manager.list_documents(project_id=p.id)
        chunks = sum(d.chunk_count for d in docs if d.status.value == "completed")
        h = health_scoring_service.get_health(p.id)
        analysis = orchestrator.get_results(p.id)
        doc_bundle = documentation_service.get_bundle(p.id)
        summaries.append(
            ProjectWorkspaceSummary(
                **p.model_dump(),
                document_count=len(docs),
                total_chunks=chunks,
                health_score=h.overall_score if h else None,
                health_status=h.classification if h else "Unavailable",
                has_analysis=analysis is not None,
                has_documentation=doc_bundle is not None
            )
        )
    return summaries


@router.post("", response_model=ProjectWorkspace)
def create_project(req: CreateProjectRequest):
    return project_service.create_project(req)


@router.get("/portfolio/health", response_model=PortfolioHealthSummary)
def get_portfolio_health():
    return health_scoring_service.get_portfolio_health()


@router.get("/{project_id}", response_model=ProjectWorkspace)
def get_project(project_id: str):
    proj = project_service.get_project(project_id)
    if not proj:
        raise HTTPException(status_code=404, detail=f"Project '{project_id}' not found.")
    return proj


@router.delete("/{project_id}")
def delete_project(project_id: str):
    try:
        deleted = project_service.delete_project(project_id)
        if not deleted:
            raise HTTPException(status_code=404, detail=f"Project '{project_id}' not found.")
        return {"status": "deleted", "project_id": project_id}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.get("/{project_id}/health", response_model=ProjectHealthScore)
def get_project_health(project_id: str):
    health = health_scoring_service.get_health(project_id=project_id)
    if not health:
        raise HTTPException(status_code=404, detail=f"Health score unavailable for '{project_id}'.")
    return health


@router.post("/{project_id}/health/recalculate", response_model=ProjectHealthScore)
def recalculate_project_health(project_id: str, request: Optional[HealthRecalculateRequest] = Body(default=None)):
    weights = request.weights if request else None
    return health_scoring_service.recalculate_health(project_id=project_id, weights=weights, save_history=True)


@router.get("/{project_id}/health/history", response_model=List[HealthHistoryEntry])
def get_project_health_history(project_id: str):
    return health_scoring_service.get_history(project_id=project_id)
