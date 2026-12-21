# Milestone 4 Verification & End-to-End Test Report

**Project:** AI Project Intelligence & Risk Advisor  
**Test Environment:** macOS (Python 3.14, FastAPI, ChromaDB Persistent, ONNX `all-MiniLM-L6-v2`, React 19 / Vite TypeScript)  
**Execution Mode:** Isolated temporary workspace storage (`tests/test_milestone4.py`) using local grounded intelligence heuristics (external LLM endpoints unreachable in local sandbox)

---

## 1. Milestone 4 End-to-End Test Cases (Executed Results)

| Test ID | Test Scenario | Test Input | Expected Output | Actual Output | Status | Defect / Resolution |
|---|---|---|---|---|---|---|
| `TC-M4-01` | Baseline Multi-Format Upload + Auto Refresh | `nova_proposal.pdf`, `nova_srs.docx`, `sprint_tasks.csv` (`auto_refresh=true`) | 3 files indexed cleanly; `kb_updated=true`; 4 agents + health refreshed | Indexed `3/3`; `analysis_refresh_status="refreshed"` | **PASS** | None |
| `TC-M4-02` | Invalid & Empty Document Safety | `empty.txt` (`0 B`) + `malware.exe` | Rejected safely without altering 3 existing docs | `failed=2`, 3 active workspace docs preserved | **PASS** | None |
| `TC-M4-03` | SHA-256 Duplicate Detection (Same & Renamed File) | Re-upload `nova_proposal.pdf` + `nova_proposal_copy.pdf` (identical hash) | Both skipped (`duplicate_skipped`); `kb_updated=false`; `analysis_refresh_status="not_needed"`; doc IDs & chunk counts unchanged | `skipped_duplicates=1` each; IDs & chunks identical (`3` docs) | **PASS** | Fixed initial delete-and-reembed behavior in `document_manager.py` |
| `TC-M4-04` | Incremental Upload (`auto_refresh=false`) & Stale Detection | Upload `meeting_update_2027_03_14.txt` into existing 3-doc workspace | Preserves 3 baseline docs/chunks; KB chunks increase (`3 -> 4`); `/api/agents/status/{pid}` flags `is_stale=true` | Docs `3 -> 4`, chunks `3 -> 4`, `is_stale=True` | **PASS** | Added `kb_last_updated_at` & stale check in `orchestrator.py` |
| `TC-M4-05` | Modified Document Versioning & Vector Replacement | Modified `sprint_tasks.csv` (`v2`, T-102 Resolved) | `version=2`, `v1` archived (`is_latest=False`), only `v1` vectors removed, `v2` active (`4` active, `5` total archived) | `version=2`, stale `v1` text excluded from vector search | **PASS** | Added versioning chain & old-vector cleanup in `document_manager.py` |
| `TC-M4-06` | Failed Vector Indexing Rollback & Retry | Modified `sprint_tasks.csv` (`v3`) with mocked `vector_store.add_chunks` error, then `POST /api/documents/{id}/retry` | Failure rolls back partial `v3` vectors and keeps `v2` active; Retry promotes `v3` (`version=3`, `retried`) cleanly | `v2` stayed active during failure; Retry succeeded cleanly (`4` active docs) | **PASS** | Added transactional rollback + `/retry` endpoint |
| `TC-M4-07` | Incremental Agent Refresh + Manual Edit Lock + Health Change | Edited story title (`M4 Manually Protected User Story`), ran `v3` refresh | Manual edit preserved, health score updated (`71.7 -> 70.9`), trend snapshots `3`, `is_stale=False` | Verified exact score update, `3` history snapshots, manual title kept | **PASS** | None |
| `TC-M4-08` | Partial Agent Failure Preservation | Mocked `risk_agent.analyze` timeout during `run_all(..., preserve_previous_on_failure=True)` | Returns `status="partial"` with `errors["risk_agent"]` and preserves prior valid 4 risks | `status="partial"`, `preserved risks=4` | **PASS** | Added previous-component preservation in `orchestrator.py` |
| `TC-M4-Q01` | Assistant M4 Q1: *"What is our project objective?"* | Workspace `pid` chat query | Grounded Nova Logistics objective citing proposal | Returned Nova Logistics objective, sources `['meeting_update_2027_03_14.txt', 'nova_proposal.pdf', 'nova_srs.docx']` | **PASS** | Expanded Intent 8 keywords for `"objective"` |
| `TC-M4-Q02` | Assistant M4 Q2: *"What are our current risks?"* | Workspace `pid` chat query | Grounded RISK-01/RISK-02 webhook & SMS risks | Matched risks + sources `nova_srs.docx`, `meeting_update_2027_03_14.txt` | **PASS** | None |
| `TC-M4-Q03` | Assistant M4 Q3: *"What changed in the latest meeting?"* | Workspace `pid` chat query | Cites 2027-03-14 update (`BLK-01` resolved, `FR-09` SMS) | Returned exact March 14 updates + `meeting_update_2027_03_14.txt` | **PASS** | Added `"changed"` / `"latest"` intent routing |
| `TC-M4-Q04` | Assistant M4 Q4: *"Which tasks are currently pending?"* | Workspace `pid` chat query | Lists pending task `T-105` & owner Rohan | Listed pending tasks citing `sprint_tasks.csv` | **PASS** | None |
| `TC-M4-Q05` | Assistant M4 Q5: *"What are our unresolved blockers?"* | Workspace `pid` chat query | Reports blocker status grounded in `meeting_update_2027_03_14.txt` / CSV | Grounded blocker summary returned | **PASS** | None |
| `TC-M4-Q06` | Assistant M4 Q6: *"Are we on track to complete the project?"* | Workspace `pid` chat query | Reports live health score + Scope/Timeline/Blocker status | Returned health score breakdown accurately | **PASS** | None |
| `TC-M4-Q07` | Assistant M4 Q7: *"What are the new project requirements?"* | Workspace `pid` chat query | Cites `FR-09` SMS alerts alongside SRS requirements | Cited `FR-09` from `meeting_update_2027_03_14.txt` & `nova_srs.docx` | **PASS** | None |
| `TC-M4-Q08` | Assistant M4 Q8: *"Why has the project health score changed?"* | Workspace `pid` chat query | Compares latest vs previous snapshot score delta | Reported score change & dimension breakdown | **PASS** | Added health history delta synthesis |
| `TC-M4-Q09` | Assistant M4 Q9: *"Which blockers have been resolved?"* | Workspace `pid` chat query | Highlights `BLK-01` & `T-102` resolved on `2027-03-14` | Cited resolved evidence from both TXT & CSV | **PASS** | Added resolved-blocker evidence synthesis |
| `TC-M4-Q10` | Assistant M4 Q10: *"What should our team do next?"* | Workspace `pid` chat query | Actionable next steps (`AI-201`, SMS queue, vendor sign-off) | Returned grounded factual + recommended steps | **PASS** | None |
| `TC-M4-09` | Conflicting Document Version Accuracy (`v3` vs `v1`) | *"What is the status of task T-104 in the latest sprint tracker?"* | Returns `Completed` (`v3`), omits stale `v1` pending text | `Completed` returned; stale `v1` note excluded | **PASS** | None |
| `TC-M4-10` | Cross-Workspace Data Isolation | Same objective query sent to `Isolated Harbor Beta` | Cites only `beta_charter.txt`; zero Nova Logistics leakage | Sources `['beta_charter.txt']` only | **PASS** | None |
| `TC-M4-11` | Unsupported Question Refusal | *"What is the boiling point of liquid helium in Kelvin?"* | Returns exact `INSUFFICIENT_INFO_MSG`, `has_relevant_context=false`, 0 sources | Exact refusal returned with 0 sources | **PASS** | None |
| `TC-M4-12` | Persistence Across Application Restart | Re-instantiate all 6 backend service classes from disk | Reloads 4 docs, `70.9` health score, docs bundle, analysis & 24 chat msgs | Verified `Docs=4`, `health=70.9`, `chat_msgs=24` | **PASS** | Caught & fixed `conversations_dir` attribute name in test harness + cleaned leaked temp test files |

