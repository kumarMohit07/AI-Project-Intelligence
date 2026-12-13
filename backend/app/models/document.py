from enum import Enum
from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field

class DocumentType(str, Enum):
    PDF = "pdf"
    DOCX = "docx"
    CSV = "csv"
    TXT = "txt"
    XLSX = "xlsx"

class ProcessingStatus(str, Enum):
    PENDING = "pending"
    EXTRACTING = "extracting"
    CHUNKING = "chunking"
    INDEXING = "indexing"
    COMPLETED = "completed"
    FAILED = "failed"

class DocumentChunk(BaseModel):
    id: str = Field(description="Unique identifier for the chunk, e.g. docId_chunk0")
    document_id: str = Field(description="Foreign key ID of the parent document")
    document_name: str = Field(description="Original filename of the document")
    source_type: DocumentType = Field(description="File format extension")
    page_number: Optional[int] = Field(default=None, description="Page number if PDF, row range if CSV, or paragraph index if DOCX/TXT")
    chunk_index: int = Field(description="Zero-indexed sequence number of the chunk in document")
    content: str = Field(description="Extracted chunk text content")
    character_count: int = Field(description="Number of characters in chunk")
    word_count: int = Field(description="Number of words in chunk")
    created_at: datetime = Field(default_factory=datetime.utcnow)
    metadata: Dict[str, Any] = Field(default_factory=dict, description="Additional custom metadata")

class DocumentMetadata(BaseModel):
    id: str = Field(description="Unique UUID for the document")
    project_id: str = Field(default="default", description="Project/Workspace ID this document belongs to")
    filename: str = Field(description="Original uploaded filename")
    stored_path: str = Field(description="Relative path where original file is saved")
    file_type: DocumentType = Field(description="Document type (pdf, docx, csv, txt)")
    file_size_bytes: int = Field(description="File size in bytes")
    file_size_readable: str = Field(description="Human readable file size e.g. 1.2 MB")
    upload_timestamp: datetime = Field(default_factory=datetime.utcnow)
    status: ProcessingStatus = Field(default=ProcessingStatus.PENDING)
    error_message: Optional[str] = Field(default=None)
    page_count: Optional[int] = Field(default=None, description="Total pages for PDF or rows for CSV")
    word_count: int = Field(default=0, description="Total extracted word count")
    chunk_count: int = Field(default=0, description="Number of text chunks generated")
    file_hash: str = Field(description="SHA-256 hash to detect duplicates and verify integrity")
    extracted_summary_preview: Optional[str] = Field(default=None, description="First 200 characters preview of extracted content")

class DocumentUploadResponse(BaseModel):
    successful: List[DocumentMetadata]
    failed: List[Dict[str, str]]
    total_processed: int
    message: str

class DocumentDetailResponse(BaseModel):
    metadata: DocumentMetadata
    chunks: List[DocumentChunk]
