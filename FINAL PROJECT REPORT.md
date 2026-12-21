# Final Project Report — AI Project Intelligence & Risk Advisor

**Project Title:** AI Project Intelligence & Risk Advisor — AI-Driven Enterprise Project Intelligence & Risk Management Platform  
**Status:** Milestones 1, 2, 3, and 4 Completed  

---

## 1. Abstract

Software and student engineering teams routinely store project proposals, software requirements specifications (SRS), sprint task trackers, and meeting notes across disconnected files. Extracting scope status, delivery risks, unresolved blockers, and documentation updates manually is slow and error-prone, while generic generative AI chatbots often fabricate owners, deadlines, or task statuses. The **AI Project Intelligence & Risk Advisor** platform addresses this challenge by combining a workspace-isolated Retrieval-Augmented Generation (RAG) engine, persistent ChromaDB vector storage with local `all-MiniLM-L6-v2` (ONNX) embeddings, a four-agent analytical pipeline, a deterministic Project Health Scoring Module, incremental document upload with SHA-256 deduplication and versioning, and a document-grounded Conversational Project Intelligence Assistant. Across four milestones, the complete platform was built, integrated, and validated end-to-end on macOS with zero mandatory cloud API dependencies.

---

## 2. Introduction

Effective software project delivery relies on continuous visibility across requirements, tasks, risks, blockers, and team responsibilities. In real development cycles, new meeting notes, sprint updates, and revised task CSVs arrive incrementally. This project delivers a unified FastAPI + React 19 platform where teams organize work into isolated project workspaces, upload heterogeneous documents incrementally, inspect auto-extracted scope/risks/blockers, generate editable User Stories, Risk Registers, and Action Items, monitor deterministic project health trends, and query project status in natural language with verbatim source citations.

---

## 3. Problem Statement

1. **Fragmented Project Artifacts:** Critical delivery facts are scattered across PDFs, Word specs, Excel/CSV trackers, and text meeting logs.
2. **Delayed Risk & Blocker Visibility:** Schedule slippages, missing approvals, and blocked critical-path tasks often surface only after sprint deadlines fail.
3. **Manual Documentation Overhead:** Maintaining up-to-date User Stories, Risk Registers, and Action Items across sprints consumes substantial engineering time.
4. **AI Hallucination & Stale Knowledge Bases:** Conventional chatbots invent unverified project facts when evidence is missing or retain outdated chunks when task files change incrementally.

---

## 4. Project Objectives

1. Build a multi-format document ingestion pipeline supporting PDF, DOCX, CSV, XLSX, and TXT files with workspace isolation, content-hash deduplication, incremental upload, and safe version updates.
2. Construct a persistent RAG knowledge base using sentence-boundary chunking and local 384-dimensional cosine embeddings in ChromaDB.
3. Coordinate four specialized AI agents for Scope & Deliverables, Risk & Forecasting, Blockers & Action Items, and Documentation Generation.
4. Implement a deterministic Project Health Scoring Module (`Scope Clarity 40%`, `Timeline Health 35%`, `Blocker Health 25%`) with missing-evidence guardrails and historical trend visualization.
5. Deliver a RAG-backed Conversational Project Intelligence Assistant with source attribution, follow-up handling, prompt-injection defense, and strict insufficient-context refusal.
6. Present all intelligence through an integrated **Executive Overview (Project Insights & Risk Summary Dashboard)** and validate the entire workflow through automated tests.

---

## 5. Proposed System

The implemented platform operates as a modular full-stack web application:
- **Backend (`FastAPI`):** Handles multi-format parsing, incremental ingestion, ChromaDB vector indexing, multi-agent orchestration, documentation CRUD/exports, deterministic health calculations, and grounded RAG Q&A.
- **Storage Layer (`ChromaDB` + workspace-scoped JSON stores):** Stores dense chunk embeddings alongside workspace metadata, document version chains, cached agent analyses, documentation bundles, health snapshots, agent logs, and conversation histories inside `data/`.
- **Frontend (`React 19` + `TypeScript` + `Tailwind CSS`):** Provides 8 workspace views—Executive Overview, Workspaces, Documents, AI Project Analysis (4 unified agent tabs), Project Health (with radar & trend charts), Intelligence Assistant, Agent Management, and Settings.

---

## 6. Technology Stack

