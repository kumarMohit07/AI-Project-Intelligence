from typing import List
from fastapi import APIRouter, HTTPException
from app.models.milestone3 import (
    AssistantChatRequest,
    AssistantChatResponse,
    AssistantMessageRecord
)
from app.services.conversational_service import conversational_service

router = APIRouter(prefix="/assistant", tags=["Conversational Assistant"])


@router.post("/chat", response_model=AssistantChatResponse)
def chat_with_assistant(request: AssistantChatRequest):
    """Send a question to the RAG-powered Project Intelligence Assistant grounded in project documents."""
    try:
        return conversational_service.chat(request)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Assistant chat failed: {str(e)}")


@router.get("/history", response_model=List[AssistantMessageRecord])
def get_chat_history(project_id: str = "default"):
    """Retrieve persisted conversational history for the specified project workspace."""
    return conversational_service.get_history(project_id=project_id)


@router.delete("/history")
def clear_chat_history(project_id: str = "default"):
    """Clear conversational history for the specified project workspace."""
    conversational_service.clear_history(project_id=project_id)
    return {"status": "cleared", "project_id": project_id}
