import os
from pathlib import Path
from typing import List, Optional, Dict, Any
import chromadb
from chromadb.config import Settings as ChromaSettings
from chromadb.utils.embedding_functions import ONNXMiniLM_L6_V2
from app.config import settings
from app.models.document import DocumentChunk
from app.models.rag import RetrievedChunk

class VectorStoreService:
    """Persistent ChromaDB vector store for project intelligence documents."""

    def __init__(self):
        self.persist_directory = str(Path(settings.CHROMA_PERSIST_DIR).resolve())
        self.collection_name = "project_intelligence_kb"
        self.client = None
        self.embedding_fn = None
        self.collection = None
        self._init_client()

    def _init_client(self):
        os.makedirs(self.persist_directory, exist_ok=True)
        self.client = chromadb.PersistentClient(
            path=self.persist_directory,
            settings=ChromaSettings(anonymized_telemetry=False, is_persistent=True)
        )
        self.embedding_fn = ONNXMiniLM_L6_V2()
        self.collection = self.client.get_or_create_collection(
            name=self.collection_name,
            embedding_function=self.embedding_fn,
            metadata={"hnsw:space": "cosine"}
        )

    def get_collection(self):
        try:
            if self.collection is None or self.client is None:
                self._init_client()
            return self.collection
        except Exception:
            self._init_client()
            return self.collection

    def add_chunks(self, chunks: List[DocumentChunk]) -> int:
        if not chunks:
            return 0

        ids = [chunk.id for chunk in chunks]
        documents = [chunk.content for chunk in chunks]
        metadatas = [
            {
                "document_id": chunk.document_id,
                "project_id": str(chunk.metadata.get("project_id", "default")),
                "document_name": chunk.document_name,
                "source_type": chunk.source_type.value,
                "page_number": chunk.page_number if chunk.page_number is not None else -1,
                "chunk_index": chunk.chunk_index,
                "character_count": chunk.character_count,
                "word_count": chunk.word_count
            }
            for chunk in chunks
        ]

        # Chroma add in batches of 100
        batch_size = 100
        total_added = 0
        for i in range(0, len(ids), batch_size):
            batch_ids = ids[i:i + batch_size]
            batch_docs = documents[i:i + batch_size]
            batch_meta = metadatas[i:i + batch_size]
            try:
                col = self.get_collection()
                col.add(
                    ids=batch_ids,
                    documents=batch_docs,
                    metadatas=batch_meta
                )
            except Exception:
                # Retry once after reinitializing client in case of stale connection
                self._init_client()
                col = self.get_collection()
                col.add(
                    ids=batch_ids,
                    documents=batch_docs,
                    metadatas=batch_meta
                )
            total_added += len(batch_ids)

        return total_added

    def query(
        self,
        query_text: str,
        top_k: int = 4,
        document_ids: Optional[List[str]] = None
    ) -> List[RetrievedChunk]:
        col = self.get_collection()
        if col.count() == 0:
            return []

        if document_ids is not None and len(document_ids) == 0:
            return []

        where_clause = None
        if document_ids and len(document_ids) > 0:
            if len(document_ids) == 1:
                where_clause = {"document_id": document_ids[0]}
            else:
                where_clause = {"document_id": {"$in": document_ids}}

        actual_k = min(top_k, col.count())
        if actual_k <= 0:
            return []

        results = col.query(
            query_texts=[query_text],
            n_results=actual_k,
            where=where_clause,
            include=["documents", "metadatas", "distances"]
        )

        retrieved: List[RetrievedChunk] = []

        if results and results.get("ids") and len(results["ids"]) > 0:
            batch_ids = results["ids"][0]
            batch_docs = results["documents"][0] if results.get("documents") else []
            batch_metas = results["metadatas"][0] if results.get("metadatas") else []
            batch_dists = results["distances"][0] if results.get("distances") else []

            for idx in range(len(batch_ids)):
                dist = batch_dists[idx] if idx < len(batch_dists) else 1.0
                # Cosine distance to similarity: similarity = 1 - distance
                similarity = max(0.0, min(1.0, 1.0 - dist))
                meta = batch_metas[idx] if idx < len(batch_metas) else {}
                page_num = meta.get("page_number")
                if page_num == -1:
                    page_num = None

                retrieved.append(
                    RetrievedChunk(
                        chunk_id=batch_ids[idx],
                        document_id=meta.get("document_id", "unknown"),
                        document_name=meta.get("document_name", "Untitled"),
                        source_type=meta.get("source_type", "txt"),
                        page_number=page_num,
                        chunk_index=meta.get("chunk_index", 0),
                        content=batch_docs[idx] if idx < len(batch_docs) else "",
                        similarity_score=round(similarity, 4),
                        distance=round(dist, 4)
                    )
                )

        return retrieved

    def delete_by_document_id(self, document_id: str) -> int:
        try:
            self.get_collection().delete(where={"document_id": document_id})
            return 1
        except Exception:
            return 0

    def get_stats(self) -> Dict[str, Any]:
        try:
            count = self.get_collection().count()
        except Exception:
            count = 0
        return {
            "total_vectors": count,
            "collection_name": self.collection_name,
            "embedding_dimension": 384,
            "model_name": "Standard Semantic"
        }

    def reset_collection(self):
        try:
            if self.client:
                self.client.delete_collection(self.collection_name)
        except Exception:
            pass
        self._init_client()

# Global singleton
vector_store = VectorStoreService()
