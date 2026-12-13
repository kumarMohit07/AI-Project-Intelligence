# System Architecture Documentation (v3.0)

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["React 19 + TypeScript + Tailwind UI"]
        UI1["Executive Overview Dashboard"]
        UI2["Workspaces & Documents"]
        UI3["Scope, Risks & Blockers"]
        UI4["Documentation Center (CRUD & Export)"]
        UI5["Project Health & Trends"]
        UI6["Intelligence Assistant (RAG Chat)"]
        UI7["Agent Management & Telemetry"]
    end

    subgraph API["FastAPI REST API Layer (/api)"]
        R_DOC["/documents"]
        R_RAG["/rag"]
        R_AG["/agents"]
        R_PROJ["/projects & /health"]
        R_DOCS["/documentation"]
        R_CHAT["/assistant"]
    end

    subgraph Services["Core Intelligence & Storage Layer"]
        ORCH["Agent Orchestrator & Execution Logger"]
        DOC_SVC["Documentation Service (CSV / PDF Export)"]
        HLTH_SVC["Project Health Scoring Module"]
        CHAT_SVC["Conversational RAG Service"]
        DM["Document Manager (SHA-256 & Chunking)"]
        VS["ChromaDB Vector Store (384-d Cosine, ONNX MiniLM)"]
        LLM["LLM Service (Gemini / OpenAI / Ollama / Local)"]
    end

    subgraph Storage["Persistent Storage (data/)"]
        S1["uploads/ & metadata/"]
        S2["chroma_db/"]
        S3["projects/ & agent_results/"]
        S4["documentation/ & health/"]
        S5["conversations/ & agent_logs/"]
    end

    Client --> API
    R_DOC --> DM --> VS
    R_RAG --> CHAT_SVC
    R_AG --> ORCH
    R_PROJ --> HLTH_SVC
    R_DOCS --> DOC_SVC
    R_CHAT --> CHAT_SVC

    ORCH --> DOC_SVC
    ORCH --> HLTH_SVC
    ORCH --> VS
    ORCH --> LLM
    CHAT_SVC --> VS
    CHAT_SVC --> LLM

    DM --> S1
    VS --> S2
    ORCH --> S3
    ORCH --> S5
    DOC_SVC --> S4
    HLTH_SVC --> S4
    CHAT_SVC --> S5
```

---

## 2. Multi-Agent Execution Workflow

```mermaid
flowchart LR
    U["Uploaded Artifacts\n(PDF, DOCX, CSV, XLSX, TXT)"] --> ING["Text Extraction &\nSentence Chunking"]
    ING --> VDB["ChromaDB Vector Store\n(Scoped by Project ID)"]

    VDB --> A1["Agent 1:\nScope & Deliverables"]
    VDB --> A2["Agent 2:\nRisk & Forecasting"]
    VDB --> A3["Agent 3:\nBlockers & Action Items"]

    A1 --> A4["Agent 4:\nDocumentation Generation"]
    A2 --> A4
    A3 --> A4
    VDB --> A4

    A1 --> HS["Project Health Scoring\n(40% Scope / 35% Time / 25% Blockers)"]
    A2 --> HS
    A3 --> HS

    A4 --> PERSIST["Persist Documentation Bundle\n(Preserving Manual Edits)"]
    HS --> HIST["Persist Health Score &\nTrend History"]
    A1 & A2 & A3 & A4 --> LOGS["Execution Telemetry Logs"]
```

---

## 3. Conversational RAG Assistant Pipeline

```mermaid
flowchart TD
    Q["User Question + Active Project ID"] --> EXP["Query Processing &\nIntent/Follow-up Expansion"]
    EXP --> EMB["Query Embedding\n(all-MiniLM-L6-v2)"]
    EMB --> RET["ChromaDB Retrieval\n(Filtered Strictly to Project Docs)"]
    RET --> GATE{"Relevant Context or\nProject Analytics Found?"}
    GATE -- "No / Off-Topic / Empty KB" --> REFUSE["Return Insufficient Info Refusal\n(Zero Fabricated Sources)"]
    GATE -- "Yes" --> SEC["Sanitize Untrusted Document Chunks\n(Prompt Injection Guardrail)"]
    SEC --> CTX["Construct Grounded Context\n(Chunks + Health + Agent Summaries)"]
    CTX --> GEN["Response Generation\n(LLM or Deterministic QA Synthesizer)"]
    GEN --> OUT["Structured Markdown Output\n(Factual Findings + AI Recommendations + Evidence Cards)"]
    OUT --> HIST["Save to Workspace Chat History"]
```
