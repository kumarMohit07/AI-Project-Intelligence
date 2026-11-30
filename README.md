# AI Project Intelligence & Risk Advisor

[![Milestones](https://img.shields.io/badge/Milestones-1%20%26%202%20Active-brightgreen.svg)]()
[![Backend](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Python%203-blue.svg)]()
[![Frontend](https://img.shields.io/badge/Frontend-React%2019%20%7C%20TypeScript%20%7C%20Tailwind%20CSS-61dafb.svg)]()
[![Vector Store](https://img.shields.io/badge/Vector%20Store-ChromaDB%20Persistent-red.svg)]()
[![Multi-Agent](https://img.shields.io/badge/Multi--Agent-3%20Autonomous%20Agents-purple.svg)]()
[![Embeddings](https://img.shields.io/badge/Embeddings-all--MiniLM--L6--v2%20(ONNX)-orange.svg)]()

**AI Project Intelligence & Risk Advisor** is an end-to-end project management intelligence and delivery risk advisory platform. Engineering teams, project leads, and student software teams frequently have project knowledge scattered across multiple disconnected documents—**Project Charters (PDF), SRS Specifications (DOCX), Task Trackers (CSV/XLSX), and Standup Meeting Notes (TXT/MD)**. 

This platform ingests these heterogeneous files, chunks and indexes them into a persistent vector database, and runs a **Multi-Agent RAG Architecture** to autonomously synthesize project scope, identify delivery risks with mathematical scoring, and extract actionable blockers and assignments with zero hallucinations...

---

## Table of Contents

1. [Executive Overview & Problem Statement](#1-executive-overview--problem-statement)
2. [High-Level Architecture](#2-high-level-architecture)
3. [Technology Stack & Architectural Justifications](#3-technology-stack--architectural-justifications)
4. [The Autonomous AI Agents in Detail](#4-the-autonomous-ai-agents-in-detail)
   - [Agent 1: Scope & Deliverable Extraction Agent](#agent-1-scope--deliverable-extraction-agent)
   - [Agent 2: Risk Detection & Delivery Forecasting Agent](#agent-2-risk-detection--delivery-forecasting-agent)
   - [Agent 3: Blocker & Action Item Identification Agent](#agent-3-blocker--action-item-identification-agent)
   - [Agent Orchestrator & Fault Isolation](#agent-orchestrator--fault-isolation)
5. [Core Features & System Capabilities](#5-core-features--system-capabilities)
6. [Frontend UI & Interactive Views](#6-frontend-ui--interactive-views)
7. [Installation & Local Setup](#7-installation--local-setup)
8. [Running the Application](#8-running-the-application)
9. [Configuration & LLM Providers](#9-configuration--llm-providers)
10. [REST API Documentation](#10-rest-api-documentation)
11. [Automated Verification & Testing](#11-automated-verification--testing)
12. [Troubleshooting Guide](#12-troubleshooting-guide)

---

## 1. Executive Overview & Problem Statement

### The Problem
- **Information Silos**: Specifications live in Word documents, proposals in PDFs, sprint trackers in Excel/CSV, and immediate roadblock updates in chat logs or text notes.
- **Delivery Blindspots**: Overdue dependencies and schedule slips are buried across documents and missed until sprint reviews or milestone deadlines fail.
- **Hallucination Risk**: Standard generative AI often invents deadlines, team members, or feature status when summarizing project documents.

### The Solution
- **Multi-Format Ingestion**: Ingests PDF, DOCX, CSV, XLSX, TXT, MD, and JSON files with format validation and SHA-256 deduplication.
- **Grounded Semantic Retrieval (RAG)**: Uses dense semantic embeddings (`all-MiniLM-L6-v2`) in a persistent ChromaDB vector store.
- **Strict Grounding Guardrails**: The system strictly extracts from verbatim evidence in uploaded documents. If an attribute or assignee is not documented, it explicitly marks it as *"Not specified in source documents"* rather than guessing.
- **Zero-Cloud Requirement**: Works 100% offline using local extractive intelligence and local ONNX embeddings. Optional Google Gemini, OpenAI, or Ollama integrations are supported via configuration.

---

## 2. High-Level Architecture

```mermaid
flowchart TD
    subgraph Ingestion["1. Document Ingestion Subsystem"]
        F1["Project Proposal (PDF)"]
        F2["SRS Specification (DOCX)"]
        F3["Task Tracker (CSV / XLSX)"]
        F4["Meeting Notes (TXT / MD)"]
    end

    subgraph RAG["2. Grounded RAG Engine"]
        EXT["Multi-Format Extractor\n(PyMuPDF, docx, pandas, openpyxl)"]
        CHUNK["Sentence-Boundary Chunker\n(800 chars / 150 overlap)"]
        VEC["ChromaDB Vector Store\n(384-d Cosine Metric, Persistent)"]
    end

    subgraph Agents["3. Autonomous Multi-Agent Layer"]
        A1["Agent 1: Scope & Deliverables\n• Project Goals & Summary\n• In / Out / Unclear Scope\n• Milestones & Deliverables"]
        A2["Agent 2: Risk & Forecasting\n• Schedule Slippage & Bottlenecks\n• 0-100 Risk Score (Severity x Likelihood)\n• Proactive Mitigations"]
        A3["Agent 3: Blockers & Actions\n• Active Blockers with Severity\n• Action Items (Assignee, Due Date)\n• Pending Decisions"]
        ORCH["Agent Orchestrator\n• Concurrency & Fault Isolation\n• Disk Cache Persistence (data/agent_results)"]
    end

    subgraph Frontend["4. React 19 Frontend Dashboard"]
        V1["Dashboard & Health Overview"]
        V2["Documents & Ingestion Center"]
        V3["AI Project Analysis (3-Tab Agent UI)"]
        V4["Knowledge Base & Chunk Inspector"]
        V5["RAG Playground & Settings"]
    end

    Ingestion --> EXT --> CHUNK --> VEC
    VEC -->|Targeted Semantic Queries| A1
    VEC -->|Targeted Semantic Queries| A2
    VEC -->|Targeted Semantic Queries| A3
    A1 --> ORCH
    A2 --> ORCH
    A3 --> ORCH
    ORCH --> Frontend
```

---

## 3. Technology Stack & Architectural Justifications

| Technology | Layer | Why It Was Chosen |
|---|---|---|
| **FastAPI** | Backend Web Framework | Extremely fast Python web framework built on Starlette and Pydantic. Provides native async support, automatic interactive Swagger UI (`/docs`), and rigorous request/response type validation. |
| **Uvicorn** | ASGI Application Server | High-performance asynchronous server implementation for Python, enabling concurrent request handling and live code reloading during development. |
| **Pydantic v2 & Pydantic-Settings** | Data Modeling & Settings | Enforces strict schemas for agent outputs, query responses, and document metadata. Guarantees that agent JSON payloads strictly match expected contracts. Resolves paths reliably using validators. |
| **ChromaDB** | Vector Database | Serverless, zero-dependency persistent vector database that stores dense embeddings alongside metadata. Eliminates the operational overhead of running external cloud vector databases like Pinecone or Milvus. |
| **ONNX Runtime (`all-MiniLM-L6-v2`)** | Embedding Engine | Generates 384-dimensional dense semantic vector representations. Pre-packaged ONNX format executes locally in under 20ms per chunk without requiring PyTorch or external API keys. |
| **PyMuPDF (`fitz`)** | PDF Text Extraction | Significantly faster and more accurate than PyPDF2 or PDFMiner. Preserves exact page numbers, layout flow, and rejects encrypted or corrupted files gracefully. |
| **python-docx** | DOCX Extraction | Parses Microsoft Word XML directly to extract document structure, headings, bullet lists, and structured tables into clean text representations. |
| **Pandas & OpenPyXL** | CSV / Excel Ingestion | Converts tabular sprint trackers and project sheets into rich natural language statements (`Row N: task_id: T-01, owner: Aarav, status: Blocked...`), allowing dense vector retrieval to match semantic tasks. |
| **React 19 & TypeScript** | Frontend Framework | Delivers a responsive single-page application with end-to-end type safety shared between the API specifications and frontend interfaces. |
| **Tailwind CSS** | Styling System | Modern utility-first CSS framework enabling a sleek, consistent SaaS aesthetic with responsive layouts and minimal runtime footprint. |
| **Lucide React** | Icons | Comprehensive, lightweight SVG icon suite providing visual cues for file formats, risk badges, and execution states. |
| **Vite** | Frontend Build Tool | Instant Hot Module Replacement (HMR) during development and highly optimized production builds (`npm run build`). |

---

## 4. The Autonomous AI Agents in Detail

### Agent 1: Scope & Deliverable Extraction Agent
- **Source Module**: `backend/app/agents/scope_agent.py`
- **Role**: Synthesizes the project charter, executive summary, boundaries, milestones, and commitments.
- **Target Semantic Queries**:
  - `project objective main goal problem statement charter executive summary`
  - `project scope included features functional requirements system boundaries out of scope excluded`
  - `milestones deliverables schedule deadline target date completion timeline`
  - `team member responsibilities assigned owner role lead architect developer`
- **Output Schema (`ScopeOutput`)**:
  - `project_name` & `project_summary`: Executive-level project definition.
  - `goals`: Numbered, concrete project objectives with source citations.
  - `scope`: Strictly categorized into `included` (in-scope), `excluded` (explicit boundaries), and `unclear` (ambiguities requiring team clarification).
  - `milestones`: Milestone name, criteria, target deadline, and status.
  - `responsibilities`: Documented team members and assigned responsibilities. *Never invents team members.*
  - `deliverables`: Categorized deliverables (e.g., Backend, Frontend, Architecture) with source citations.
  - `missing_information`: Gaps in project charter documentation.

### Agent 2: Risk Detection & Delivery Forecasting Agent
- **Source Module**: `backend/app/agents/risk_agent.py`
- **Role**: Detects schedule slippages, dependency bottlenecks, technical hurdles, and calculates project risk scores.
- **Target Semantic Queries**:
  - `risk challenge delay blocker slip deadline overdue dependency bottleneck`
  - `schedule slippage critical path compliance security rate limit failure`
  - `resource constraints staffing delivery date feasibility warning`
- **Risk Scoring Methodology**:
  - Probability: `Low (1)`, `Medium (2)`, `High (3)`
  - Impact: `Low (1)`, `Medium (2)`, `High (3)`
  - Severity: Calculated as $Probability \times Impact$ mapped to `Low`, `Medium`, `High`, `Critical`.
  - Individual Risk Score: Normalized to a $0–100$ scale.
  - Overall Project Risk Score ($0–100$): Weighted calculation reflecting maximum risk severity and volume of unmitigated issues.
- **Output Schema (`RiskOutput`)**:
  - `overall_risk_score` ($0–100$) and `overall_risk_level` (`Low`, `Medium`, `High`, `Critical`).
  - `identified_risks`: Risk title, category, severity, risk score, verbatim evidence from source documents, related tasks, and proactive mitigations.
  - `dependency_gaps`: Unresolved architectural or third-party prerequisites (e.g., missing API credentials, unprovisioned environments).
  - `delivery_challenges`: Staffing, timeline constraints, or part-time availability warnings.
  - `forecasting_limitations`: Explicit statement that exact project completion dates cannot be fabricated without historical velocity/burn-down metrics.

### Agent 3: Blocker & Action Item Identification Agent
- **Source Module**: `backend/app/agents/blocker_agent.py`
- **Role**: Analyzes sprint updates, standup notes, and task trackers to extract immediate roadblocks and assigned next steps.
- **Target Semantic Queries**:
  - `action item action items todo next steps assignee deadline owner`
  - `blocker blocked pending decision unresolved issue approval waiting roadblock`
  - `meeting notes standup discussion task status in progress completed`
- **Output Schema (`BlockerOutput`)**:
  - `blockers`: Active roadblocks with severity (`Immediate`, `High`, `Medium`), impacted tasks, verbatim quotes, and source references.
  - `action_items`: Structured tasks with `action_id`, `task`, `assigned_to`, `deadline`, `status` (`Pending`, `In Progress`, `Completed`, `Blocked`, `Unassigned`), `priority` (`Low`, `Medium`, `High`, `Urgent`), and source document citations.
  - `pending_decisions`: Decisions awaiting stakeholder or team sign-off.
  - `unassigned_tasks`: Tasks without an owner that pose delivery risks.

### Agent Orchestrator & Fault Isolation
- **Source Module**: `backend/app/agents/orchestrator.py`
- **Capabilities**:
  - **Individual or Pipeline Execution**: Run any agent in isolation (`run_scope_agent`, `run_risk_agent`, `run_blocker_agent`) or execute all three concurrently (`run_all`).
  - **Fault Isolation**: If one agent encounters anomalous text, other agents complete normally. Errors are captured in an `errors` dictionary without crashing the system.
  - **Persistence & Caching**: Agent outputs are persisted to `data/agent_results/{project_id}_analysis.json`. UI reloads instantly retrieve cached results without re-running expensive vector sweeps unless `force_refresh=true` is requested.

---

## 5. Core Features & System Capabilities

1. **Document Management & Validation**:
   - Supported Formats: `.pdf`, `.docx`, `.doc`, `.csv`, `.xlsx`, `.xls`, `.txt`, `.md`, `.markdown`, `.json`, `.log`.
   - File size limits (default 25MB per file) and empty file rejection.
   - SHA-256 content hashing to detect duplicate uploads and prevent redundant vector bloat.
2. **Semantic Sentence-Boundary Chunking**:
   - Breaks text into 800-character chunks with 150-character overlap.
   - Preserves sentence integrity without mid-word cutting.
   - Tracks document ID, original filename, chunk index, page number, and source format.
3. **Conversational RAG Grounded Query**:
   - Direct Q&A against the knowledge base with similarity scoring.
   - Refuses ungrounded questions (anti-hallucination guardrail).
4. **Dual Execution Mode**:
   - **Offline Extractive Mode (Default)**: 100% offline, zero API keys required, deterministic extraction.
   - **Generative AI Mode (Configurable)**: Easily enable Google Gemini (`gemini-1.5-flash`), OpenAI (`gpt-4o-mini`), or local Ollama (`llama3.2`) via `.env`.

---

## 6. Frontend UI & Interactive Views

The frontend provides 7 dedicated navigation views:

1. **Dashboard View**: Project health scorecards, indexed document count, vector totals, and recent document activity.
2. **Documents View**: Drag-and-drop upload zone, processing status indicators, document chunk inspection modal, file download, and vector deletion.
3. **AI Project Analysis View**:
   - Controls to run individual agents or execute the full multi-agent suite.
   - **Tab 1 (Scope)**: Objectives, scope boundaries matrix (in-scope, out-of-scope, unclear), milestones timeline, and deliverables list.
   - **Tab 2 (Risk Analysis)**: Circular 0–100 risk gauge, color-coded risk cards with verbatim quotes, dependency gaps, and mitigations.
   - **Tab 3 (Blockers & Actions)**: Active blockers with severity chips, interactive action items table (with filters for status and priority), and pending decisions.
4. **Knowledge Base View**: Global chunk statistics, collection parameters, and document index breakdown.
5. **RAG Playground View**: Test custom queries against the vector store, inspect retrieved chunks, and examine similarity scores in real time.
6. **System Architecture View**: Interactive diagrams showing system topology, agent flow, and data lifecycles.
7. **Settings View**: Inspection of storage directories, disk space, vector parameters, and LLM provider connection status.

---

## 7. Installation & Local Setup

### Prerequisites
- **Python**: 3.10, 3.11, 3.12, 3.13, or 3.14
- **Node.js**: v18.0.0 or higher
- **npm**: v9.0.0 or higher

### Step 1: Clone and Navigate
```bash
cd "Ai Project Intelligence"
```

### Step 2: Environment Configuration
Copy the provided `.env.example` to `.env`:
```bash
cp .env.example .env
cp .env.example backend/.env
```

### Step 3: Backend Virtual Environment Setup
```bash
python3 -m venv backend/venv
source backend/venv/bin/activate
pip install -r <(cat << 'EOF'
fastapi>=0.115.0
uvicorn[standard]>=0.30.0
python-multipart>=0.0.12
pydantic>=2.9.0
pydantic-settings>=2.5.0
python-dotenv>=1.0.0
pymupdf>=1.24.0
python-docx>=1.1.0
pandas>=2.2.0
openpyxl>=3.1.0
numpy>=1.26.0
requests>=2.32.0
chromadb>=0.5.0
watchfiles>=1.0.0
EOF
)
```

### Step 4: Frontend Installation & Build
```bash
cd frontend
npm install
npm run build
cd ..
```

---

## 8. Running the Application

### Option A: One-Command Launcher (Recommended)
Use the included launcher script to run both servers concurrently:
```bash
chmod +x run_dev.sh
./run_dev.sh
```

### Option B: Manual Startup

**Terminal 1 — FastAPI Backend:**
```bash
cd backend
source venv/bin/activate
export PYTHONPATH="$(pwd)"
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

**Terminal 2 — Vite React Frontend:**
```bash
cd frontend
npm run dev -- --host 0.0.0.0 --port 5173
```

### Active Application Endpoints
- **Frontend Web UI**: [http://localhost:5173](http://localhost:5173)
- **Backend API & Integrated SPA**: [http://localhost:8000](http://localhost:8000)
- **Interactive Swagger Documentation**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Alternative ReDoc API Docs**: [http://localhost:8000/redoc](http://localhost:8000/redoc)

---

## 9. Configuration & LLM Providers

The platform operates in **Local Extractive Mode** by default. To connect an external LLM for generative synthesis, edit `.env`:

### Google Gemini API
```env
LLM_PROVIDER="gemini"
GEMINI_API_KEY="AIzaSyYourGeminiApiKeyHere"
GEMINI_MODEL="gemini-1.5-flash"
```

### OpenAI API
```env
LLM_PROVIDER="openai"
OPENAI_API_KEY="sk-proj-YourOpenAIApiKeyHere"
OPENAI_MODEL="gpt-4o-mini"
```

### Ollama (Local Daemon)
```env
LLM_PROVIDER="ollama"
OLLAMA_BASE_URL="http://localhost:11434"
OLLAMA_MODEL="llama3.2"
```

---

## 10. REST API Documentation

### Multi-Agent Analysis Endpoints
| HTTP | Path | Description |
|---|---|---|
| `POST` | `/api/agents/scope/analyze` | Executes Agent 1 (Scope & Deliverables) |
| `POST` | `/api/agents/risk/analyze` | Executes Agent 2 (Risk Detection & Forecasting) |
| `POST` | `/api/agents/blockers/analyze` | Executes Agent 3 (Blocker & Action Items) |
| `POST` | `/api/agents/analyze-all` | Executes the complete multi-agent pipeline concurrently |
| `GET` | `/api/agents/results/{project_id}` | Retrieves persisted multi-agent analysis results |
| `GET` | `/api/agents/status/{project_id}` | Retrieves execution readiness and timestamps |
| `GET` | `/api/agents/specifications` | Retrieves blueprints and schemas for all active agents |

### Document & RAG Endpoints
| HTTP | Path | Description |
|---|---|---|
| `POST` | `/api/documents/upload` | Upload and process multiple project files |
| `GET` | `/api/documents` | List all ingested documents with metadata |
| `GET` | `/api/documents/{doc_id}` | Retrieve document chunks and inspection details |
| `DELETE` | `/api/documents/{doc_id}` | Delete document and purge vector embeddings from ChromaDB |
| `GET` | `/api/documents/{doc_id}/download` | Download original uploaded document file |
| `POST` | `/api/rag/query` | Perform grounded conversational RAG query |
| `GET` | `/api/rag/stats` | Real-time vector store statistics |

### System & Health Endpoints
| HTTP | Path | Description |
|---|---|---|
| `GET` | `/api/system/health` | Comprehensive diagnostics (disk, vectors, LLM status) |
| `GET` | `/api/system/config` | Public configuration parameters |

---

## 11. Automated Verification & Testing

The project includes automated end-to-end test suites verifying document ingestion, vector retrieval, hallucination guardrails, and all three agents:

### Run Milestone 1 Suite (Ingestion & RAG)
```bash
PYTHONPATH=backend backend/venv/bin/python tests/test_milestone1.py
```
*Validates PDF, DOCX, CSV, XLSX, and TXT parsing, empty file handling, corrupted file safety, RAG semantic search, and hallucination rejection.*

### Run Milestone 2 Suite (Autonomous Multi-Agents)
```bash
PYTHONPATH=backend backend/venv/bin/python tests/test_milestone2.py
```
*Validates Scope Agent extraction, Risk Agent scoring (0–100), Blocker Agent action item mapping, Orchestrator execution latency, and zero-document fault tolerance.*

---

## 12. Troubleshooting Guide

### 1. `500 Internal Server Error. Backend server not reachable at http://127.0.0.1:8000`
- **Cause**: The frontend was making requests through Vite's dev proxy which threw `EPERM` when connecting to localhost, or the backend was not running.
- **Fix**: The frontend client ([frontend/src/api/client.ts](frontend/src/api/client.ts)) is configured to connect directly to `http://localhost:8000/api` with automatic retry fallback. Ensure the backend is running (`./run_dev.sh`).

### 2. `Database error: (code: 14) unable to open database file`
- **Cause**: Occurred when `CHROMA_PERSIST_DIR` was resolved as a relative path (`data/chroma_db`) while running from the `backend/` directory.
- **Fix**: [backend/app/config.py](backend/app/config.py) enforces absolute paths relative to the project root for all storage settings using Pydantic field validators.

### 3. Port `8000` or `5173` Already in Use
Kill any orphaned processes and restart:
```bash
lsof -tiTCP:8000,5173 -sTCP:LISTEN | xargs kill -9
./run_dev.sh
```

---

## License & Attribution
Developed for intelligent project management, automated delivery risk analysis, and engineering decision support. Built with FastAPI, ChromaDB, React, and Tailwind CSS.
