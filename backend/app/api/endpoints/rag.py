from typing import List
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
def get_knowledge_base_statistics():
    """Retrieve actual metrics, chunk counts, document types, and vector indices."""
    return document_manager.get_stats()

@router.post("/search-chunks", response_model=List[RetrievedChunk])
def search_similar_chunks(request: QueryRequest):
    """Retrieve raw vector similarity chunks without LLM synthesis for inspection and debugging."""
    try:
        return vector_store.query(
            query_text=request.question,
            top_k=request.top_k,
            document_ids=request.document_ids
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
