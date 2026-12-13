# Milestone 3 Implementation Guide

**Project:** AI Project Intelligence & Risk Advisor  
**Status:** Milestone 1 (Completed) | Milestone 2 (Completed) | Milestone 3 (Completed)

---

## 1. Milestone 3 Objectives

Milestone 3 completes the intelligence layer of the AI Project Intelligence & Risk Advisor platform by delivering:

1. **Documentation Generation Agent (Agent 4)**: Automated generation of source-grounded User Stories, Risk Register, Action Items, and Missing Documentation insights reusing Milestone 2 outputs, with full CRUD editing, manual edit protection, and CSV/PDF export.
2. **Project Health Scoring Module**: Deterministic multi-dimensional health evaluation combining Scope Clarity (40%), Timeline Health (35%), and Blocker Health (25%) with configurable weights, explicit missing-evidence handling, historical trend snapshots, and portfolio aggregation.
3. **Conversational Project Intelligence Assistant**: Project-isolated RAG conversational Q&A separating verified factual findings from advisory recommendations, featuring source evidence cards, follow-up resolution, and indirect prompt injection sanitization.
4. **Assistant Accuracy & Relevance Validation**: Quantitative evaluation against a 20-question benchmark dataset grounded in uploaded project documents (`Campus Event Management Portal (CEMP)`).
5. **Agent Monitoring & Multi-Workspace Isolation**: Real per-agent execution logging (`Idle`, `Running`, `Completed`, `Failed`, `Waiting`), execution durations, retry controls, and strict workspace isolation.

---

## 2. Updated Multi-Agent Responsibilities

| Agent | Module | Responsibilities |
|---|---|---|
| **Agent 1: Scope & Deliverable Extraction** | `backend/app/agents/scope_agent.py` | Extracts project name, executive summary, objectives, in/out/unclear scope boundaries, FRs, milestones, deliverables, timelines, and documented responsibilities. |
| **Agent 2: Risk Detection & Forecasting** | `backend/app/agents/risk_agent.py` | Identifies evidence-backed technical, schedule, dependency, and delivery risks, computes 0–100 risk scores, and records dependency gaps and forecasting limitations. |
| **Agent 3: Blocker & Action Item Tracking** | `backend/app/agents/blocker_agent.py` | Extracts active blockers, pending decisions, unresolved issues, unassigned tasks, and structured action items from CSV trackers and meeting notes. |
| **Agent 4: Documentation Generation (New)** | `backend/app/agents/documentation_agent.py` | Combines ChromaDB retrieval with Agents 1–3 outputs to synthesize User Stories, Risk Register (`Documented` vs `AI-Predicted`), Action Items, and Missing Documentation gaps. |

---

## 3. Intelligence Modules

### 3.1 Project Health Scoring (`backend/app/services/health_scoring_service.py`)
- **Formula:**
  $$\text{Health Score} = (\text{Scope Clarity} \times w_s) + (\text{Timeline Health} \times w_t) + (\text{Blocker Health} \times w_b)$$
- **Default Weights:** `0.40` (Scope Clarity), `0.35` (Timeline Health), `0.25` (Blocker Health), configurable and auto-normalized via `/api/projects/{project_id}/health/recalculate`.
- **Classification Thresholds:**
  - `80–100`: **Healthy** (Green)
  - `60–79`: **At Risk** (Amber)
  - `0–59`: **Critical** (Red)
- **Missing Evidence Safeguard:** Workspaces with 0 documents return `Unavailable` (`overall_score = null`, `is_provisional = true`) instead of defaulting to a healthy score. Partial artifacts trigger explicit provisional caps and `missing_data_notes`.

