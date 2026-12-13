# AI Project Intelligence & Risk Advisor

[![Milestones](https://img.shields.io/badge/Milestones-1%2C%202%20%26%203%20Completed-brightgreen.svg)]()
[![Backend](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Python%203-blue.svg)]()
[![Frontend](https://img.shields.io/badge/Frontend-React%2019%20%7C%20TypeScript%20%7C%20Tailwind%20CSS-61dafb.svg)]()
[![Vector Store](https://img.shields.io/badge/Vector%20Store-ChromaDB%20Persistent-red.svg)]()
[![Multi-Agent](https://img.shields.io/badge/Multi--Agent-4%20Cooperative%20Agents-purple.svg)]()
[![Embeddings](https://img.shields.io/badge/Embeddings-all--MiniLM--L6--v2%20(ONNX)-orange.svg)]()

**AI Project Intelligence & Risk Advisor** is an end-to-end project management intelligence and delivery risk advisory platform. Engineering teams, project leads, and student software teams frequently have project knowledge scattered across multiple disconnected documents—**Project Charters (PDF), SRS Specifications (DOCX), Task Trackers (CSV/XLSX), and Standup Meeting Notes (TXT/MD)**. 

This platform ingests these heterogeneous files into workspace-isolated stores, chunks and indexes them into a persistent vector database, and runs a **4-Agent RAG Architecture** alongside a **Deterministic Project Health Scoring Module** and a **Conversational Project Intelligence Assistant** to synthesize scope, forecast delivery risks, extract blockers/action items, generate project documentation (User Stories, Risk Register, Action Items), and answer document-grounded project questions with zero hallucinations.

---

## Table of Contents

1. [Executive Overview & Problem Statement](#1-executive-overview--problem-statement)
2. [High-Level Architecture & Folder Structure](#2-high-level-architecture--folder-structure)
3. [Technology Stack & Architectural Justifications](#3-technology-stack--architectural-justifications)
4. [Multi-Agent Architecture & Intelligence Modules](#4-multi-agent-architecture--intelligence-modules)
   - [Agent 1: Scope & Deliverable Extraction Agent](#agent-1-scope--deliverable-extraction-agent)
   - [Agent 2: Risk Detection & Delivery Forecasting Agent](#agent-2-risk-detection--delivery-forecasting-agent)
   - [Agent 3: Blocker & Action Item Identification Agent](#agent-3-blocker--action-item-identification-agent)
   - [Agent 4: Documentation Generation Agent](#agent-4-documentation-generation-agent)
   - [Intelligence Module: Dynamic Project Health Scoring](#intelligence-module-dynamic-project-health-scoring)
   - [RAG Assistant: Conversational Project Intelligence Assistant](#rag-assistant-conversational-project-intelligence-assistant)
   - [Agent Orchestrator, Execution Telemetry & Fault Isolation](#agent-orchestrator-execution-telemetry--fault-isolation)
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
- **Multi-Format Ingestion & Workspace Isolation**: Ingests PDF, DOCX, CSV, XLSX, TXT, MD, and JSON files with format validation, SHA-256 deduplication, and strict per-project workspace isolation (`default` and custom project workspaces).
- **Grounded Semantic Retrieval (RAG)**: Uses dense semantic embeddings (`all-MiniLM-L6-v2`) in a persistent ChromaDB vector store filtered by workspace document identifiers.
- **4-Agent Synthesis + Documentation Automation**: Coordinates four dedicated agents across Scope, Risk, Blockers, and Documentation Generation (User Stories, Risk Register, Action Items, Missing Documentation, and CSV/PDF export).
- **Dynamic Health & Conversational Intelligence**: Computes deterministic Project Health Scores across Scope Clarity, Timeline Risk, and Blocker Count, paired with a validated RAG Conversational Assistant with prompt-injection sanitization.
- **Strict Grounding Guardrails**: Extracts from verbatim evidence in uploaded documents. If an attribute, owner, or deadline is not documented, it explicitly marks it as *"Not specified"* rather than guessing.
- **Zero-Cloud Requirement**: Works 100% offline using local extractive intelligence and local ONNX embeddings. Optional Google Gemini, OpenAI, or Ollama integrations are supported via `.env`.

---

## 2. High-Level Architecture & Folder Structure

```mermaid
flowchart TD
    subgraph Ingestion["1. Document Ingestion Subsystem"]
        F1["Project Proposal (PDF)"]
        F2["SRS Specification (DOCX)"]
        F3["Task Tracker (CSV / XLSX)"]
        F4["Meeting Notes (TXT / MD)"]
    end

    subgraph RAG["2. Workspace-Isolated RAG Engine"]
        EXT["Multi-Format Extractor\n(PyMuPDF, python-docx, pandas, openpyxl)"]
        CHUNK["Sentence-Boundary Chunker\n(800 chars / 150 overlap)"]
        VEC["ChromaDB Vector Store\n(384-d Cosine Metric, Project-Scoped)"]
    end

    subgraph Agents["3. Multi-Agent Layer (4 AI Agents)"]
        A1["Agent 1: Scope & Deliverables"]
        A2["Agent 2: Risk & Forecasting"]
        A3["Agent 3: Blockers & Actions"]
        A4["Agent 4: Documentation Generation\n• User Stories, Risk Register, Action Items"]
        ORCH["Agent Orchestrator & Execution Logger\n• Fault Isolation & Telemetry Logs"]
    end

    subgraph Modules["4. Intelligence Modules (Non-Agent Subsystems)"]
        HS["Project Health Scoring Module\n• Scope (40%) + Timeline (35%) + Blockers (25%)\n• Trend History & Portfolio Aggregation"]
        CHAT["Conversational Project Intelligence Assistant\n• RAG Q&A + Follow-up Resolution\n• Injection Defense & Source Citations"]
    end

    subgraph Frontend["5. React 19 Frontend Dashboard"]
        V1["Executive Overview & Workspaces"]
        V2["Documents & Ingestion Center"]
        V3["AI Analysis (4-Tab Agent & Docs UI)"]
        V4["Project Health & Intelligence Assistant"]
        V5["Agent Management & Settings"]
    end

    Ingestion --> EXT --> CHUNK --> VEC
    VEC --> A1 & A2 & A3 & A4
    A1 & A2 & A3 --> A4
    A1 & A2 & A3 & A4 --> ORCH
    A1 & A2 & A3 --> HS
    VEC --> CHAT
    ORCH --> Frontend
    HS --> Frontend
    CHAT --> Frontend
```

### Project Folder Structure

```text
Ai Project Intelligence/
├── backend/
│   └── app/
│       ├── agents/
│       │   ├── base_agent.py            # Shared agent retrieval, LLM invocation & grounding base
│       │   ├── scope_agent.py           # Agent 1: Scope & Deliverable Extraction Agent
│       │   ├── risk_agent.py            # Agent 2: Risk Detection & Delivery Forecasting Agent
│       │   ├── blocker_agent.py         # Agent 3: Blocker & Action Item Identification Agent
│       │   ├── documentation_agent.py   # Agent 4: Documentation Generation Agent (M3)
│       │   ├── orchestrator.py          # 4-agent orchestration, health trigger & run telemetry logs
│       │   └── schemas.py               # Structured Pydantic contracts for Agent 1–3 outputs
│       ├── api/endpoints/
│       │   ├── documents.py             # Ingestion, inspection, download & deletion endpoints
│       │   ├── rag.py                   # Vector stats, chunk search & M1 RAG query endpoints
│       │   ├── agents.py                # 4-agent triggers, per-agent run/retry & status telemetry
│       │   ├── projects.py              # Workspaces CRUD, Project Health & portfolio endpoints (M3)
│       │   ├── documentation.py         # Documentation generation, CRUD & CSV/PDF exports (M3)
│       │   ├── assistant.py             # Conversational RAG Assistant chat & history endpoints (M3)
│       │   └── system.py                # Health diagnostics & public config endpoints
│       ├── models/
│       │   ├── document.py, rag.py, agents.py
│       │   └── milestone3.py            # Schemas for Projects, Docs, Health & Assistant (M3)
│       ├── services/
│       │   ├── extractor.py, chunker.py, vector_store.py, document_manager.py, rag_service.py, llm_service.py
│       │   ├── project_service.py       # Workspace registry & metadata persistence (M3)
│       │   ├── documentation_service.py # Documentation persistence, manual-edit guard & CSV/PDF export (M3)
│       │   ├── health_scoring_service.py# Deterministic 3-dimension scoring & trend snapshots (M3)
│       │   └── conversational_service.py# Project-isolated RAG Q&A & injection defense (M3)
│       ├── config.py                    # Absolute storage paths, RAG parameters & LLM provider settings
│       └── main.py                      # FastAPI application, routers & built SPA serving
├── frontend/src/
│   ├── api/client.ts                    # Typed API client for all M1/M2/M3 endpoints
│   ├── types/index.ts                   # Shared TypeScript interfaces
│   └── components/
│       ├── layout/                      # Header (workspace switcher) & Sidebar navigation
│       ├── dashboard/DashboardView.tsx  # Executive Overview + AI Analysis quick-launch cards
│       ├── workspaces/WorkspacesView.tsx# Isolated project workspaces & portfolio health
│       ├── documents/DocumentsView.tsx  # Multi-file upload, chunk modal & deletion
│       ├── analysis/ProjectAnalysisView.tsx        # Unified 4-tab AI Analysis suite
│       ├── documentation/DocumentationCenterView.tsx# User Stories, Risk Register & Action Items tab
│       ├── health/ProjectHealthView.tsx            # Health gauge, dimension weights & trend chart
│       ├── assistant/IntelligenceAssistantView.tsx # RAG chat UI, evidence cards & history
│       ├── architecture/SystemArchitectureView.tsx # Agent Management telemetry, logs & diagrams
│       └── settings/SettingsView.tsx               # Storage & provider configuration status
├── tests/
│   ├── test_milestone1.py               # Ingestion, chunking, ChromaDB & RAG retrieval tests
│   ├── test_milestone2.py               # Agents 1–3, scoring & orchestrator caching tests
│   └── test_milestone3.py               # Agent 4, Health Scoring & 20-Q Assistant validation suite
├── data/                                # Gitignored runtime persistence (uploads, chroma_db, projects, health, docs, logs)
├── API_DOCUMENTATION.md
├── MILESTONE_3_IMPLEMENTATION.md
├── MILESTONE_3_TEST_REPORT.md
├── SYSTEM_ARCHITECTURE.md
└── run_dev.sh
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
| **PyMuPDF (`fitz`)** | PDF Extraction & Export | Fast, accurate PDF text extraction with exact page preservation, and formatted PDF generation for Risk Registers, User Stories, and Action Item reports. |
| **python-docx** | DOCX Extraction | Parses Microsoft Word XML directly to extract document structure, headings, bullet lists, and structured tables into clean text representations. |
| **Pandas & OpenPyXL** | CSV / Excel Ingestion | Converts tabular sprint trackers and project sheets into rich natural language statements (`Row N: task_id: T-01, owner: Aarav, status: Blocked...`), allowing dense vector retrieval to match semantic tasks. |
| **Local JSON + ChromaDB** | Persistence Layer | Workspace-scoped JSON stores (`data/projects/`, `data/documentation/`, `data/health/`, `data/conversations/`, `data/agent_logs/`) paired with ChromaDB vector indexing (`data/chroma_db/`). |
| **React 19 & TypeScript** | Frontend Framework | Delivers a responsive single-page application with end-to-end type safety shared between the API specifications and frontend interfaces. |
| **Tailwind CSS** | Styling System | Modern utility-first CSS framework enabling a sleek, consistent SaaS aesthetic with responsive layouts and minimal runtime footprint. |
| **Lucide React** | Icons | Comprehensive, lightweight SVG icon suite providing visual cues for file formats, risk badges, and execution states. |
| **Vite** | Frontend Build Tool | Instant Hot Module Replacement (HMR) during development and highly optimized production builds (`npm run build`). |

---

## 4. Multi-Agent Architecture & Intelligence Modules

The platform separates responsibilities into **four dedicated AI agents** (Scope, Risk, Blockers, and Documentation Generation) and **two deterministic / RAG intelligence modules** (Dynamic Project Health Scoring and the Conversational Project Intelligence Assistant).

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

### Agent 4: Documentation Generation Agent
- **Source Module**: `backend/app/agents/documentation_agent.py` & `backend/app/services/documentation_service.py`
- **Role**: Combines ChromaDB RAG retrieval with outputs from Agents 1–3 to synthesize structured, editable project documentation with provenance tracking.
- **Capabilities**:
  - **User Stories (`US-01`...)**: Automatically generated from SRS requirements, proposals, and notes using standard `"As a [user role], I want [functionality], so that [business value]."` formatting, measurable acceptance criteria, priority, related module, dependencies, and `source_document` attribution.
  - **Risk Register**: Consolidates documented and predicted risks, reusing existing Risk Agent identifiers (`RISK-01`...) to avoid duplicates while distinguishing `Documented` vs `AI-Predicted` risks, owners, mitigations, and contingency plans.
  - **Structured Action Items**: Extracts tasks with assignee, priority, deadline, status, related blocker, and recommended next step without fabricating missing owners or dates (defaults missing fields to `"Not specified"`).
  - **Documentation Management & Protection**: Supports selective/batch generation, inline CRUD edits, `manually_edited` protection during regeneration (`overwrite_manual=false`), missing documentation warnings, and downloadable **CSV** and **PDF** exports.

### Intelligence Module: Dynamic Project Health Scoring
- **Classification**: Deterministic Scoring Module (not a separate autonomous AI agent).
- **Source Module**: `backend/app/services/health_scoring_service.py`
- **Weighted Formula (0–100)**:
  $$\text{Health Score} = (\text{Scope Clarity} \times 0.40) + (\text{Timeline Health} \times 0.35) + (\text{Blocker Health} \times 0.25)$$
- **Dimensions & Guardrails**:
  - **Scope Clarity (40%)**: Evaluates defined objectives, deliverables, documented owners, acceptance criteria, and ambiguous/missing requirements.
  - **Timeline Health (35%)**: Evaluates overdue tasks, critical blockers, sprint slippage, dependencies, and Risk Agent forecasts.
  - **Blocker Health (25%)**: Evaluates active/immediate blockers, pending decisions, and severity counts.
  - **Classifications**: `80–100` (**Healthy** — Green), `60–79` (**At Risk** — Amber), `0–59` (**Critical** — Red).
  - **Missing-Evidence Handling**: Workspaces with zero documents explicitly report `Unavailable` (`overall_score = null`, provisional) instead of fabricating a healthy baseline. Partial evidence caps scores as provisional and records contributing factors, actionable recommendations, custom-weight recalculations, historical trend snapshots (`data/health/{project_id}_health_history.json`), and portfolio-level aggregation.

### RAG Assistant: Conversational Project Intelligence Assistant
- **Classification**: Project-Isolated RAG Assistant (not an autonomous pipeline agent).
- **Source Module**: `backend/app/services/conversational_service.py`
- **RAG Workflow**: `User Question` → `Query Processing & Follow-up Context Resolution` → `all-MiniLM-L6-v2 Query Embedding` → `ChromaDB Retrieval (Scoped to Workspace document_ids)` → `Prompt Injection Sanitization` → `Grounded Synthesis` → `Source Attribution & Evidence Cards`.
- **Capabilities & Safeguards**:
  - Separates **Factual Findings** (from documents and verified agent/health analytics) from **Advisory Recommendations**.
  - Enforces cross-project isolation so documents from one workspace never leak into another.
  - Neutralizes indirect prompt injection patterns embedded inside uploaded files and returns `"I could not find sufficient information in the uploaded project documents to answer this question accurately."` when supporting context is unavailable.
  - Persists workspace chat history (`data/conversations/{project_id}_history.json`) and supports copy, regenerate, clear history, and expandable source evidence cards.
- **Documentation & Reports**: See [MILESTONE_3_IMPLEMENTATION.md](MILESTONE_3_IMPLEMENTATION.md), [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md), [API_DOCUMENTATION.md](API_DOCUMENTATION.md), and [MILESTONE_3_TEST_REPORT.md](MILESTONE_3_TEST_REPORT.md).

### Agent Orchestrator, Execution Telemetry & Fault Isolation
- **Source Module**: `backend/app/agents/orchestrator.py`
- **Capabilities**:
  - **Individual or 4-Agent Pipeline Execution**: Run individual agents (`agent-01-scope`, `agent-02-risk`, `agent-03-blockers`, `agent-04-documentation`) or execute the full pipeline (`run_all`), automatically updating Documentation bundles and recalculating Project Health.
  - **Fault Isolation**: If one agent encounters anomalous text, other agents complete normally and errors are captured in an `errors` dictionary and execution logs.
  - **Persistence & Execution Logs**: Caches agent outputs in `data/agent_results/{project_id}_analysis.json` and records real execution states (`Idle`, `Running`, `Completed`, `Failed`, `Waiting`), start/end timestamps, durations, processed documents, and generated item counts in `data/agent_logs/{project_id}_logs.json`.

---

## 5. Core Features & System Capabilities

1. **Document Management & Multi-Workspace Isolation**:
   - Supported Formats: `.pdf`, `.docx`, `.doc`, `.csv`, `.xlsx`, `.xls`, `.txt`, `.md`, `.markdown`, `.json`, `.log`.
   - File size limits (default 25MB per file), empty file rejection, and SHA-256 content hashing for deduplication.
   - Workspace scoping (`default` and custom project workspaces) keeping documents, vector lookups, agent runs, documentation, health scores, and chat history isolated per project.
2. **Semantic Sentence-Boundary Chunking**:
   - Breaks text into 800-character chunks with 150-character overlap while preserving sentence integrity.
   - Tracks document ID, workspace `project_id`, original filename, chunk index, page number, and source format.
3. **Automated Documentation Center & Exports**:
   - Generates editable User Stories, Risk Register entries, Action Items, and Missing Documentation insights across all workspace files.
   - Protects manually edited items during regeneration and exports structured reports to **CSV** and **PDF**.
4. **Dynamic Project Health Scoring**:
   - Calculates normalized 0–100 health scores across **Scope Clarity**, **Timeline Health**, and **Blocker Health** with configurable weights, factor explanations, trend history, and explicit `Unavailable` states when evidence is missing.
5. **Conversational Project Intelligence Assistant (RAG)**:
   - Grounded Q&A with similarity scoring, follow-up resolution, separated Factual Findings vs Advisory Recommendations, indirect prompt-injection sanitization, and insufficient-context refusal.
6. **Dual Execution Mode**:
   - **Offline Extractive Mode (Default)**: 100% offline, zero API keys required, deterministic extraction.
   - **Generative AI Mode (Configurable)**: Optionally connect Google Gemini (`gemini-1.5-flash`), OpenAI (`gpt-4o-mini`), or local Ollama (`llama3.2`) via `.env`.

---

## 6. Frontend UI & Interactive Views

The frontend provides 8 dedicated navigation views matching the sidebar:

1. **Executive Overview** (`DashboardView.tsx`): KPI cards (`Project Health`, `High-Priority Risks`, `Active Blockers`, `Generated Docs`), direct **AI Analysis** quick-launch cards linking to all 4 agent modules, Knowledge Base coverage, and Workspace Documents table.
2. **Workspaces** (`WorkspacesView.tsx`): Create, switch, and delete isolated project workspaces with portfolio-level aggregated health summary.
3. **Documents** (`DocumentsView.tsx`): Drag-and-drop multi-file upload zone, processing status indicators, document chunk inspection modal, file download, and vector deletion.
4. **AI Analysis** (`ProjectAnalysisView.tsx` — Unified 4-Tab Suite):
   - Controls to run individual agents or execute the complete 4-agent pipeline across all uploaded workspace documents.
   - **Tab 1 (`1. Scope & Deliverables`)**: Objectives, scope boundaries matrix (in-scope, out-of-scope, unclear), milestones timeline, and deliverables list.
   - **Tab 2 (`2. Risk & Forecasting`)**: Circular 0–100 risk gauge, color-coded risk cards with verbatim evidence, dependency gaps, and mitigations.
   - **Tab 3 (`3. Blockers & Actions`)**: Active blockers with severity chips, filterable action items table, and pending decisions.
   - **Tab 4 (`4. Documentation Generation`)** (`DocumentationCenterView.tsx`): Searchable/filterable User Stories, Risk Register, and Action Items tabs with inline editing, manual-edit lock badges, regeneration, and CSV/PDF export.
5. **Project Health** (`ProjectHealthView.tsx`): Overall score gauge, dimension breakdowns (Scope Clarity, Timeline Health, Blocker Health), configurable weight sliders, contributing factors, recommendations, and historical score trend snapshots.
6. **Intelligence Assistant** (`IntelligenceAssistantView.tsx`): Workspace-scoped conversational RAG interface with suggested prompts, markdown responses, factual vs advisory sections, expandable source evidence cards, copy, regenerate, and clear conversation controls.
7. **Agent Management** (`SystemArchitectureView.tsx`): Real-time execution statuses (`Idle`, `Running`, `Completed`, `Failed`, `Waiting`), execution durations, processed document counts, run logs, individual Run/Retry actions, and architecture diagrams.
8. **Settings** (`SettingsView.tsx`): Inspection of storage directories, disk space, vector parameters, and LLM provider connection status.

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
Create a `.env` file in the project root (and optionally `backend/.env` when running commands directly inside `backend/`) using the supported configuration keys in [backend/app/config.py](backend/app/config.py). By default (`LLM_PROVIDER="local"`), no API keys are required:
```env
APP_NAME="AI Project Intelligence & Risk Advisor"
ENVIRONMENT="development"
HOST="0.0.0.0"
PORT=8000
DEBUG=true
LLM_PROVIDER="local"
```
*(Optional: add `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `OLLAMA_BASE_URL` when switching `LLM_PROVIDER`; see [Section 9](#9-configuration--llm-providers).)*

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

*(See [API_DOCUMENTATION.md](API_DOCUMENTATION.md) for request/response schemas and query parameters.)*

### Workspaces & Project Health Endpoints
| HTTP | Path | Description |
|---|---|---|
| `GET` | `/api/projects` | List all isolated project workspaces with summary stats and health scores |
| `POST` | `/api/projects` | Create a new isolated project workspace |
| `GET` | `/api/projects/{project_id}` | Retrieve workspace metadata |
| `DELETE` | `/api/projects/{project_id}` | Delete a custom workspace |
| `GET` | `/api/projects/{project_id}/health` | Retrieve computed Project Health Score (`0–100` or `Unavailable`) and dimension breakdowns |
| `POST` | `/api/projects/{project_id}/health/recalculate` | Recalculate Project Health with optional custom weights and append historical snapshot |
| `GET` | `/api/projects/{project_id}/health/history` | Retrieve historical health snapshots for trend tracking |
| `GET` | `/api/projects/portfolio/health` | Aggregate health summary across evaluated workspaces |

### Documentation Generation & Export Endpoints (Agent 4)
| HTTP | Path | Description |
|---|---|---|
| `POST` | `/api/documentation/generate` | Generate all or selective documentation types while optionally preserving manual edits |
| `GET` | `/api/documentation/summary` | Retrieve counts of user stories, risk register entries, action items, and timestamps |
| `GET` | `/api/documentation/bundle` | Retrieve complete generated documentation bundle and missing documentation alerts |
| `GET` | `/api/documentation/user-stories` | List/filter generated User Stories (`project_id`, `search`, `priority`, `status`) |
| `PUT` / `DELETE` | `/api/documentation/user-stories/{story_id}` | Update (marks `manually_edited=true`) or delete a User Story |
| `GET` | `/api/documentation/risk-register` | List/filter Risk Register items (`project_id`, `search`, `category`, `severity`, `origin_type`) |
| `PUT` / `DELETE` | `/api/documentation/risk-register/{risk_id}` | Update or delete a Risk Register entry |
| `GET` | `/api/documentation/action-items` | List/filter structured Action Items (`project_id`, `search`, `status`, `priority`) |
| `PUT` / `DELETE` | `/api/documentation/action-items/{action_id}` | Update or delete an Action Item |
| `GET` | `/api/documentation/export/csv` | Export generated documentation bundle or tab as CSV |
| `GET` | `/api/documentation/export/pdf` | Export formatted PDF report via PyMuPDF |

### Conversational Project Intelligence Assistant Endpoints
| HTTP | Path | Description |
|---|---|---|
| `POST` | `/api/assistant/chat` | Send a workspace-scoped question (`project_id`, `question`, `regenerate`, retrieval tuning) and receive factual findings, recommendations, and evidence cards |
| `GET` | `/api/assistant/history` | Retrieve persisted chat conversation history for a workspace |
| `DELETE` | `/api/assistant/history` | Clear persisted workspace chat history |

### Multi-Agent Analysis & Monitoring Endpoints
| HTTP | Path | Description |
|---|---|---|
| `POST` | `/api/agents/scope/analyze` | Executes Agent 1 (Scope & Deliverables) |
| `POST` | `/api/agents/risk/analyze` | Executes Agent 2 (Risk Detection & Forecasting) |
| `POST` | `/api/agents/blockers/analyze` | Executes Agent 3 (Blocker & Action Items) |
| `POST` | `/api/agents/analyze-all` | Executes all 4 agents (Scope, Risk, Blockers, Documentation) and triggers health recalculation |
| `POST` | `/api/agents/{agent_id}/run` | Run or retry any specific agent (`agent-01-scope` .. `agent-04-documentation`) |
| `GET` | `/api/agents/status` | Retrieves real execution states, durations, document counts, and run history logs |
| `GET` | `/api/agents/status/{project_id}` | Retrieves workspace-specific pipeline readiness and agent telemetry |
| `GET` | `/api/agents/results/{project_id}` | Retrieves persisted combined multi-agent analysis results |
| `GET` | `/api/agents/specifications` | Retrieves blueprints and schemas for all 4 active agents |

### Document & RAG Endpoints
| HTTP | Path | Description |
|---|---|---|
| `POST` | `/api/documents/upload` | Upload and process multiple project files into a target `project_id` |
| `GET` | `/api/documents` | List ingested documents (optionally filtered by `project_id`) |
| `GET` | `/api/documents/{doc_id}` | Retrieve document chunks and inspection details |
| `DELETE` | `/api/documents/{doc_id}` | Delete document and purge vector embeddings from ChromaDB |
| `GET` | `/api/documents/{doc_id}/download` | Download original uploaded document file |
| `POST` | `/api/rag/query` | Perform grounded direct RAG query (Milestone 1) |
| `GET` | `/api/rag/stats` | Real-time workspace-scoped vector store statistics |
| `POST` | `/api/rag/search-chunks` | Raw vector similarity chunk search |

### System & Diagnostics Endpoints
| HTTP | Path | Description |
|---|---|---|
| `GET` | `/api/system/health` | Comprehensive diagnostics (disk, vectors, LLM status) |
| `GET` | `/api/system/config` | Public configuration parameters |

---

## 11. Automated Verification & Testing

The project includes automated test suites covering document ingestion, vector retrieval, hallucination guardrails, multi-agent pipelines, documentation generation, dynamic health scoring, and 20-question conversational assistant validation:

### Run Milestone 1 Suite (Ingestion & RAG)
```bash
PYTHONPATH=backend backend/venv/bin/python tests/test_milestone1.py
```
*Validates PDF, DOCX, CSV, XLSX, and TXT parsing, empty file handling, corrupted file safety, RAG semantic search, and hallucination rejection.*

### Run Milestone 2 Suite (Agents 1–3)
```bash
PYTHONPATH=backend backend/venv/bin/python tests/test_milestone2.py
```
*Validates Scope Agent extraction, Risk Agent scoring (0–100), Blocker Agent action item mapping, Orchestrator execution caching, and zero-document fault tolerance.*

### Run Milestone 3 Suite (Agent 4, Health Scoring & 20-Q RAG Assistant Validation)
```bash
PYTHONPATH=backend backend/venv/bin/python tests/test_milestone3.py
```
*Validates Agent 4 User Stories / Risk Register / Action Items CRUD & CSV/PDF export, Health Scoring dimensions & custom weights, Conversational Assistant 20-question accuracy benchmark, prompt injection defense, cross-project isolation, and E2E API workflows.*

Detailed verification outcomes are recorded in [MILESTONE_3_TEST_REPORT.md](MILESTONE_3_TEST_REPORT.md).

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
