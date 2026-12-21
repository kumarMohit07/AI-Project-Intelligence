import os
from typing import List, Optional
from fastapi import APIRouter, UploadFile, File, Form, HTTPException, status
from fastapi.responses import FileResponse
from app.models.document import DocumentMetadata, DocumentUploadResponse, DocumentDetailResponse
from app.services.document_manager import document_manager

router = APIRouter(prefix="/documents", tags=["Documents"])

@router.post("/upload", response_model=DocumentUploadResponse, status_code=status.HTTP_200_OK)
async def upload_documents(
    files: Optional[List[UploadFile]] = File(None),
    file: Optional[UploadFile] = File(None),
    project_id: str = Form("default"),
    auto_refresh: bool = Form(True)
):
    """Upload multiple project documents incrementally into an existing workspace without erasing prior KB."""
    from app.agents.orchestrator import orchestrator

    all_files: List[UploadFile] = []
    if files:
        all_files.extend(files)
    if file:
        all_files.append(file)

    if not all_files:
        raise HTTPException(status_code=400, detail="No files provided in upload request. Ensure form field name is 'files' or 'file'.")

    pid = project_id or "default"
    successful: List[DocumentMetadata] = []
    skipped_duplicates: List[DocumentMetadata] = []
    updated_versions: List[DocumentMetadata] = []
    failed: List[dict] = []

    for f in all_files:
        try:
            content = await f.read()
            metadata = document_manager.save_and_process(
                file_content=content,
                original_filename=f.filename or "uploaded_file",
                project_id=pid
            )
            if metadata.status.value == "failed":
                failed.append({
                    "filename": f.filename or "unknown",
                    "error": metadata.error_message or "Processing failed"
                })
            elif metadata.upload_outcome == "duplicate_skipped":
                skipped_duplicates.append(metadata)
            elif metadata.upload_outcome == "updated_version":
                updated_versions.append(metadata)
                successful.append(metadata)
            else:
                successful.append(metadata)
        except Exception as e:
            failed.append({
                "filename": f.filename or "unknown",
                "error": str(e)
            })

    kb_updated = len(successful) > 0
    kb_last_updated_at = document_manager.get_kb_last_updated_at(pid)
    analysis_refresh_status = "not_needed"
    refresh_warnings: List[str] = []

    if kb_updated:
        if auto_refresh:
            try:
                combined = orchestrator.run_all(
                    project_id=pid,
                    force_refresh=True,
                    preserve_previous_on_failure=True
                )
                if combined.errors:
                    analysis_refresh_status = "partial"
                    refresh_warnings = [f"{k}: {v}" for k, v in combined.errors.items()]
                else:
                    analysis_refresh_status = "refreshed"
            except Exception as e:
                analysis_refresh_status = "failed_preserved"
                refresh_warnings = [str(e)]
        else:
            analysis_refresh_status = "stale"

    total = len(all_files)
    parts = [f"Processed {total} file(s): {len(successful)} indexed"]
    if updated_versions:
        parts.append(f"{len(updated_versions)} updated version(s)")
    if skipped_duplicates:
        parts.append(f"{len(skipped_duplicates)} duplicate(s) skipped")
    if failed:
        parts.append(f"{len(failed)} failed")
    message = ", ".join(parts) + "."

    return DocumentUploadResponse(
        successful=successful,
        failed=failed,
        total_processed=total,
        message=message,
        skipped_duplicates=skipped_duplicates,
        updated_versions=updated_versions,
        kb_updated=kb_updated,
        kb_last_updated_at=kb_last_updated_at,
        analysis_refresh_status=analysis_refresh_status,
        refresh_warnings=refresh_warnings,
    )

@router.post("/{doc_id}/retry", response_model=DocumentMetadata, status_code=status.HTTP_200_OK)
def retry_document_processing(doc_id: str, auto_refresh: bool = Form(True)):
    """Retry processing a failed document upload without creating duplicate records."""
    from app.agents.orchestrator import orchestrator
    try:
        metadata = document_manager.retry_document(doc_id)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    if not metadata:
        raise HTTPException(status_code=404, detail=f"Document with ID '{doc_id}' not found.")

    if metadata.status.value == "completed" and auto_refresh:
        try:
            orchestrator.run_all(
                project_id=metadata.project_id or "default",
                force_refresh=True,
                preserve_previous_on_failure=True
            )
        except Exception:
            pass
    return metadata

@router.get("", response_model=List[DocumentMetadata])
def list_documents(project_id: Optional[str] = None, include_archived: bool = False):
    """Retrieve all ingested documents with current processing statuses and metadata, optionally filtered by project."""
    return document_manager.list_documents(project_id=project_id, include_archived=include_archived)

@router.get("/{doc_id}", response_model=DocumentDetailResponse)
def get_document_details(doc_id: str):
    """Retrieve a specific document's metadata along with its extracted text chunks."""
    detail = document_manager.get_document(doc_id)
    if not detail:
        raise HTTPException(status_code=404, detail=f"Document with ID '{doc_id}' not found.")
    return detail

@router.delete("/{doc_id}", status_code=status.HTTP_200_OK)
def delete_document(doc_id: str):
    """Remove a document, purge its vectors from ChromaDB, and delete stored files."""
    success = document_manager.delete_document(doc_id)
    if not success:
        raise HTTPException(status_code=404, detail=f"Document with ID '{doc_id}' not found or could not be deleted.")
    return {"status": "success", "message": f"Document '{doc_id}' and all associated vector embeddings have been deleted."}

@router.get("/{doc_id}/download")
def download_document_file(doc_id: str):
    """Download the original uploaded document file."""
    detail = document_manager.get_document(doc_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Document not found.")

    path = detail.metadata.stored_path
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="Underlying file not found on disk.")

    return FileResponse(
        path=path,
        filename=detail.metadata.filename,
        media_type="application/octet-stream"
    )
