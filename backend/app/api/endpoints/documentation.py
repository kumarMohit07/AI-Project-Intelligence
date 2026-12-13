from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from app.models.milestone3 import (
    DocumentationBundle,
    UserStoryRecord,
    RiskRegisterRecord,
    ActionItemRecord,
    GenerateDocumentationRequest,
    UserStoryUpdateRequest,
    RiskRegisterUpdateRequest,
    ActionItemUpdateRequest
)
from app.agents.orchestrator import orchestrator
from app.services.documentation_service import documentation_service

router = APIRouter(prefix="/documentation", tags=["Documentation Center"])


@router.post("/generate", response_model=DocumentationBundle)
def generate_documentation(request: GenerateDocumentationRequest = GenerateDocumentationRequest()):
    """Generate all or selected documentation types (user_stories, risk_register, action_items) for a project."""
    try:
        return orchestrator.run_documentation_agent(
            project_id=request.project_id,
            document_ids=request.document_ids,
            doc_types=request.doc_types,
            overwrite_manual=request.overwrite_manual
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Documentation generation failed: {str(e)}")


@router.get("/summary")
def get_documentation_summary(project_id: str = "default"):
    return documentation_service.get_summary(project_id=project_id)


@router.get("/bundle", response_model=Optional[DocumentationBundle])
def get_documentation_bundle(project_id: str = "default"):
    return documentation_service.get_bundle(project_id=project_id)


# ---------------------------------------------------------
# User Stories Endpoints
# ---------------------------------------------------------
@router.get("/user-stories", response_model=List[UserStoryRecord])
def list_user_stories(
    project_id: str = "default",
    search: Optional[str] = None,
    priority: Optional[str] = None,
    status: Optional[str] = None
):
    stories = documentation_service.get_user_stories(project_id=project_id)
    if search:
        q = search.lower()
        stories = [
            s for s in stories
            if q in s.story_title.lower() or q in s.description.lower() or q in s.user_role.lower() or q in s.related_module.lower()
        ]
    if priority and priority.lower() != "all":
        stories = [s for s in stories if s.priority.lower() == priority.lower()]
    if status and status.lower() != "all":
        stories = [s for s in stories if s.status.lower() == status.lower()]
    return stories


@router.put("/user-stories/{story_id}", response_model=UserStoryRecord)
def update_user_story(story_id: str, patch: UserStoryUpdateRequest, project_id: str = "default"):
    updated = documentation_service.update_user_story(project_id=project_id, story_id=story_id, patch=patch)
    if not updated:
        raise HTTPException(status_code=404, detail=f"User story '{story_id}' not found in project '{project_id}'.")
    return updated


@router.delete("/user-stories/{story_id}")
def delete_user_story(story_id: str, project_id: str = "default"):
    if not documentation_service.delete_user_story(project_id=project_id, story_id=story_id):
        raise HTTPException(status_code=404, detail=f"User story '{story_id}' not found.")
    return {"status": "deleted", "id": story_id}


# ---------------------------------------------------------
# Risk Register Endpoints
# ---------------------------------------------------------
@router.get("/risk-register", response_model=List[RiskRegisterRecord])
def list_risk_register(
    project_id: str = "default",
    search: Optional[str] = None,
    category: Optional[str] = None,
    severity: Optional[str] = None,
    origin_type: Optional[str] = None
):
    risks = documentation_service.get_risk_register(project_id=project_id)
    if search:
        q = search.lower()
        risks = [
            r for r in risks
            if q in r.risk_title.lower() or q in r.risk_description.lower() or q in r.risk_owner.lower()
        ]
    if category and category.lower() != "all":
        risks = [r for r in risks if r.risk_category.lower() == category.lower()]
    if severity and severity.lower() != "all":
        risks = [r for r in risks if r.severity.lower() == severity.lower()]
    if origin_type and origin_type.lower() != "all":
        risks = [r for r in risks if r.origin_type.lower() == origin_type.lower()]
    return risks


@router.put("/risk-register/{risk_id}", response_model=RiskRegisterRecord)
def update_risk_record(risk_id: str, patch: RiskRegisterUpdateRequest, project_id: str = "default"):
    updated = documentation_service.update_risk_record(project_id=project_id, risk_id=risk_id, patch=patch)
    if not updated:
        raise HTTPException(status_code=404, detail=f"Risk record '{risk_id}' not found.")
    return updated


@router.delete("/risk-register/{risk_id}")
def delete_risk_record(risk_id: str, project_id: str = "default"):
    if not documentation_service.delete_risk_record(project_id=project_id, risk_id=risk_id):
        raise HTTPException(status_code=404, detail=f"Risk record '{risk_id}' not found.")
    return {"status": "deleted", "id": risk_id}


# ---------------------------------------------------------
# Action Items Endpoints
# ---------------------------------------------------------
@router.get("/action-items", response_model=List[ActionItemRecord])
def list_action_items(
    project_id: str = "default",
    search: Optional[str] = None,
    status: Optional[str] = None,
    priority: Optional[str] = None
):
    items = documentation_service.get_action_items(project_id=project_id)
    if search:
        q = search.lower()
        items = [
            a for a in items
            if q in a.task_title.lower() or q in a.description.lower() or q in a.assigned_to.lower()
        ]
    if status and status.lower() != "all":
        items = [a for a in items if a.status.lower() == status.lower()]
    if priority and priority.lower() != "all":
        items = [a for a in items if a.priority.lower() == priority.lower()]
    return items


@router.put("/action-items/{action_id}", response_model=ActionItemRecord)
def update_action_item(action_id: str, patch: ActionItemUpdateRequest, project_id: str = "default"):
    updated = documentation_service.update_action_item(project_id=project_id, action_id=action_id, patch=patch)
    if not updated:
        raise HTTPException(status_code=404, detail=f"Action item '{action_id}' not found.")
    return updated


@router.delete("/action-items/{action_id}")
def delete_action_item(action_id: str, project_id: str = "default"):
    if not documentation_service.delete_action_item(project_id=project_id, action_id=action_id):
        raise HTTPException(status_code=404, detail=f"Action item '{action_id}' not found.")
    return {"status": "deleted", "id": action_id}


# ---------------------------------------------------------
# Export Endpoints (CSV / PDF)
# ---------------------------------------------------------
@router.get("/export/csv")
def export_documentation_csv(
    project_id: str = "default",
    doc_type: str = Query("all", pattern="^(user_stories|risk_register|action_items|all)$")
):
    csv_data = documentation_service.export_csv(project_id=project_id, doc_type=doc_type)
    filename = f"{project_id}_{doc_type}_documentation.csv"
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )


@router.get("/export/pdf")
def export_documentation_pdf(
    project_id: str = "default",
    doc_type: str = Query("all", pattern="^(user_stories|risk_register|action_items|all)$")
):
    pdf_bytes = documentation_service.export_pdf(project_id=project_id, doc_type=doc_type)
    filename = f"{project_id}_{doc_type}_documentation.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )
