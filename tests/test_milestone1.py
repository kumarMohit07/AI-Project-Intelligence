import os
import sys
import json
import pymupdf as fitz
import docx
import pandas as pd
from pathlib import Path

# Add backend directory to sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.services.document_manager import document_manager
from app.services.rag_service import rag_service
from app.models.rag import QueryRequest
from app.services.extractor import DocumentExtractor

SAMPLES_DIR = Path(__file__).resolve().parent / "sample_documents"
os.makedirs(SAMPLES_DIR, exist_ok=True)

def create_sample_pdf(path: str):
    """Creates a multi-page Software Project Proposal PDF."""
    doc = fitz.open()
    
    # Page 1: Executive Summary & Project Objectives
    page1 = doc.new_page()
    text_p1 = (
        "AI PROJECT INTELLIGENCE & RISK ADVISOR - PROJECT CHARTER & PROPOSAL\n\n"
        "1. Executive Summary\n"
        "The AI Project Intelligence & Risk Advisor platform is designed to provide proactive intelligence\n"
        "for engineering teams by aggregating unstructured project artifacts into a unified knowledge base.\n\n"
        "2. Core Project Objectives\n"
        "- Objective 1: Implement an automated document ingestion pipeline supporting PDF, DOCX, CSV, and TXT.\n"
        "- Objective 2: Establish a persistent vector index using ChromaDB and sentence transformers.\n"
        "- Objective 3: Enable grounded question-answering with verifiable source document citations.\n"
        "- Objective 4: Design a 4-agent cooperative architecture for Scope, Risk, Blockers, and Documentation.\n"
    )
    page1.insert_text((50, 72), text_p1, fontsize=11)

    # Page 2: Deliverables & Milestones
    page2 = doc.new_page()
    text_p2 = (
        "3. Deliverables & Milestone Schedule\n\n"
        "Milestone 1 Deliverables (Week 1-2):\n"
        "- Deliverable M1.1: Document Ingestion Subsystem with multi-file upload and validation.\n"
        "- Deliverable M1.2: Semantic Chunker with sentence boundary preservation and metadata tagging.\n"
        "- Deliverable M1.3: ChromaDB persistent vector storage with 384-dimensional dense cosine index.\n"
        "- Deliverable M1.4: Grounded RAG Query engine with hallucination rejection.\n\n"
        "4. Architectural Constraints\n"
        "- Backend: Python 3 FastAPI with async endpoints.\n"
        "- Frontend: React 19, TypeScript, Vite, Tailwind CSS.\n"
        "- Vector Store: Persistent ChromaDB collection named 'project_intelligence_kb'.\n"
        "- Offline capability: Local ONNX all-MiniLM-L6-v2 embeddings without external network requirement.\n"
    )
    page2.insert_text((50, 72), text_p2, fontsize=11)

    doc.save(path)
    doc.close()
    print(f"Created sample PDF: {path}")

def create_sample_docx(path: str):
    """Creates a Software Requirement Specification (SRS) DOCX."""
    doc = docx.Document()
    doc.add_heading("Software Requirements Specification (SRS) - Core Modules", level=1)
    
    doc.add_heading("1. Module: Document Ingestion Subsystem", level=2)
    doc.add_paragraph(
        "The system shall accept PDF, DOCX, CSV, and TXT files up to 25 megabytes in size. "
        "Each uploaded file shall be verified using SHA-256 cryptographic hashing to detect duplicate uploads. "
        "The extraction layer shall extract text while preserving page numbers for PDFs, tabular structure for CSVs, "
        "and hierarchical section headings for DOCX files."
    )

    doc.add_heading("2. Module: Vector Database & Semantic Retrieval", level=2)
    doc.add_paragraph(
        "The vector database shall index text chunks using cosine similarity metric. "
        "When a user or agent submits a query, the retrieval engine shall retrieve the top-k most similar chunks "
        "and filter out results falling below the 25% similarity threshold."
    )

    doc.add_heading("3. Security and Grounding Non-Functional Requirements", level=2)
    doc.add_paragraph(
        "NFR-1 Grounding Assurance: The system shall refuse to hallucinate answers when source context is missing. "
        "NFR-2 Traceability: Every synthesized factual claim must reference the originating document filename and page."
    )

    doc.save(path)
    print(f"Created sample DOCX: {path}")

