from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class RetrievedChunk(BaseModel):
    chunk_id: str
    document_id: str
    document_name: str
    source_type: str
    page_number: Optional[int] = None
    chunk_index: int
    content: str
    similarity_score: float = Field(description="Cosine similarity score (0 to 1)")
    distance: float = Field(description="Raw vector distance from query")

class QueryRequest(BaseModel):
    question: str = Field(..., min_length=2, description="User's natural language question")
    project_id: Optional[str] = Field(default=None, description="Optional project/workspace scope")
    top_k: int = Field(default=4, ge=1, le=15, description="Number of context chunks to retrieve")
    document_ids: Optional[List[str]] = Field(default=None, description="Optional filter by specific document IDs")
    similarity_threshold: Optional[float] = Field(default=0.20, description="Minimum similarity score threshold")

class QueryResponse(BaseModel):
    question: str
    answer: str
    retrieved_chunks: List[RetrievedChunk]
    has_relevant_context: bool
    source_documents: List[str]
    model_used: str
    latency_ms: float
    confidence_assessment: str

class KnowledgeBaseStats(BaseModel):
    total_documents: int
    total_chunks: int
    completed_documents: int
    failed_documents: int
    document_types_breakdown: Dict[str, int]
    total_words_indexed: int
    storage_size_bytes: int
    vector_dimension: int
    embedding_model: str
    last_kb_updated_at: Optional[str] = None
    archived_versions_count: int = 0
