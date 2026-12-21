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

    def _kb_state_path(self, project_id: str) -> str:
        safe_pid = self._safe_project_prefix(project_id)
        return os.path.join(self.metadata_dir, f"{safe_pid}_kb_state.json")

    def _record_kb_update(self, project_id: str) -> str:
        os.makedirs(self.metadata_dir, exist_ok=True)
        now = datetime.utcnow().isoformat()
        with open(self._kb_state_path(project_id), "w", encoding="utf-8") as f:
            json.dump({"project_id": project_id, "last_kb_updated_at": now}, f, indent=2)
        return now

    def get_kb_last_updated_at(self, project_id: str = "default") -> Optional[str]:
        path = self._kb_state_path(project_id)
        if os.path.exists(path):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    return json.load(f).get("last_kb_updated_at")
            except Exception:
                pass
        docs = [d for d in self.list_documents(project_id=project_id) if d.status == ProcessingStatus.COMPLETED]
        if not docs:
            return None
        latest_dt = max((d.updated_at or d.upload_timestamp) for d in docs)
        return latest_dt.isoformat()

    def save_and_process(self, file_content: bytes, original_filename: str, project_id: str = "default") -> DocumentMetadata:
        project_id = project_id or "default"
        file_ext = Path(original_filename).suffix.lower()

        # 1. Validation: Allowed extension
        if file_ext not in settings.ALLOWED_EXTENSIONS:
            raise ValueError(
                f"Unsupported file format '{file_ext}'. Allowed formats: {', '.join(settings.ALLOWED_EXTENSIONS)}"
            )

        # 2. Validation: File size & non-empty check
        file_size_bytes = len(file_content)
        max_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
        if file_size_bytes > max_bytes:
            raise ValueError(
                f"File size ({file_size_bytes / (1024*1024):.2f} MB) exceeds maximum allowed limit of {settings.MAX_FILE_SIZE_MB} MB."
            )
        if file_size_bytes == 0:
            raise ValueError("Uploaded file is empty (0 bytes).")

        # 3. SHA-256 content hash duplicate & modified-version detection within workspace
        file_hash = hashlib.sha256(file_content).hexdigest()
        all_project_docs = self.list_documents(project_id=project_id, include_archived=True)
        norm_name = original_filename.strip().lower()

        for existing in all_project_docs:
            if (
                existing.is_latest
                and getattr(existing, "file_hash", None) == file_hash
                and existing.status == ProcessingStatus.COMPLETED
            ):
                # Identical document already indexed -> preserve existing doc, chunks & embeddings without re-embedding
                return existing.model_copy(
                    update={
                        "upload_outcome": "duplicate_skipped",
                        "processing_stage": "Duplicate Skipped",
                    }
                )

        # Check if an active document with the same filename exists (modified version)
        same_name_docs = [d for d in all_project_docs if d.filename.strip().lower() == norm_name]
        previous_latest = next(
            (d for d in same_name_docs if d.is_latest and d.status == ProcessingStatus.COMPLETED),
            None
        )
        next_version = (max((getattr(d, "version", 1) for d in same_name_docs), default=0) + 1) if same_name_docs else 1

        # 4. Persist raw file to disk
        doc_id = str(uuid.uuid4())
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

        metadata = DocumentMetadata(
            id=doc_id,
            project_id=project_id,
            filename=original_filename,
            stored_path=stored_path,
            file_type=file_type,
            file_size_bytes=file_size_bytes,
            file_size_readable=size_readable,
            upload_timestamp=datetime.utcnow(),
            updated_at=datetime.utcnow(),
            status=ProcessingStatus.PENDING,
            processing_stage="Uploaded",
            file_hash=file_hash,
            version=next_version,
            is_latest=(previous_latest is None),
            supersedes_doc_id=previous_latest.id if previous_latest else None,
            upload_outcome="updated_version" if previous_latest else "new",
        )
        self._save_metadata(metadata)
        return self._run_ingestion_pipeline(metadata, previous_latest=previous_latest, is_retry=False)

    def _run_ingestion_pipeline(
        self,
        metadata: DocumentMetadata,
        previous_latest: Optional[DocumentMetadata] = None,
        is_retry: bool = False
    ) -> DocumentMetadata:
        doc_id = metadata.id
        project_id = metadata.project_id or "default"

        # Text extraction
        try:
            metadata.status = ProcessingStatus.EXTRACTING
            metadata.processing_stage = "Extracting text"
            metadata.error_message = None
            self._save_metadata(metadata)

            extracted: ExtractedDocument = DocumentExtractor.extract(metadata.stored_path)
            metadata.page_count = extracted.total_pages
            metadata.word_count = extracted.word_count
            metadata.extracted_summary_preview = extracted.preview
        except Exception as e:
            metadata.status = ProcessingStatus.FAILED
            metadata.processing_stage = "Failed"
            metadata.upload_outcome = "failed"
            metadata.error_message = f"Text extraction failed: {str(e)}"
            metadata.updated_at = datetime.utcnow()
            self._save_metadata(metadata)
            return metadata

        # Text chunking
        try:
            metadata.status = ProcessingStatus.CHUNKING
            metadata.processing_stage = "Chunking"
            self._save_metadata(metadata)

            chunks: List[DocumentChunk] = self.chunker.chunk_document(
                extracted=extracted,
                document_id=doc_id,
                document_name=metadata.filename
            )
            for chunk in chunks:
                chunk.metadata["project_id"] = project_id
                chunk.metadata["version"] = metadata.version
            if not chunks:
                metadata.status = ProcessingStatus.FAILED
                metadata.processing_stage = "Failed"
                metadata.upload_outcome = "failed"
                metadata.error_message = "Document generated 0 text chunks."
                metadata.updated_at = datetime.utcnow()
                self._save_metadata(metadata)
                return metadata

            metadata.chunk_count = len(chunks)
            metadata.status = ProcessingStatus.INDEXING
            metadata.processing_stage = "Generating embeddings"
            self._save_metadata(metadata)
            self._save_chunks(doc_id, chunks)
        except Exception as e:
            metadata.status = ProcessingStatus.FAILED
            metadata.processing_stage = "Failed"
            metadata.upload_outcome = "failed"
            metadata.error_message = f"Text chunking failed: {str(e)}"
            metadata.updated_at = datetime.utcnow()
            self._save_metadata(metadata)
            return metadata

        # Incremental vector indexing into ChromaDB (with transactional rollback on failure)
        try:
            self.vector_store.add_chunks(chunks)
        except Exception as e:
            # Safe rollback of any partial vectors created for this doc_id
            try:
                self.vector_store.delete_by_document_id(doc_id)
            except Exception:
                pass
            metadata.status = ProcessingStatus.FAILED
            metadata.processing_stage = "Failed"
            metadata.upload_outcome = "failed"
            metadata.error_message = f"Vector store indexing failed: {str(e)}"
            metadata.updated_at = datetime.utcnow()
            self._save_metadata(metadata)
            return metadata

        # Only AFTER new embeddings succeed: archive old version and purge ONLY its stale vectors
        if previous_latest and previous_latest.id != doc_id:
            try:
                self.vector_store.delete_by_document_id(previous_latest.id)
                previous_latest.is_latest = False
                previous_latest.superseded_by_doc_id = doc_id
                previous_latest.updated_at = datetime.utcnow()
                self._save_metadata(previous_latest)
            except Exception:
                pass

        metadata.status = ProcessingStatus.COMPLETED
        metadata.processing_stage = "Indexed"
        metadata.is_latest = True
        metadata.error_message = None
        metadata.updated_at = datetime.utcnow()
        if is_retry:
            metadata.upload_outcome = "retried"
        else:
            metadata.upload_outcome = "updated_version" if previous_latest else "new"
        self._save_metadata(metadata)
        self._record_kb_update(project_id)
        return metadata

    def retry_document(self, doc_id: str) -> Optional[DocumentMetadata]:
        """Safely retry processing a failed document without duplicating chunks or losing existing KB."""
        detail = self.get_document(doc_id)
        if not detail:
            return None
        meta = detail.metadata
        if meta.status == ProcessingStatus.COMPLETED and meta.is_latest:
            return meta
        if not os.path.exists(meta.stored_path):
            raise ValueError("Original uploaded file is no longer available on disk for retry.")

        # Clean any partial vectors from previous failed attempt before retrying
        try:
            self.vector_store.delete_by_document_id(doc_id)
        except Exception:
            pass

        previous_latest: Optional[DocumentMetadata] = None
        if meta.supersedes_doc_id:
            prev_detail = self.get_document(meta.supersedes_doc_id)
            if prev_detail and prev_detail.metadata.is_latest and prev_detail.metadata.status == ProcessingStatus.COMPLETED:
                previous_latest = prev_detail.metadata

        return self._run_ingestion_pipeline(meta, previous_latest=previous_latest, is_retry=True)

    def list_documents(self, project_id: Optional[str] = None, include_archived: bool = False) -> List[DocumentMetadata]:
        docs: List[DocumentMetadata] = []
        if not os.path.exists(self.metadata_dir):
            return docs

        for fname in os.listdir(self.metadata_dir):
            if fname.endswith(".json") and not fname.endswith("_chunks.json") and not fname.endswith("_kb_state.json"):
                path = os.path.join(self.metadata_dir, fname)
                try:
                    with open(path, "r", encoding="utf-8") as f:
                        data = json.load(f)
                        doc = DocumentMetadata(**data)
                        if project_id is not None and (getattr(doc, "project_id", "default") or "default") != project_id:
                            continue
                        # Show active latest docs + failed retryable attempts; hide superseded archived versions unless requested
                        if include_archived or doc.is_latest or doc.status == ProcessingStatus.FAILED:
                            docs.append(doc)
                except Exception:
                    continue

        # Sort descending by upload timestamp
        docs.sort(key=lambda d: d.upload_timestamp, reverse=True)
        return docs

    def get_project_document_ids(self, project_id: str = "default") -> List[str]:
        return [
            d.id
            for d in self.list_documents(project_id=project_id, include_archived=False)
            if d.status == ProcessingStatus.COMPLETED and d.is_latest
        ]

    def get_all_project_chunks(self, project_id: str = "default", document_ids: Optional[List[str]] = None) -> List[DocumentChunk]:
        docs = [
            d for d in self.list_documents(project_id=project_id, include_archived=False)
            if d.status == ProcessingStatus.COMPLETED and d.is_latest
        ]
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

            # 4. Invalidate agent results & cached health for this doc/project
            doc_project_id = getattr(meta, "project_id", "default") or "default"
            self._purge_agent_results_for_document(doc_id, project_id=doc_project_id)
            self._invalidate_project_health(doc_project_id)

            # 4b. If deleting an active document, also remove any archived older versions tied to its filename chain
            if getattr(meta, "supersedes_doc_id", None):
                try:
                    self.delete_document(meta.supersedes_doc_id)
                except Exception:
                    pass

            # 5. If workspace has 0 active documents remaining, purge all derived workspace caches & kb state
            if len(self.list_documents(project_id=doc_project_id)) == 0:
                self._purge_project_derived_caches(doc_project_id)

            # 6. If no documents remain in the system, purge all remaining caches & reset vector index
            remaining_docs = self.list_documents(include_archived=True)
            if len(remaining_docs) == 0:
                self.purge_all_agent_results()
                self.purge_all_derived_caches()
                self.vector_store.reset_collection()

            return True
        except Exception:
            return False

    def _safe_project_prefix(self, project_id: str) -> str:
        return "".join(c for c in (project_id or "default") if c.isalnum() or c in "-_")

    def _invalidate_project_health(self, project_id: str = "default"):
        safe_pid = self._safe_project_prefix(project_id)
        health_path = os.path.join(settings.HEALTH_DIR, f"{safe_pid}_health.json")
        if os.path.exists(health_path):
            try:
                os.remove(health_path)
            except Exception:
                pass

    def _purge_project_derived_caches(self, project_id: str = "default"):
        """Purge documentation, health, health history, agent telemetry, and kb_state for an empty workspace."""
        safe_pid = self._safe_project_prefix(project_id)
        targets = [
            os.path.join(settings.DOCUMENTATION_DIR, f"{safe_pid}_documentation.json"),
            os.path.join(settings.HEALTH_DIR, f"{safe_pid}_health.json"),
            os.path.join(settings.HEALTH_DIR, f"{safe_pid}_health_history.json"),
            os.path.join(settings.AGENT_LOGS_DIR, f"{safe_pid}_logs.json"),
            self._kb_state_path(project_id),
        ]
        for target in targets:
            if os.path.exists(target):
                try:
                    os.remove(target)
                except Exception:
                    pass

    def purge_all_derived_caches(self):
        """Purge all derived documentation, health, and agent telemetry caches when KB is completely empty."""
        for directory in [settings.DOCUMENTATION_DIR, settings.HEALTH_DIR, settings.AGENT_LOGS_DIR]:
            if os.path.exists(directory):
                for fname in os.listdir(directory):
                    if fname.endswith(".json"):
                        try:
                            os.remove(os.path.join(directory, fname))
                        except Exception:
                            pass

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
        all_docs = self.list_documents(project_id=project_id, include_archived=True)
        docs = [d for d in all_docs if d.is_latest or d.status == ProcessingStatus.FAILED]
        archived_count = sum(1 for d in all_docs if not d.is_latest and d.status == ProcessingStatus.COMPLETED)
        total_docs = len(docs)
        completed_docs = sum(1 for d in docs if d.status == ProcessingStatus.COMPLETED and d.is_latest)
        failed_docs = sum(1 for d in docs if d.status == ProcessingStatus.FAILED)
        total_chunks = sum(d.chunk_count for d in docs if d.status == ProcessingStatus.COMPLETED and d.is_latest)
        total_words = sum(d.word_count for d in docs if d.status == ProcessingStatus.COMPLETED and d.is_latest)
        total_size = sum(d.file_size_bytes for d in docs)

        breakdown: Dict[str, int] = {"pdf": 0, "docx": 0, "csv": 0, "txt": 0, "xlsx": 0}
        for d in docs:
            if d.status == ProcessingStatus.COMPLETED and d.is_latest:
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
            embedding_model=vs_stats.get("model_name", "Standard Semantic"),
            last_kb_updated_at=self.get_kb_last_updated_at(project_id or "default") if project_id else None,
            archived_versions_count=archived_count,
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
