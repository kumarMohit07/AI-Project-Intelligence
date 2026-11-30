import logging
from abc import ABC, abstractmethod
from typing import List, Optional, Dict, Any, Type, TypeVar
from pydantic import BaseModel
from app.services.vector_store import vector_store
from app.services.llm_service import llm_service
from app.models.rag import RetrievedChunk

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)

class BaseAgent(ABC):
    """Abstract base class for all Project Intelligence AI Agents."""

    def __init__(self, agent_id: str, name: str, role: str):
        self.agent_id = agent_id
        self.name = name
        self.role = role
        self.vector_store = vector_store
        self.llm_service = llm_service

    def retrieve_context(
        self,
        query_patterns: List[str],
        top_k_per_query: int = 15,
        document_ids: Optional[List[str]] = None,
        similarity_threshold: float = 0.15
    ) -> List[RetrievedChunk]:
        """Executes multi-query semantic retrieval, deduplicating content while preserving highest similarity."""
        seen_texts: Dict[str, RetrievedChunk] = {}

        for pattern in query_patterns:
            try:
                chunks = self.vector_store.query(
                    query_text=pattern,
                    top_k=top_k_per_query,
                    document_ids=document_ids
                )
                for chunk in chunks:
                    if chunk.similarity_score >= similarity_threshold:
                        # Deduplicate by normalized content snippet
                        snippet_key = " ".join(chunk.content.split())[:120].lower()
                        if snippet_key not in seen_texts or chunk.similarity_score > seen_texts[snippet_key].similarity_score:
                            seen_texts[snippet_key] = chunk
            except Exception as e:
                logger.warning(f"Retrieval error for query '{pattern}': {str(e)}")

        # Sort descending by similarity score
        sorted_chunks = sorted(seen_texts.values(), key=lambda c: c.similarity_score, reverse=True)
        return sorted_chunks

    def build_context_string(self, chunks: List[RetrievedChunk]) -> str:
        """Constructs an unambiguous context payload for the agent with strict source markers."""
        if not chunks:
            return "No relevant project document context found in the knowledge base."

        blocks = []
        for i, chunk in enumerate(chunks, 1):
            page_info = f", Page {chunk.page_number}" if chunk.page_number else ""
            source_header = f"[Source {i}: {chunk.document_name}{page_info} | Chunk ID: {chunk.chunk_id} | Similarity: {chunk.similarity_score:.2f}]"
            blocks.append(f"{source_header}\n{chunk.content}")

        return "\n\n---\n\n".join(blocks)

    def extract_sources_list(self, chunks: List[RetrievedChunk]) -> List[str]:
        """Extracts unique source document citations from retrieved chunks."""
        sources = set()
        for chunk in chunks:
            page_info = f" (Page {chunk.page_number})" if chunk.page_number else ""
            sources.add(f"{chunk.document_name}{page_info}")
        return sorted(list(sources))

    @abstractmethod
    def analyze(self, document_ids: Optional[List[str]] = None) -> Any:
        """Executes the agent's core analysis workflow."""
        pass