| Layer | Technology | Role in Final System |
|---|---|---|
| **Backend API** | FastAPI + Uvicorn (Python 3.14) | Async REST endpoints, Pydantic v2 validation, OpenAPI docs, SPA serving |
| **Document Parsing** | PyMuPDF (`fitz`), `python-docx`, `pandas`, `openpyxl` | Text/table extraction across PDF, DOCX, CSV, XLSX, TXT + PDF export |
| **Vector Store & Embeddings** | ChromaDB Persistent + `ONNXMiniLM_L6_V2` | 384-d cosine vector indexing & workspace-filtered similarity search |
| **AI Execution Engine** | Local Grounded Heuristics + Optional Gemini / OpenAI / Ollama | Offline zero-key extraction/synthesis with optional cloud/local LLM mode |
| **Frontend UI** | React 19, TypeScript, Tailwind CSS, Vite, Lucide React | Responsive SPA, SVG radar/bar/trend health visualizations, workspace management |

---

## 7. System Architecture

The system connects document ingestion, persistent ChromaDB retrieval, four cooperative AI agents, two deterministic/RAG intelligence modules, and the React 19 UI (detailed Mermaid diagrams are provided in [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md)).

---

## 8. Milestone 1 Implementation (Ingestion & RAG Foundation)

- Implemented extraction adapters (`extractor.py`) for PDF (page-tracked), DOCX (paragraphs + tables), CSV/XLSX (row-level natural language serialization), and TXT/MD/JSON.
- Implemented sentence-boundary chunking (`chunker.py`: 800-character chunks, 150-character overlap), SHA-256 hashing, size/empty/corruption validation (`document_manager.py`), ChromaDB vector storage (`vector_store.py`), and Milestone 1 RAG query endpoints (`rag_service.py`).

---

## 9. Milestone 2 Implementation (Core Multi-Agent Pipeline)

- Built three autonomous agents reusing shared RAG retrieval (`base_agent.py`):
  - **Agent 1 (`scope_agent.py`):** Project summary, goals, in/out/unclear scope boundaries, milestones, deliverables, and documented responsibilities.
  - **Agent 2 (`risk_agent.py`):** Evidence-backed risk detection, Severity × Likelihood 0–100 risk scoring, dependency gaps, and delivery challenges.
  - **Agent 3 (`blocker_agent.py`):** Active blockers, pending decisions, unassigned tasks, and structured action items.
- Coordinated parallel/individual execution, fault isolation, and cached analysis persistence via `orchestrator.py`.

---

## 10. Milestone 3 Implementation (Documentation, Health & RAG Assistant)

- **Agent 4 (`documentation_agent.py` & `documentation_service.py`):** Synthesizes standard User Stories, deduplicated Risk Registers (`Documented` vs `AI-Predicted`), and non-fabricated Action Items (`Not specified` when missing), supporting inline edits (`manually_edited` protection) and CSV/PDF export.
- **Project Health Scoring Module (`health_scoring_service.py`):** Deterministic 3-dimension weighted scoring, configurable weights, explicit `Unavailable`/`Provisional` empty-workspace handling, historical snapshots, portfolio aggregation, plus interactive SVG radar and trend charts (`HealthCharts.tsx`).
- **Conversational Project Intelligence Assistant (`conversational_service.py`):** Workspace-isolated RAG Q&A separating Factual Findings from Advisory Recommendations, prompt-injection sanitization, follow-up context resolution, and 20-question accuracy benchmark.
- **Workspaces & Agent Telemetry:** Multi-workspace isolation (`project_service.py`) and real agent run logs (`data/agent_logs/`).

---

## 11. Milestone 4 Implementation (Dashboard, Incremental Upload & Final Integration)

- **Incremental Document Upload (`document_manager.py`, `documents.py`, `DocumentsView.tsx`):** Preserves previously indexed documents and ChromaDB embeddings when adding new meeting notes or sprint updates; skips identical content (`duplicate_skipped`) via SHA-256 hash; versions modified same-filename uploads (`v1 -> v2`) with old-vector replacement only after new embeddings succeed; rolls back partial vectors on error; and adds `POST /api/documents/{doc_id}/retry`.
- **Agent & Health Refresh (`orchestrator.py`):** Supports automatic refresh after KB updates (`auto_refresh=true`), tracks `kb_last_updated_at` & `is_stale`, and preserves last successful outputs when partial agent failures occur.
- **Project Insights & Risk Summary Dashboard (`DashboardView.tsx` & `App.tsx`):** Integrates live Project Health & Dimension Breakdown, Risk Summary with owners/status/mitigations, Deduplicated Pending Action Items, Scope/Deliverables/Milestones summary, stale banners, loading/error states, and direct AI Project Analysis launch cards.

---

## 12. Multi-Agent System

