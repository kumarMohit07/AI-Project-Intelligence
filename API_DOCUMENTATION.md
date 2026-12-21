# REST API Documentation (Milestones 1, 2, 3 & 4)

Base URL: `http://localhost:8000/api`

---

## 1. Projects, Workspaces & Health Scoring

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/projects` | List all project workspaces with document counts, chunk counts, and health summary. |
| `POST` | `/api/projects` | Create a new isolated project workspace (`{ "name": "...", "description": "..." }`). |
| `GET` | `/api/projects/{project_id}` | Retrieve workspace metadata. |
| `DELETE` | `/api/projects/{project_id}` | Delete a custom workspace (cannot delete `"default"`). |
| `GET` | `/api/projects/{project_id}/health` | Retrieve computed Project Health Score (`0–100` or `Unavailable`) and dimension breakdowns. |
| `POST` | `/api/projects/{project_id}/health/recalculate` | Recalculate project health with optional custom `{ "weights": { "scope_clarity": 0.4, "timeline_health": 0.35, "blocker_health": 0.25 } }` and append snapshot to history. |
| `GET` | `/api/projects/{project_id}/health/history` | Retrieve historical health snapshots for trend tracking. |
| `GET` | `/api/projects/portfolio/health` | Aggregate health score across all evaluated workspaces. |

---

## 2. Documentation Center (Agent 4 & CRUD)

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/documentation/generate` | Generate all or selective documentation types (`user_stories`, `risk_register`, `action_items`, `all`) while preserving manual edits unless `overwrite_manual=true`. |
| `GET` | `/api/documentation/summary?project_id=default` | Counts of stories, risks, action items, manual edits, and generation timestamps. |
| `GET` | `/api/documentation/bundle?project_id=default` | Full `DocumentationBundle` payload including missing documentation gaps and sources. |
| `GET` | `/api/documentation/user-stories?project_id=default` | List/filter User Stories (`search`, `priority`, `status`). |
| `PUT` | `/api/documentation/user-stories/{story_id}?project_id=default` | Edit a user story (sets `manually_edited=true`). |
| `DELETE` | `/api/documentation/user-stories/{story_id}?project_id=default` | Delete a user story. |
| `GET` | `/api/documentation/risk-register?project_id=default` | List/filter Risk Register entries (`search`, `category`, `severity`, `origin_type`). |
| `PUT` | `/api/documentation/risk-register/{risk_id}?project_id=default` | Edit a risk register entry. |
| `DELETE` | `/api/documentation/risk-register/{risk_id}?project_id=default` | Delete a risk register entry. |
| `GET` | `/api/documentation/action-items?project_id=default` | List/filter Action Items (`search`, `status`, `priority`). |
| `PUT` | `/api/documentation/action-items/{action_id}?project_id=default` | Edit an action item. |
| `DELETE` | `/api/documentation/action-items/{action_id}?project_id=default` | Delete an action item. |
| `GET` | `/api/documentation/export/csv?project_id=default&doc_type=all` | Download CSV export. |
| `GET` | `/api/documentation/export/pdf?project_id=default&doc_type=all` | Download formatted PDF report. |

---

## 3. Conversational Project Intelligence Assistant

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/assistant/chat` | Send a question (`project_id`, `question`, `top_k`, `similarity_threshold`, `document_ids`, `regenerate`) and receive grounded findings, advisory recommendations, and evidence cards. |
| `GET` | `/api/assistant/history?project_id=default` | Retrieve persisted chat history for the workspace. |
| `DELETE` | `/api/assistant/history?project_id=default` | Clear workspace chat history. |

---

## 4. Multi-Agent Pipeline & Monitoring

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/agents/analyze-all` | Run all 4 agents (Scope, Risk, Blockers, Documentation) + Project Health recalculation. |
| `POST` | `/api/agents/scope/analyze` | Run Agent 1 independently. |
| `POST` | `/api/agents/risk/analyze` | Run Agent 2 independently. |
| `POST` | `/api/agents/blockers/analyze` | Run Agent 3 independently. |
| `POST` | `/api/agents/{agent_id}/run` | Run or retry any agent (`agent-01-scope`, `agent-02-risk`, `agent-03-blockers`, `agent-04-documentation`). |
| `GET` | `/api/agents/status?project_id=default` | Operational status (`Idle`/`Running`/`Completed`/`Failed`), durations, processed docs, and run history for all 4 agents. |
| `GET` | `/api/agents/status/{project_id}` | Combined pipeline readiness status, `kb_last_updated_at`, `is_stale` freshness flag, and per-agent telemetry. |
| `GET` | `/api/agents/results/{project_id}` | Retrieve persisted combined multi-agent outputs. |
| `GET` | `/api/agents/specifications` | Retrieve formal specifications for all 4 agents. |

---

## 5. Documents, Incremental Versioning, RAG & Diagnostics (M1 + M4)

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/documents/upload` | Incremental multipart upload (`files`, `project_id`, `auto_refresh=true`) with SHA-256 duplicate skip (`skipped_duplicates`), modified-file versioning (`updated_versions`), transactional indexing, and optional 4-agent/health auto-refresh. |
| `POST` | `/api/documents/{doc_id}/retry` | Retry failed document extraction, chunking, and vector indexing cleanly without duplicates (`auto_refresh=true`). |
| `GET` | `/api/documents?project_id=default&include_archived=false` | List active workspace documents (set `include_archived=true` to inspect superseded versions). |
| `GET` | `/api/documents/{doc_id}` | Inspect document metadata, version fields, and text chunks. |
| `DELETE` | `/api/documents/{doc_id}` | Delete document, archived predecessor versions, ChromaDB vectors, and workspace caches when empty. |
| `GET` | `/api/documents/{doc_id}/download` | Download raw uploaded file. |
| `POST` | `/api/rag/query` | Milestone 1 direct RAG query endpoint. |
| `GET` | `/api/rag/stats?project_id=default` | Knowledge base chunk, document count, `last_kb_updated_at`, and archived version count. |
| `POST` | `/api/rag/search-chunks` | Raw vector similarity search endpoint. |
| `GET` | `/api/system/health` | System, disk, ChromaDB, and LLM provider health check. |
| `GET` | `/api/system/config` | Public configuration metadata. |
