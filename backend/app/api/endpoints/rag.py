from typing import List, Optional
from fastapi import APIRouter, HTTPException, status
from app.models.rag import QueryRequest, QueryResponse, KnowledgeBaseStats, RetrievedChunk
from app.services.rag_service import rag_service
from app.services.document_manager import document_manager
from app.services.vector_store import vector_store

router = APIRouter(prefix="/rag", tags=["RAG Pipeline"])

@router.post("/query", response_model=QueryResponse, status_code=status.HTTP_200_OK)
def query_project_knowledge_base(request: QueryRequest):
    """Execute a grounded RAG query over the project knowledge base with source citations."""
    try:
        response = rag_service.query(request)
        return response
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"RAG query execution failed: {str(e)}"
        )

@router.get("/stats", response_model=KnowledgeBaseStats)
def get_knowledge_base_statistics(project_id: Optional[str] = None):
    """Retrieve actual metrics, chunk counts, document types, and vector indices."""
    return document_manager.get_stats(project_id=project_id)

@router.post("/search-chunks", response_model=List[RetrievedChunk])
def search_similar_chunks(request: QueryRequest):
    """Retrieve raw vector similarity chunks without LLM synthesis for inspection and debugging."""
    try:
        doc_ids = request.document_ids
        if request.project_id:
            proj_ids = document_manager.get_project_document_ids(request.project_id)
            doc_ids = [d for d in doc_ids if d in set(proj_ids)] if doc_ids else proj_ids
        return vector_store.query(
            query_text=request.question,
            top_k=request.top_k,
            document_ids=doc_ids
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
