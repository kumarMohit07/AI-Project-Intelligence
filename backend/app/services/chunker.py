import re
from typing import List
from app.models.document import DocumentChunk, DocumentType
from app.services.extractor import ExtractedDocument
from app.config import settings

class DocumentChunker:
    """Splits extracted document pages into coherent text chunks with metadata."""

    def __init__(self, chunk_size: int = settings.CHUNK_SIZE, chunk_overlap: int = settings.CHUNK_OVERLAP):
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap

    def chunk_document(
        self,
        extracted: ExtractedDocument,
        document_id: str,
        document_name: str
    ) -> List[DocumentChunk]:
        chunks: List[DocumentChunk] = []
        global_chunk_idx = 0

        for page in extracted.pages:
            page_text = page.text.strip()
            if not page_text:
                continue

            page_chunks = self._split_text(page_text)
            for text_chunk in page_chunks:
                text_clean = text_chunk.strip()
                if not text_clean:
                    continue

                chunk_obj = DocumentChunk(
                    id=f"{document_id}_c{global_chunk_idx}",
                    document_id=document_id,
                    document_name=document_name,
                    source_type=extracted.doc_type,
                    page_number=page.page_number,
                    chunk_index=global_chunk_idx,
                    content=text_clean,
                    character_count=len(text_clean),
                    word_count=len(text_clean.split()),
                    metadata={
                        "source": document_name,
                        "page": page.page_number,
                        "type": extracted.doc_type.value,
                        "chunk_seq": global_chunk_idx
                    }
                )
                chunks.append(chunk_obj)
                global_chunk_idx += 1

        return chunks

    def _split_text(self, text: str) -> List[str]:
        """Splits text by character size with overlap, snapping to sentence/paragraph boundaries."""
        if len(text) <= self.chunk_size:
            return [text]

        # Break text into paragraphs or sentences
        paragraphs = re.split(r'\n{2,}', text)
        result_chunks: List[str] = []
        current_chunk = ""

        for para in paragraphs:
            para = para.strip()
            if not para:
                continue

            # If adding this paragraph exceeds chunk size, split or finalize
            if len(current_chunk) + len(para) + 1 <= self.chunk_size:
                current_chunk = f"{current_chunk}\n\n{para}".strip()
            else:
                # If current chunk has substantial content, save it
                if current_chunk:
                    result_chunks.append(current_chunk)
                    # Prepare next chunk with overlap
                    overlap_text = current_chunk[-self.chunk_overlap:] if len(current_chunk) > self.chunk_overlap else ""
                    current_chunk = overlap_text

                # If paragraph itself is larger than chunk_size, split by sentences
                if len(para) > self.chunk_size:
                    sentences = re.split(r'(?<=[.!?])\s+', para)
                    for sentence in sentences:
                        if len(current_chunk) + len(sentence) + 1 <= self.chunk_size:
                            current_chunk = f"{current_chunk} {sentence}".strip()
                        else:
                            if current_chunk:
                                result_chunks.append(current_chunk)
                                current_chunk = current_chunk[-self.chunk_overlap:] if len(current_chunk) > self.chunk_overlap else ""
                            if len(sentence) > self.chunk_size:
                                # Hard character wrap for massive run-on strings
                                for i in range(0, len(sentence), self.chunk_size - self.chunk_overlap):
                                    piece = sentence[i:i + self.chunk_size]
                                    result_chunks.append(piece)
                                current_chunk = ""
                            else:
                                current_chunk = sentence
                else:
                    current_chunk = f"{current_chunk}\n\n{para}".strip()

        if current_chunk.strip():
            result_chunks.append(current_chunk.strip())

        return result_chunks
