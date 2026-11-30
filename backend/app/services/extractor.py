import os
from typing import List, Dict, Any, Tuple
from pathlib import Path
import pymupdf as fitz
import docx
import pandas as pd
from app.models.document import DocumentType

class ExtractedPage:
    def __init__(self, page_number: int, text: str):
        self.page_number = page_number
        self.text = text.strip()

class ExtractedDocument:
    def __init__(
        self,
        pages: List[ExtractedPage],
        total_pages: int,
        word_count: int,
        character_count: int,
        preview: str,
        doc_type: DocumentType,
        metadata: Dict[str, Any]
    ):
        self.pages = pages
        self.total_pages = total_pages
        self.word_count = word_count
        self.character_count = character_count
        self.preview = preview
        self.doc_type = doc_type
        self.metadata = metadata

class DocumentExtractor:
    """Extracts text and metadata from PDF, DOCX, CSV, and TXT files."""

    @staticmethod
    def detect_type(file_path: str) -> DocumentType:
        ext = Path(file_path).suffix.lower()
        if ext == ".pdf":
            return DocumentType.PDF
        elif ext in [".docx", ".doc"]:
            return DocumentType.DOCX
        elif ext == ".csv":
            return DocumentType.CSV
        elif ext in [".xlsx", ".xls"]:
            return DocumentType.XLSX
        elif ext in [".txt", ".md", ".markdown", ".log", ".json"]:
            return DocumentType.TXT
        else:
            raise ValueError(f"Unsupported document format: {ext}. Allowed: PDF, DOCX, XLSX, CSV, TXT, MD, JSON")

    @classmethod
    def extract(cls, file_path: str) -> ExtractedDocument:
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"File not found: {file_path}")

        file_size = os.path.getsize(file_path)
        if file_size == 0:
            raise ValueError("Uploaded file is empty (0 bytes).")

        doc_type = cls.detect_type(file_path)

        if doc_type == DocumentType.PDF:
            return cls._extract_pdf(file_path)
        elif doc_type == DocumentType.DOCX:
            return cls._extract_docx(file_path)
        elif doc_type == DocumentType.CSV:
            return cls._extract_csv(file_path)
        elif doc_type == DocumentType.XLSX:
            return cls._extract_xlsx(file_path)
        elif doc_type == DocumentType.TXT:
            return cls._extract_txt(file_path)
        else:
            raise ValueError(f"No extractor handler configured for {doc_type}")

    @staticmethod
    def _extract_pdf(file_path: str) -> ExtractedDocument:
        try:
            doc = fitz.open(file_path)
        except Exception as e:
            raise ValueError(f"Corrupted or invalid PDF document: {str(e)}")

        if doc.is_encrypted:
            raise ValueError("Password-protected or encrypted PDFs are not supported.")

        pages: List[ExtractedPage] = []
        total_words = 0
        total_chars = 0
        preview_text = ""
        total_pages = len(doc)

        try:
            for page_idx in range(total_pages):
                page = doc[page_idx]
                text = page.get_text("text").strip()
                if text:
                    pages.append(ExtractedPage(page_number=page_idx + 1, text=text))
                    words = len(text.split())
                    total_words += words
                    total_chars += len(text)
                    if not preview_text:
                        preview_text = text[:300]
        finally:
            doc.close()

        if not pages or total_words == 0:
            raise ValueError("PDF document contains no readable or extractable text (it may be scanned images).")

        return ExtractedDocument(
            pages=pages,
            total_pages=total_pages,
            word_count=total_words,
            character_count=total_chars,
            preview=preview_text.replace("\n", " ").strip()[:250],
            doc_type=DocumentType.PDF,
            metadata={"source_format": "PDF", "page_count": total_pages}
        )

    @staticmethod
    def _extract_docx(file_path: str) -> ExtractedDocument:
        try:
            doc = docx.Document(file_path)
        except Exception as e:
            raise ValueError(f"Corrupted or invalid DOCX document: {str(e)}")

        content_parts: List[str] = []

        # Paragraphs
        for p in doc.paragraphs:
            text = p.text.strip()
            if text:
                content_parts.append(text)

        # Tables
        for table in doc.tables:
            table_rows = []
            for row in table.rows:
                cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                if cells:
                    table_rows.append(" | ".join(cells))
            if table_rows:
                content_parts.append("\n".join(table_rows))

        full_text = "\n\n".join(content_parts).strip()
        if not full_text:
            raise ValueError("DOCX document contains no readable text content.")

        words = len(full_text.split())
        chars = len(full_text)
        preview = full_text[:300].replace("\n", " ").strip()[:250]

        # DOCX doesn't have explicit pages in raw xml, group into logical sections or treat as page 1
        pages = [ExtractedPage(page_number=1, text=full_text)]

        return ExtractedDocument(
            pages=pages,
            total_pages=1,
            word_count=words,
            character_count=chars,
            preview=preview,
            doc_type=DocumentType.DOCX,
            metadata={"paragraph_count": len(doc.paragraphs), "table_count": len(doc.tables)}
        )

    @staticmethod
    def _extract_csv(file_path: str) -> ExtractedDocument:
        encodings = ["utf-8", "utf-8-sig", "latin-1", "cp1252"]
        df = None
        last_err = None

        for enc in encodings:
            try:
                df = pd.read_csv(file_path, encoding=enc)
                break
            except Exception as e:
                last_err = e

        if df is None:
            raise ValueError(f"Could not parse CSV file: {str(last_err)}")

        if df.empty:
            raise ValueError("CSV document is empty with no rows.")

        # Transform CSV rows into semantically rich natural language statements
        headers = [str(c).strip() for c in df.columns]
        row_statements = []

        for idx, row in df.iterrows():
            items = []
            for col in headers:
                val = str(row[col]).strip()
                if val and val.lower() != "nan" and val.lower() != "none":
                    items.append(f"{col}: {val}")
            if items:
                row_statements.append(f"Row {idx + 1}: " + ", ".join(items))

        full_text = f"Dataset Columns: {', '.join(headers)}\nTotal Records: {len(df)}\n\n" + "\n".join(row_statements)
        words = len(full_text.split())
        chars = len(full_text)
        preview = full_text[:300].replace("\n", " ").strip()[:250]

        pages = [ExtractedPage(page_number=1, text=full_text)]

        return ExtractedDocument(
            pages=pages,
            total_pages=1,
            word_count=words,
            character_count=chars,
            preview=preview,
            doc_type=DocumentType.CSV,
            metadata={"total_rows": len(df), "columns": headers}
        )

    @staticmethod
    def _extract_xlsx(file_path: str) -> ExtractedDocument:
        try:
            excel_file = pd.ExcelFile(file_path, engine="openpyxl")
        except Exception as e:
            raise ValueError(f"Could not parse Excel document: {str(e)}")

        sheet_names = excel_file.sheet_names
        if not sheet_names:
            raise ValueError("Excel workbook contains no sheets.")

        pages: List[ExtractedPage] = []
        total_words = 0
        total_chars = 0
        preview_text = ""
        total_rows_all_sheets = 0

        for sheet_idx, sheet_name in enumerate(sheet_names, 1):
            try:
                df = pd.read_excel(file_path, sheet_name=sheet_name, engine="openpyxl")
            except Exception:
                continue

            if df.empty:
                continue

            total_rows_all_sheets += len(df)
            headers = [str(c).strip() for c in df.columns]
            row_statements = []

            for idx, row in df.iterrows():
                items = []
                for col in headers:
                    val = str(row[col]).strip()
                    if val and val.lower() not in ["nan", "none", "nat"]:
                        items.append(f"{col}: {val}")
                if items:
                    row_statements.append(f"Row {idx + 1}: " + ", ".join(items))

            sheet_text = f"Sheet: {sheet_name}\nColumns: {', '.join(headers)}\nTotal Records: {len(df)}\n\n" + "\n".join(row_statements)
            words = len(sheet_text.split())
            chars = len(sheet_text)
            total_words += words
            total_chars += chars
            if not preview_text:
                preview_text = sheet_text[:300].replace("\n", " ").strip()[:250]

            pages.append(ExtractedPage(page_number=sheet_idx, text=sheet_text))

        if not pages or total_words == 0:
            raise ValueError("Excel document is empty with no readable rows.")

        return ExtractedDocument(
            pages=pages,
            total_pages=len(pages),
            word_count=total_words,
            character_count=total_chars,
            preview=preview_text,
            doc_type=DocumentType.XLSX,
            metadata={"sheets": sheet_names, "total_rows": total_rows_all_sheets}
        )

    @staticmethod
    def _extract_txt(file_path: str) -> ExtractedDocument:
        encodings = ["utf-8", "utf-8-sig", "latin-1", "cp1252"]
        raw_text = None

        for enc in encodings:
            try:
                with open(file_path, "r", encoding=enc) as f:
                    raw_text = f.read()
                break
            except Exception:
                continue

        if raw_text is None:
            raise ValueError("Unable to read text file with supported encodings (UTF-8, Latin-1).")

        text = raw_text.strip()
        if not text:
            raise ValueError("Text document is empty.")

        words = len(text.split())
        chars = len(text)
        preview = text[:300].replace("\n", " ").strip()[:250]

        pages = [ExtractedPage(page_number=1, text=text)]

        return ExtractedDocument(
            pages=pages,
            total_pages=1,
            word_count=words,
            character_count=chars,
            preview=preview,
            doc_type=DocumentType.TXT,
            metadata={"line_count": len(text.splitlines())}
        )