def create_sample_csv(path: str):
    """Creates a Sprint Task and Blocker Tracker CSV."""
    data = {
        "Task_ID": ["TASK-101", "TASK-102", "TASK-103", "TASK-104", "TASK-105"],
        "Feature_Name": [
            "Document Ingestion Pipeline",
            "ChromaDB Vector Store Integration",
            "Grounded RAG Synthesizer",
            "Database Schema Migration",
            "Third-party Cloud Auth Adapter"
        ],
        "Assignee": ["Sarah Chen", "Alex Rivera", "David Kim", "Priya Patel", "Marcus Brody"],
        "Priority": ["High", "High", "Critical", "Medium", "High"],
        "Status": ["Completed", "Completed", "In Progress", "Blocked", "At Risk"],
        "Deadline": ["2026-11-20", "2026-11-25", "2026-11-30", "2026-12-05", "2026-12-10"],
        "Blocker_Notes": [
            "None - verified with automated unit tests",
            "None - ONNX MiniLM model cached locally",
            "Awaiting final grounding threshold evaluation",
            "BLOCKED: Pending approval from security compliance team for PostgreSQL v16",
            "HIGH RISK: API rate limit constraints on external provider could cause schedule slippage"
        ]
    }
    df = pd.DataFrame(data)
    df.to_csv(path, index=False)
    print(f"Created sample CSV: {path}")

def create_sample_txt(path: str):
    """Creates Sprint Standup and Architecture Meeting Notes TXT."""
    content = (
        "SPRINT STANDUP & ARCHITECTURE SYNC MEETING NOTES\n"
        "Date: November 27, 2026\n"
        "Attendees: Sarah Chen (Lead), Alex Rivera (Backend), David Kim (AI/RAG), Priya Patel (DBA), Marcus Brody (DevOps)\n\n"
        "1. Project Velocity & Status Updates:\n"
        "- Sarah confirmed Milestone 1 document ingestion and multi-format extraction is fully functional.\n"
        "- Alex completed ChromaDB vector indexing and local ONNX embedding caching.\n"
        "- David verified grounded query synthesis with confidence scoring and exact citation cards.\n\n"
        "2. Key Risks & Delivery Blockers:\n"
        "- Blocker 1: Priya reported PostgreSQL v16 upgrade is blocked waiting for security review sign-off.\n"
        "- Risk 1: Marcus warned that external API rate limits could jeopardize the timeline if fallback is not configured.\n"
        "- Schedule Concern: Sprint milestone 2 deadline of Dec 15 may slip by 4 days unless auth approval is accelerated.\n\n"
        "3. Action Items:\n"
        "- Action Item 1: Priya to escalate database migration ticket with Chief Security Architect by tomorrow 10 AM.\n"
        "- Action Item 2: David to finalize similarity threshold tuning at 0.25 for optimal recall.\n"
        "- Action Item 3: Alex to generate automated integration tests across PDF, DOCX, CSV, and TXT files.\n"
    )
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    print(f"Created sample TXT: {path}")

def create_test_files():
    pdf_p = str(SAMPLES_DIR / "project_proposal.pdf")
    docx_p = str(SAMPLES_DIR / "srs_specification.docx")
    csv_p = str(SAMPLES_DIR / "sprint_tracker.csv")
    txt_p = str(SAMPLES_DIR / "meeting_notes.txt")

    create_sample_pdf(pdf_p)
    create_sample_docx(docx_p)
    create_sample_csv(csv_p)
    create_sample_txt(txt_p)

    # Empty file
    with open(SAMPLES_DIR / "empty_doc.txt", "w") as f:
        pass

    # Corrupted PDF
    with open(SAMPLES_DIR / "corrupted_file.pdf", "wb") as f:
        f.write(b"NOT_A_VALID_PDF_HEADER_123456789")

    return {
        "pdf": pdf_p,
        "docx": docx_p,
        "csv": csv_p,
        "txt": txt_p,
        "xlsx": str(SAMPLES_DIR / "risk_and_budget_tracker.xlsx"),
        "empty": str(SAMPLES_DIR / "empty_doc.txt"),
        "corrupted": str(SAMPLES_DIR / "corrupted_file.pdf")
    }