The platform maintains four dedicated AI agents (**Scope & Deliverables**, **Risk & Forecasting**, **Blockers & Actions**, and **Documentation Generation**). Project Health Scoring operates as a deterministic calculation module, and the Conversational Project Intelligence Assistant operates as a project-isolated RAG service rather than separate autonomous agents.

---

## 13. RAG Implementation

All agents and the conversational assistant retrieve semantically matching chunks (`all-MiniLM-L6-v2` cosine similarity) filtered strictly by active (`is_latest=True`) `document_ids` belonging to the selected workspace, preventing cross-workspace leakage or stale superseded-version retrieval.

---

## 14. Incremental Document Upload

Teams can continuously upload meeting updates, revised sprint CSVs, or supplementary specs without re-uploading earlier project files. Identical files skip embedding regeneration completely, modified files create incremented active versions after transactional indexing succeeds, and failed uploads expose safe retry recovery.

---

## 15. Project Health Scoring

$$\text{Health Score} = (\text{Scope Clarity} \times 0.40) + (\text{Timeline Health} \times 0.35) + (\text{Blocker Health} \times 0.25)$$

Scores map cleanly to **Healthy (80–100)**, **At Risk (60–79)**, **Critical (0–59)**, or **Unavailable** when no documents exist. Interactive weight customization, dimension bars, a 5-axis SVG Radar Chart, and a historical trend line graph visualize project trajectory over time.

---

## 16. Project Insights Dashboard

Executive Overview serves as the central Project Insights & Risk Summary Dashboard ([DashboardView.tsx](frontend/src/components/dashboard/DashboardView.tsx)):
- *[Screenshot Placeholder — Capture Executive Overview KPI cards & Health/Risk/Action/Scope panels from `http://localhost:5173`]*
- *[Screenshot Placeholder — Capture Project Health Radar & Trend Graphs from `http://localhost:5173`]*
- *[Screenshot Placeholder — Capture Incremental Upload & Retry controls in Documents View from `http://localhost:5173`]*

---

## 17. Testing and Results

Detailed per-case results are recorded in [MILESTONE_4_TEST_REPORT.md](MILESTONE_4_TEST_REPORT.md):
- **Milestone 4 E2E Suite (`tests/test_milestone4.py`):** **22 / 22 Passed (100.0%)** covering PDF/DOCX/CSV/TXT ingestion, SHA-256 duplicate skip, incremental TXT addition, modified CSV versioning (`v1 -> v2 -> v3`), rollback & retry recovery, manual edit protection, partial failure preservation, persistence across service restart, cross-workspace isolation, and all 10 required Milestone 4 assistant questions.
- **Milestone 1–3 Regression:** Milestone 1 (`10/10` with sample `.xlsx` present), Milestone 2 (`5/5` on scope/risk/blocker charter fixture), and Milestone 3 Documentation/Health/E2E API suites all passed after Milestone 4 edits; `frontend` production build (`tsc && vite build`) succeeded with `0` errors.

---

## 18. Limitations

1. Default execution runs in **Local Grounded Heuristic Mode** unless external `GEMINI_API_KEY`, `OPENAI_API_KEY`, or a local `Ollama` daemon is configured.
2. Modified-version matching relies on case-insensitive filename matching plus SHA-256 hash comparison; renaming a file while editing its contents creates a new incremental document rather than superseding the prior name.
3. Single-user local JSON storage is used without role-based login or CORS origin restrictions (documented as a production deployment consideration).

---

## 19. Future Enhancements

- User authentication / RBAC for multi-team enterprise deployments.
- Similarity-based near-duplicate detection across renamed document drafts.
- PostgreSQL / pgvector storage option for concurrent multi-server deployments and WebSocket progress streaming.

---

## 20. Conclusion

All four milestones of the **AI Project Intelligence & Risk Advisor** platform have been implemented and verified. The system unifies persistent multi-format RAG indexing, incremental document versioning and deduplication, four cooperative AI agents, deterministic health scoring with radar/trend visualizations, automated documentation generation, a grounded conversational assistant, and a unified Project Insights and Risk Summary Dashboard.

---

## 21. References

1. FastAPI Framework Documentation — https://fastapi.tiangolo.com/
2. ChromaDB Vector Database Documentation — https://docs.trychroma.com/
3. ONNX Runtime & Sentence-Transformers (`all-MiniLM-L6-v2`) — https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2
4. PyMuPDF (`pymupdf`) Documentation — https://pymupdf.readthedocs.io/
5. React 19 & TypeScript Documentation — https://react.dev/