---

## 2. Final Test & Regression Summary

- **Milestone 4 Suite (`tests/test_milestone4.py`):** **22 / 22 Passed (100.0%)**, 0 Failed, 0 Blocked.
- **Milestone 1 Regression (`tests/test_milestone1.py`):** **10 / 10 Passed (100.0%)** in isolated storage when a temporary `tests/sample_documents/risk_and_budget_tracker.xlsx` fixture is present *(Note: running `test_milestone1.py` standalone without seeding that `.xlsx` fails at Test 4b with `FileNotFoundError`)*.
- **Milestone 2 Regression (`tests/test_milestone2.py`):** **5 / 5 Passed (100.0%)** in isolated storage when seeded with a structured scope/risk/blocker charter fixture.
- **Milestone 3 Regression (`tests/test_milestone3.py`):**
  - Documentation Agent Suite (`test_documentation_agent_suite`): **PASS**
  - Project Health Scoring Suite (`test_health_scoring_suite`): **PASS**
  - End-to-End API & Agent Monitoring Suite (`test_end_to_end_api_and_monitoring`): **PASS**
  - 20-Question Default-Workspace Suite (`test_conversational_assistant_20q_and_security`): **Not Run** in final regression pass because the active `default` workspace was intentionally emptied (`0` documents) by the user prior to Milestone 4; conversational accuracy was instead re-validated via the 10-question + adversarial Milestone 4 suite (`13/13` conversational cases passed).
- **Frontend Compilation (`cd frontend && npm run build`):** **PASS** (`tsc` 0 errors, `vite build` 1.59s, bundle `dist/assets/index-kD1dTZ-t.js`).

---

## 3. Remaining Limitations

1. **Offline Extractive Mode Default**: Without a configured external `GEMINI_API_KEY`, `OPENAI_API_KEY`, or running local `Ollama` server, synthesis uses deterministic grounded heuristics (`LLM API host unreachable` fallback).
2. **File-Format Scope**: Incremental deduplication relies on exact SHA-256 content hashes and case-insensitive filename matching for modified versions; if a modified file is uploaded under an entirely new filename, it is treated as a distinct incremental addition alongside the prior file rather than replacing it.
3. **Browser-Level UI Screenshots**: Automated E2E checks verified TypeScript compilation and FastAPI `TestClient` API/persistence contracts; live visual verification in Chrome DevTools / browser is manual.
