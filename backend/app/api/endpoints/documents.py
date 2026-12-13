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
    project_id: str = Form("default")
):
    """Upload multiple project documents (PDF, DOCX, CSV, TXT, XLSX, MD, JSON) and process them through the RAG pipeline."""
    all_files: List[UploadFile] = []
    if files:
        all_files.extend(files)
    if file:
        all_files.append(file)

    if not all_files:
        raise HTTPException(status_code=400, detail="No files provided in upload request. Ensure form field name is 'files' or 'file'.")

    successful: List[DocumentMetadata] = []
    failed: List[dict] = []

    for f in all_files:
        try:
            content = await f.read()
            metadata = document_manager.save_and_process(
                file_content=content,
                original_filename=f.filename or "uploaded_file",
                project_id=project_id or "default"
            )
            if metadata.status.value == "failed":
                failed.append({
                    "filename": f.filename or "unknown",
                    "error": metadata.error_message or "Processing failed"
                })
            else:
                successful.append(metadata)
        except Exception as e:
            failed.append({
                "filename": f.filename or "unknown",
                "error": str(e)
            })

    total = len(all_files)
    message = f"Processed {total} file(s): {len(successful)} successfully indexed, {len(failed)} failed."
    return DocumentUploadResponse(
        successful=successful,
        failed=failed,
        total_processed=total,
        message=message
    )

@router.get("", response_model=List[DocumentMetadata])
def list_documents(project_id: Optional[str] = None):
    """Retrieve all ingested documents with current processing statuses and metadata, optionally filtered by project."""
    return document_manager.list_documents(project_id=project_id)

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
