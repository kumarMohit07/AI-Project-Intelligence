import os
import json
import uuid
import hashlib
from typing import List, Optional, Dict, Any
from pathlib import Path
from datetime import datetime

from app.config import settings
from app.models.document import (
    DocumentMetadata,
    DocumentChunk,
    DocumentType,
    ProcessingStatus,
    DocumentDetailResponse
)
from app.models.rag import KnowledgeBaseStats
from app.services.extractor import DocumentExtractor, ExtractedDocument
from app.services.chunker import DocumentChunker
from app.services.vector_store import vector_store

class DocumentManager:
    """Coordinates upload ingestion, extraction, chunking, indexing, and lifecycle management."""

    def __init__(self):
        self.upload_dir = settings.UPLOAD_DIR
        self.metadata_dir = settings.METADATA_DIR
        self.chunker = DocumentChunker()
        self.vector_store = vector_store

    def _meta_path(self, doc_id: str) -> str:
        return os.path.join(self.metadata_dir, f"{doc_id}.json")

    def _chunks_path(self, doc_id: str) -> str:
        return os.path.join(self.metadata_dir, f"{doc_id}_chunks.json")

    def save_and_process(self, file_content: bytes, original_filename: str, project_id: str = "default") -> DocumentMetadata:
        doc_id = str(uuid.uuid4())
        file_ext = Path(original_filename).suffix.lower()

        # 1. Validation: Allowed extension
        if file_ext not in settings.ALLOWED_EXTENSIONS:
            raise ValueError(
                f"Unsupported file format '{file_ext}'. Allowed formats: {', '.join(settings.ALLOWED_EXTENSIONS)}"
            )

        # 2. Validation: File size
        file_size_bytes = len(file_content)
        max_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
        if file_size_bytes > max_bytes:
            raise ValueError(
                f"File size ({file_size_bytes / (1024*1024):.2f} MB) exceeds maximum allowed limit of {settings.MAX_FILE_SIZE_MB} MB."
            )
        if file_size_bytes == 0:
            raise ValueError("Uploaded file is empty (0 bytes).")

        # 3. Hash calculation (deduplicate within the same project only)
        file_hash = hashlib.sha256(file_content).hexdigest()

        for existing in self.list_documents(project_id=project_id):
            if getattr(existing, "file_hash", None) == file_hash and existing.status == ProcessingStatus.COMPLETED:
                try:
                    self.delete_document(existing.id)
                except Exception:
                    pass

        # 4. Save file to disk
        os.makedirs(self.upload_dir, exist_ok=True)
        os.makedirs(self.metadata_dir, exist_ok=True)

        safe_filename = "".join(c for c in original_filename if c.isalnum() or c in "._- ")
        if not safe_filename or safe_filename.strip(".") == "":
            safe_filename = f"document_{doc_id[:8]}{file_ext}"
        stored_filename = f"{doc_id[:8]}_{safe_filename}"
        stored_path = os.path.join(self.upload_dir, stored_filename)

        with open(stored_path, "wb") as f:
            f.write(file_content)

        file_type = DocumentExtractor.detect_type(original_filename)
        size_readable = self._format_size(file_size_bytes)

        # Initialize metadata
        metadata = DocumentMetadata(
            id=doc_id,
            project_id=project_id or "default",
            filename=original_filename,
            stored_path=stored_path,
            file_type=file_type,
            file_size_bytes=file_size_bytes,
            file_size_readable=size_readable,
            upload_timestamp=datetime.utcnow(),
            status=ProcessingStatus.EXTRACTING,
            file_hash=file_hash
        )
        self._save_metadata(metadata)

        # 5. Text extraction
        try:
            extracted: ExtractedDocument = DocumentExtractor.extract(stored_path)
            metadata.page_count = extracted.total_pages
            metadata.word_count = extracted.word_count
            metadata.extracted_summary_preview = extracted.preview
            metadata.status = ProcessingStatus.CHUNKING
            self._save_metadata(metadata)
        except Exception as e:
            metadata.status = ProcessingStatus.FAILED
            metadata.error_message = f"Text extraction failed: {str(e)}"
            self._save_metadata(metadata)
            return metadata

        # 6. Text chunking
        try:
            chunks: List[DocumentChunk] = self.chunker.chunk_document(
                extracted=extracted,
                document_id=doc_id,
                document_name=original_filename
            )
            for chunk in chunks:
                chunk.metadata["project_id"] = project_id or "default"
            if not chunks:
                metadata.status = ProcessingStatus.FAILED
                metadata.error_message = "Document generated 0 text chunks."
                self._save_metadata(metadata)
                return metadata

            metadata.chunk_count = len(chunks)
            metadata.status = ProcessingStatus.INDEXING
            self._save_metadata(metadata)
            self._save_chunks(doc_id, chunks)
        except Exception as e:
            metadata.status = ProcessingStatus.FAILED
            metadata.error_message = f"Text chunking failed: {str(e)}"
            self._save_metadata(metadata)
            return metadata

        # 7. Vector indexing into ChromaDB
        try:
            self.vector_store.add_chunks(chunks)
            metadata.status = ProcessingStatus.COMPLETED
            metadata.error_message = None
            self._save_metadata(metadata)
        except Exception as e:
            metadata.status = ProcessingStatus.FAILED
            metadata.error_message = f"Vector store indexing failed: {str(e)}"
            self._save_metadata(metadata)
            return metadata

        return metadata

    def list_documents(self, project_id: Optional[str] = None) -> List[DocumentMetadata]:
        docs: List[DocumentMetadata] = []
        if not os.path.exists(self.metadata_dir):
            return docs

        for fname in os.listdir(self.metadata_dir):
            if fname.endswith(".json") and not fname.endswith("_chunks.json"):
                path = os.path.join(self.metadata_dir, fname)
                try:
                    with open(path, "r", encoding="utf-8") as f:
                        data = json.load(f)
                        doc = DocumentMetadata(**data)
                        if project_id is None or (getattr(doc, "project_id", "default") or "default") == project_id:
                            docs.append(doc)
                except Exception:
                    continue

        # Sort descending by upload timestamp
        docs.sort(key=lambda d: d.upload_timestamp, reverse=True)
        return docs

    def get_project_document_ids(self, project_id: str = "default") -> List[str]:
        return [d.id for d in self.list_documents(project_id=project_id) if d.status == ProcessingStatus.COMPLETED]

    def get_all_project_chunks(self, project_id: str = "default", document_ids: Optional[List[str]] = None) -> List[DocumentChunk]:
        docs = self.list_documents(project_id=project_id)
        if document_ids is not None:
            id_set = set(document_ids)
            docs = [d for d in docs if d.id in id_set]
        all_chunks: List[DocumentChunk] = []
        for d in docs:
            detail = self.get_document(d.id)
            if detail and detail.chunks:
                all_chunks.extend(detail.chunks)
        return all_chunks

    def get_document(self, doc_id: str) -> Optional[DocumentDetailResponse]:
        meta_p = self._meta_path(doc_id)
        if not os.path.exists(meta_p):
            return None

        with open(meta_p, "r", encoding="utf-8") as f:
            meta = DocumentMetadata(**json.load(f))

        chunks: List[DocumentChunk] = []
        chunks_p = self._chunks_path(doc_id)
        if os.path.exists(chunks_p):
            with open(chunks_p, "r", encoding="utf-8") as f:
                raw_chunks = json.load(f)
                chunks = [DocumentChunk(**c) for c in raw_chunks]

        return DocumentDetailResponse(metadata=meta, chunks=chunks)

    def delete_document(self, doc_id: str) -> bool:
        meta_p = self._meta_path(doc_id)
        if not os.path.exists(meta_p):
            return False

        try:
            with open(meta_p, "r", encoding="utf-8") as f:
                meta = DocumentMetadata(**json.load(f))
            
            # 1. Delete vectors
            self.vector_store.delete_by_document_id(doc_id)

            # 2. Delete original file
            if os.path.exists(meta.stored_path):
                try:
                    os.remove(meta.stored_path)
                except Exception:
                    pass

            # 3. Delete metadata & chunks json
            if os.path.exists(meta_p):
                os.remove(meta_p)
            chunks_p = self._chunks_path(doc_id)
            if os.path.exists(chunks_p):
                os.remove(chunks_p)

            # 4. Invalidate and purge agent results associated with this doc and project
            doc_project_id = getattr(meta, "project_id", "default") or "default"
            self._purge_agent_results_for_document(doc_id, project_id=doc_project_id)

            # 5. If no documents remain in the system, purge all remaining agent results & reset vector index
            remaining_docs = self.list_documents()
            if len(remaining_docs) == 0:
                self.purge_all_agent_results()
                self.vector_store.reset_collection()

            return True
        except Exception:
            return False

    def _purge_agent_results_for_document(self, doc_id: str, project_id: str = "default"):
        """Purge specific document analysis cache and invalidate the overall aggregated analysis."""
        if not os.path.exists(settings.AGENT_RESULTS_DIR):
            return
        try:
            for fname in os.listdir(settings.AGENT_RESULTS_DIR):
                if fname.endswith(".json"):
                    if f"_doc_{doc_id}" in fname:
                        try:
                            os.remove(os.path.join(settings.AGENT_RESULTS_DIR, fname))
                        except Exception:
                            pass
            safe_pid = "".join(c for c in (project_id or "default") if c.isalnum() or c in "-_")
            agg_path = os.path.join(settings.AGENT_RESULTS_DIR, f"{safe_pid}_analysis.json")
            if os.path.exists(agg_path):
                try:
                    os.remove(agg_path)
                except Exception:
                    pass
        except Exception:
            pass

    def purge_all_agent_results(self):
        """Purge all cached analysis files when knowledge base is cleared."""
        if not os.path.exists(settings.AGENT_RESULTS_DIR):
            return
        try:
            for fname in os.listdir(settings.AGENT_RESULTS_DIR):
                if fname.endswith(".json"):
                    try:
                        os.remove(os.path.join(settings.AGENT_RESULTS_DIR, fname))
                    except Exception:
                        pass
        except Exception:
            pass

    def get_stats(self, project_id: Optional[str] = None) -> KnowledgeBaseStats:
        docs = self.list_documents(project_id=project_id)
        total_docs = len(docs)
        completed_docs = sum(1 for d in docs if d.status == ProcessingStatus.COMPLETED)
        failed_docs = sum(1 for d in docs if d.status == ProcessingStatus.FAILED)
        total_chunks = sum(d.chunk_count for d in docs if d.status == ProcessingStatus.COMPLETED)
        total_words = sum(d.word_count for d in docs if d.status == ProcessingStatus.COMPLETED)
        total_size = sum(d.file_size_bytes for d in docs)

        breakdown: Dict[str, int] = {"pdf": 0, "docx": 0, "csv": 0, "txt": 0, "xlsx": 0}
        for d in docs:
            t = d.file_type.value
            breakdown[t] = breakdown.get(t, 0) + 1

        vs_stats = self.vector_store.get_stats()

        return KnowledgeBaseStats(
            total_documents=total_docs,
            total_chunks=total_chunks,
            completed_documents=completed_docs,
            failed_documents=failed_docs,
            document_types_breakdown=breakdown,
            total_words_indexed=total_words,
            storage_size_bytes=total_size,
            vector_dimension=vs_stats.get("embedding_dimension", 384),
            embedding_model=vs_stats.get("model_name", "Standard Semantic")
        )

    def _save_metadata(self, metadata: DocumentMetadata):
        p = self._meta_path(metadata.id)
        with open(p, "w", encoding="utf-8") as f:
            f.write(metadata.model_dump_json(indent=2))

    def _save_chunks(self, doc_id: str, chunks: List[DocumentChunk]):
        p = self._chunks_path(doc_id)
        with open(p, "w", encoding="utf-8") as f:
            json.dump([c.model_dump(mode="json") for c in chunks], f, indent=2)

    @staticmethod
    def _format_size(size_bytes: int) -> str:
        if size_bytes < 1024:
            return f"{size_bytes} B"
        elif size_bytes < 1024 * 1024:
            return f"{size_bytes / 1024:.1f} KB"
        else:
            return f"{size_bytes / (1024 * 1024):.2f} MB"

document_manager = DocumentManager()