def run_tests():
    print("\n==========================================")
    print("RUNNING AUTOMATED MILESTONE 1 VERIFICATION")
    print("==========================================\n")

    files = create_test_files()
    test_results = {}

    # 1. Test PDF Ingestion
    print("Test 1: PDF Extraction & Indexing...")
    with open(files["pdf"], "rb") as f:
        meta_pdf = document_manager.save_and_process(f.read(), "project_proposal.pdf")
    assert meta_pdf.status.value == "completed", f"PDF ingestion failed: {meta_pdf.error_message}"
    assert meta_pdf.page_count == 2, f"Expected 2 pages, got {meta_pdf.page_count}"
    assert meta_pdf.chunk_count > 0, "No chunks generated for PDF"
    print(f"  ✓ PDF Success: {meta_pdf.word_count} words, {meta_pdf.chunk_count} chunks indexed.")
    test_results["pdf_ingestion"] = True

    # 2. Test DOCX Ingestion
    print("Test 2: DOCX Extraction & Indexing...")
    with open(files["docx"], "rb") as f:
        meta_docx = document_manager.save_and_process(f.read(), "srs_specification.docx")
    assert meta_docx.status.value == "completed", f"DOCX ingestion failed: {meta_docx.error_message}"
    assert meta_docx.chunk_count > 0, "No chunks generated for DOCX"
    print(f"  ✓ DOCX Success: {meta_docx.word_count} words, {meta_docx.chunk_count} chunks indexed.")
    test_results["docx_ingestion"] = True

    # 3. Test CSV Ingestion
    print("Test 3: CSV Extraction & Indexing...")
    with open(files["csv"], "rb") as f:
        meta_csv = document_manager.save_and_process(f.read(), "sprint_tracker.csv")
    assert meta_csv.status.value == "completed", f"CSV ingestion failed: {meta_csv.error_message}"
    assert meta_csv.chunk_count > 0, "No chunks generated for CSV"
    print(f"  ✓ CSV Success: {meta_csv.word_count} words, {meta_csv.chunk_count} chunks indexed.")
    test_results["csv_ingestion"] = True

    # 4. Test TXT Ingestion
    print("Test 4: TXT Extraction & Indexing...")
    with open(files["txt"], "rb") as f:
        meta_txt = document_manager.save_and_process(f.read(), "meeting_notes.txt")
    assert meta_txt.status.value == "completed", f"TXT ingestion failed: {meta_txt.error_message}"
    assert meta_txt.chunk_count > 0, "No chunks generated for TXT"
    print(f"  ✓ TXT Success: {meta_txt.word_count} words, {meta_txt.chunk_count} chunks indexed.")
    test_results["txt_ingestion"] = True

    # 4b. Test XLSX File
    print("Test 4b: XLSX Extraction & Indexing...")
    with open(files["xlsx"], "rb") as f:
        meta_xlsx = document_manager.save_and_process(f.read(), "risk_and_budget_tracker.xlsx")
    assert meta_xlsx.status.value == "completed", f"XLSX ingestion failed: {meta_xlsx.error_message}"
    assert meta_xlsx.chunk_count > 0, "No chunks generated for XLSX"
    print(f"  ✓ XLSX Success: {meta_xlsx.word_count} words, {meta_xlsx.chunk_count} chunks indexed across sheets.")
    test_results["xlsx_ingestion"] = True

    # 5. Test Negative: Empty File
    print("Test 5: Graceful Handling of Empty Document...")
    try:
        with open(files["empty"], "rb") as f:
            meta_empty = document_manager.save_and_process(f.read(), "empty_doc.txt")
        assert meta_empty.status.value == "failed", "Empty doc should have failed status"
        print(f"  ✓ Empty File Caught Gracefully: {meta_empty.error_message}")
        test_results["empty_file_handling"] = True
    except ValueError as ve:
        print(f"  ✓ Empty File Rejected by Validation: {str(ve)}")
        test_results["empty_file_handling"] = True

    # 6. Test Negative: Corrupted PDF
    print("Test 6: Graceful Handling of Corrupted PDF...")
    with open(files["corrupted"], "rb") as f:
        meta_corrupt = document_manager.save_and_process(f.read(), "corrupted_file.pdf")
    assert meta_corrupt.status.value == "failed", "Corrupt file should have failed status"
    assert "Corrupted or invalid PDF" in meta_corrupt.error_message
    print(f"  ✓ Corrupted PDF Caught Gracefully: {meta_corrupt.error_message}")
    test_results["corrupt_file_handling"] = True

    # 7. Test RAG Retrieval: Deliverables Query
    print("Test 7: RAG Grounded Query - Deliverables & Milestones...")
    query_resp1 = rag_service.query(QueryRequest(question="What are the Milestone 1 deliverables?", top_k=8))
    assert query_resp1.has_relevant_context is True, "Should have retrieved context for deliverables"
    assert len(query_resp1.retrieved_chunks) > 0, "Retrieved chunks must not be empty"
    assert any("project_proposal.pdf" in s or "meeting_notes.txt" in s for s in query_resp1.source_documents), "Should cite relevant documents"
    print(f"  ✓ Answer grounded in: {query_resp1.source_documents}")
    print(f"  ✓ Latency: {query_resp1.latency_ms} ms | Confidence: {query_resp1.confidence_assessment}")
    test_results["rag_query_deliverables"] = True

    # 8. Test RAG Retrieval: Risks & Blockers Query
    print("Test 8: RAG Grounded Query - Risks & Blockers...")
    query_resp2 = rag_service.query(QueryRequest(question="What blockers or schedule risks are affecting the project?", top_k=8))
    assert query_resp2.has_relevant_context is True
    assert any("meeting_notes.txt" in s or "sprint_tracker.csv" in s or "risk_and_budget_tracker.xlsx" in s or "project_proposal.pdf" in s for s in query_resp2.source_documents)
    print(f"  ✓ Answer grounded in: {query_resp2.source_documents}")
    test_results["rag_query_risks"] = True

    # 8b. Test RAG Retrieval from Excel (XLSX)
    print("Test 8b: RAG Grounded Query - Excel Sheet Content...")
    query_resp_xlsx = rag_service.query(QueryRequest(question="What is the budget allocation for Cloud Infrastructure and AI Model APIs?"))
    assert query_resp_xlsx.has_relevant_context is True
    assert any("risk_and_budget_tracker.xlsx" in s for s in query_resp_xlsx.source_documents), "Should cite risk_and_budget_tracker.xlsx"
    print(f"  ✓ Excel Grounding Verified: {query_resp_xlsx.source_documents}")
    test_results["rag_query_excel"] = True

    # 9. Test RAG Grounding Guarantee: Ungrounded Query
    print("Test 9: Ungrounded Query Hallucination Rejection...")
    query_resp3 = rag_service.query(QueryRequest(
        question="What is the orbital trajectory of the Apollo 11 lunar module landing site?",
        similarity_threshold=0.35
    ))
    assert query_resp3.has_relevant_context is False, "Should NOT have relevant context for lunar module"
    assert "do not contain sufficient information" in query_resp3.answer
    print(f"  ✓ Correctly Refused to Hallucinate: {query_resp3.answer[:85]}...")
    test_results["hallucination_rejection"] = True

    # 10. Test KB Stats
    stats = document_manager.get_stats()
    assert stats.completed_documents >= 4
    assert stats.total_chunks > 0
    print(f"  ✓ Knowledge Base Stats Verified: {stats.completed_documents} docs, {stats.total_chunks} chunks.")
    test_results["knowledge_base_stats"] = True

    print("\n==========================================")
    print("ALL 10 MILESTONE 1 VERIFICATION TESTS PASSED!")
    print("==========================================\n")
    return test_results

if __name__ == "__main__":
    run_tests()