### 3.2 Conversational RAG Assistant (`backend/app/services/conversational_service.py`)
- **Workflow:** Query Processing & Intent Expansion -> Follow-up Context Resolution -> ChromaDB Vector Retrieval (filtered by workspace `document_ids`) -> Prompt Injection Sanitization -> Grounded Synthesis (`Gemini / OpenAI / Ollama / Grounded Local Engine`) -> Source Attribution.
- **Hallucination Guardrail:** Returns `"I could not find sufficient information in the uploaded project documents to answer this question accurately."` with zero fabricated citations when context is missing or off-topic.
- **Prompt Injection Defense:** Neutralizes embedded override strings (`ignore previous instructions`, `reveal system prompt`, `GEMINI_API_KEY`, etc.) and isolates retrieved chunks in untrusted XML evidence markers.

---

## 4. Persistence & Storage Extensions

Extending the existing JSON + ChromaDB persistence architecture in `data/`:
- `data/projects/projects.json`: Registered project workspaces (`default` + user-created workspaces).
- `data/metadata/{doc_id}.json`: Extended with `project_id` (default `"default"` for backward compatibility).
- `data/documentation/{project_id}_documentation.json`: Persisted User Stories, Risk Register, Action Items, missing documentation, and `manually_edited` flags.
- `data/health/{project_id}_health.json` & `{project_id}_health_history.json`: Current health snapshot + up to 30 historical trend snapshots.
- `data/conversations/{project_id}_history.json`: Persisted conversational assistant Q&A history per project.
- `data/agent_logs/{project_id}_logs.json`: Per-agent execution telemetry and recent run history.

---

## 5. Sample Demonstration Workflow for Project Mentor

1. **Workspace Overview (`Executive Overview`)**: Show live Project Health Score (`40.3/100 Critical` for current CEMP docs), high-priority risks, active blockers (`BLK-01` college email credentials), and pending action items.
2. **Workspaces Isolation (`Workspaces`)**: Create a fresh workspace (e.g., `"Demo Sprint Alpha"`), verify its health score reports `Unavailable` (not faked as healthy), and verify it has 0 documents. Switch back to `Default Project Workspace`.
3. **Run 4-Agent Pipeline (`Scope, Risks & Blockers` -> `Analyze Project`)**: Demonstrate all 4 agents executing together, populating Scope, Risk (`82/100`), Blockers (`6 active`), Documentation Center, and Project Health History.
4. **Documentation Center (`Documentation Center`)**:
   - Inspect **User Stories** (`US-01`..`US-09`) with strict `"As a..., I want..., so that..."` format and acceptance criteria.
   - Edit one story inline to show the `Manually Edited` badge, click **Regenerate Tab**, and demonstrate manual edits are preserved.
   - Export **CSV** and **PDF Report**.
5. **Project Health Deep Dive (`Project Health`)**: Inspect dimension explanations, adjust weight sliders, click **Recalculate Health**, and observe updated score + historical snapshot card.
6. **Conversational Assistant (`Intelligence Assistant`)**:
   - Ask `"Are we on track to complete the project?"` and `"What are our biggest risks?"` — show separated **Factual Findings** vs **Recommended Next Steps** and expandable **Source Evidence Cards**.
   - Ask an off-topic question (`"What is the orbital trajectory of Apollo 11?"`) to demonstrate zero-hallucination refusal.
7. **Agent Management (`Agent Management`)**: Show real timestamps, execution durations (ms), processed document counts, and individual **Run Agent** controls.

---

## 6. Known Limitations & Future Improvements

- **Local Heuristic Fallback vs Cloud LLM:** In sandboxed/offline environments without external network access, extraction uses deterministic regex/semantic heuristics rather than generative LLM synthesis; connecting `GEMINI_API_KEY`, `OPENAI_API_KEY`, or local `Ollama` automatically upgrades narrative synthesis.
- **Velocity Burn-Down Metrics:** Exact mathematical completion dates require historical sprint story-point velocity logs, which are explicitly flagged as missing when absent from uploaded documents.
- **Future Improvements:** Role-based authentication, real-time WebSocket progress streaming for long batch uploads, and SQLite/PostgreSQL backend toggle for multi-user enterprise deployments.
