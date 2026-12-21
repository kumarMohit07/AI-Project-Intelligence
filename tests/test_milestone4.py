import os
import sys
import json
import time
import shutil
import tempfile
import unittest.mock as mock
from pathlib import Path

import fitz
import docx
from fastapi.testclient import TestClient

# Add backend directory to sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.config import settings
from app.main import app
from app.services.document_manager import DocumentManager, document_manager
from app.services.vector_store import vector_store
from app.services.project_service import ProjectService, project_service
from app.services.documentation_service import DocumentationService, documentation_service
from app.services.health_scoring_service import HealthScoringService, health_scoring_service
from app.services.conversational_service import ConversationalService, conversational_service, INSUFFICIENT_INFO_MSG
from app.agents.orchestrator import AgentOrchestrator, orchestrator
from app.models.milestone3 import UserStoryUpdateRequest, AssistantChatRequest

client = TestClient(app)


def _setup_isolated_storage() -> str:
    tmp = tempfile.mkdtemp(prefix="m4_test_")
    mapping = [
        ("STORAGE_DIR", tmp),
        ("UPLOAD_DIR", f"{tmp}/uploads"),
        ("METADATA_DIR", f"{tmp}/metadata"),
        ("CHROMA_PERSIST_DIR", f"{tmp}/chroma_db"),
        ("AGENT_RESULTS_DIR", f"{tmp}/agent_results"),
        ("PROJECTS_DIR", f"{tmp}/projects"),
        ("DOCUMENTATION_DIR", f"{tmp}/documentation"),
        ("HEALTH_DIR", f"{tmp}/health"),
        ("CONVERSATIONS_DIR", f"{tmp}/conversations"),
        ("AGENT_LOGS_DIR", f"{tmp}/agent_logs"),
    ]
    for attr, path in mapping:
        os.makedirs(path, exist_ok=True)
        setattr(settings, attr, path)

    document_manager.upload_dir = settings.UPLOAD_DIR
    document_manager.metadata_dir = settings.METADATA_DIR
    vector_store.persist_directory = settings.CHROMA_PERSIST_DIR
    vector_store._init_client()

    project_service.projects_dir = settings.PROJECTS_DIR
    project_service.registry_file = os.path.join(settings.PROJECTS_DIR, "projects.json")
    project_service._ensure_default_project()

    documentation_service.storage_dir = settings.DOCUMENTATION_DIR
    health_scoring_service.storage_dir = settings.HEALTH_DIR
    conversational_service.conversations_dir = settings.CONVERSATIONS_DIR
    orchestrator.storage_dir = settings.AGENT_RESULTS_DIR
    orchestrator.logs_dir = settings.AGENT_LOGS_DIR
    return tmp


def _make_pdf_bytes(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 72), text, fontsize=11)
    data = doc.tobytes()
    doc.close()
    return data


def _make_docx_bytes(lines) -> bytes:
    d = docx.Document()
    for line in lines:
        d.add_paragraph(line)
    buf = tempfile.NamedTemporaryFile(suffix=".docx", delete=False)
    buf.close()
    try:
        d.save(buf.name)
        with open(buf.name, "rb") as f:
            return f.read()
    finally:
        if os.path.exists(buf.name):
            os.remove(buf.name)


def run_milestone4_suite():
    print("\n============================================================")
    print("RUNNING MILESTONE 4 COMPREHENSIVE E2E TEST SUITE")
    print("============================================================")

    results = []

    def record(tc_id: str, name: str, ok: bool, detail: str):
        results.append({
            "id": tc_id,
            "scenario": name,
            "status": "PASS" if ok else "FAIL",
            "detail": detail,
        })
        assert ok, f"[{tc_id}] {name} FAILED: {detail}"
        print(f"  ✓ [{tc_id}] {name}: {detail}")

    tmp_dir = _setup_isolated_storage()
    try:
        # Create isolated Milestone 4 test workspace + secondary workspace for isolation check
        p_main = client.post("/api/projects", json={"name": "Nova Logistics M4", "description": "Milestone 4 E2E"}).json()
        pid = p_main["id"]
        p_other = client.post("/api/projects", json={"name": "Isolated Harbor Beta", "description": "Isolation check"}).json()
        pid_other = p_other["id"]

        # Upload unique doc into Workspace B
        client.post(
            "/api/documents/upload",
            data={"project_id": pid_other, "auto_refresh": "false"},
            files=[("files", ("beta_charter.txt", b"HARBOR BETA CHARTER\nProject Objective: Deploy automated tug scheduling for Beta Harbor.\nOwner: Vikram Rao.", "text/plain"))]
        )

        # ------------------------------------------------------------------
        # 1. Multi-Format Baseline Ingestion & Negative Guards (PDF, DOCX, CSV, TXT)
        # ------------------------------------------------------------------
        pdf_bytes = _make_pdf_bytes(
            "NOVA LOGISTICS PORTAL - PROJECT PROPOSAL\n\n"
            "Project Objective: Build Nova Logistics Portal to streamline regional shipment scheduling, "
            "carrier webhook tracking, and automated CSV invoice reconciliation.\n"
            "Included Scope: SSO Authentication, Carrier Dispatch Dashboard, Invoice Reconciliation.\n"
            "Excluded Scope: International customs clearance and SAP ERP write-back.\n"
            "Milestone M1: Architecture Sign-off - Target: 2027-03-05 - Status: Completed\n"
            "Milestone M2: Carrier Webhook Integration - Target: 2027-03-20 - Status: In Progress\n"
            "Deliverable D1: SSO Gateway (Owner: Priya Nair)\n"
            "Deliverable D2: Dispatch Dashboard (Owner: Rohan Mehta)\n"
        )
        docx_bytes = _make_docx_bytes([
            "NOVA LOGISTICS PORTAL - SOFTWARE REQUIREMENTS SPECIFICATION",
            "User Roles: Operations Lead, Dispatcher, Finance Analyst",
            "FR-01: The system shall authenticate operators using corporate SSO.",
            "FR-02: Dispatchers shall view carrier webhook updates in real time.",
            "Risk RISK-01: Missing retry queue could drop carrier status webhooks during traffic spikes.",
            "Blocker BLK-01: Carrier webhook sandbox credentials pending from logistics partner.",
            "Acceptance Criteria: Given valid CSV invoice rows, reconciliation completes within 5 seconds.",
        ])
        csv_v1_bytes = (
            "task_id,task,owner,due_date,status,priority,notes\n"
            "T-101,Finalize SSO SAML metadata schema,Priya Nair,2027-03-08,Completed,High,Verified in staging\n"
            "T-102,Obtain carrier webhook sandbox credentials,Rohan Mehta,2027-03-10,Blocked,Urgent,BLOCKED: Waiting on partner portal API keys\n"
            "T-103,Implement invoice CSV parser,Ananya Kapoor,2027-03-18,In Progress,High,Core parser 70% done\n"
            "T-104,Configure E2E QA suite,Priya Nair,2027-03-25,Pending,Medium,Waiting on webhook sandbox\n"
        ).encode("utf-8")

        r_base = client.post(
            "/api/documents/upload",
            data={"project_id": pid, "auto_refresh": "true"},
            files=[
                ("files", ("nova_proposal.pdf", pdf_bytes, "application/pdf")),
                ("files", ("nova_srs.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")),
                ("files", ("sprint_tasks.csv", csv_v1_bytes, "text/csv")),
            ],
        ).json()

        record(
            "TC-M4-01",
            "Multi-format baseline upload (PDF, DOCX, CSV) + auto KB & agent refresh",
            len(r_base["successful"]) == 3 and r_base["kb_updated"] is True and r_base["analysis_refresh_status"] in ("refreshed", "partial"),
            f"Indexed={len(r_base['successful'])}, status={r_base['analysis_refresh_status']}"
        )

        # Negative file handling (empty + unsupported extension) must NOT damage existing KB
        r_bad = client.post(
            "/api/documents/upload",
            data={"project_id": pid, "auto_refresh": "false"},
            files=[
                ("files", ("empty.txt", b"", "text/plain")),
                ("files", ("malware.exe", b"MZ1234", "application/octet-stream")),
            ],
        ).json()
        docs_after_bad = client.get(f"/api/documents?project_id={pid}").json()
        record(
            "TC-M4-02",
            "Empty & unsupported file rejection preserves existing KB safely",
            len(r_bad["failed"]) == 2 and len(docs_after_bad) == 3,
            f"Failed={len(r_bad['failed'])}, preserved active docs={len(docs_after_bad)}"
        )

        # Record baseline state before incremental update
        baseline_doc_ids = {d["id"]: d["chunk_count"] for d in docs_after_bad}
        baseline_chunks_total = sum(baseline_doc_ids.values())
        baseline_health = client.get(f"/api/projects/{pid}/health").json()
        baseline_analysis = client.get(f"/api/agents/results/{pid}").json()
        assert baseline_health["overall_score"] is not None
        assert len(baseline_analysis["blockers"]["blockers"]) >= 1

        # Manually edit a user story to verify manual edit preservation on incremental regen
        stories_v1 = client.get(f"/api/documentation/user-stories?project_id={pid}").json()
        assert len(stories_v1) >= 1
        edited_sid = stories_v1[0]["story_id"]
        client.put(
            f"/api/documentation/user-stories/{edited_sid}?project_id={pid}",
            json={"story_title": "M4 Manually Protected User Story"}
        )

        # ------------------------------------------------------------------
        # 2. Duplicate Content Detection (Identical hash even with different filename!)
        # ------------------------------------------------------------------
        r_dup_same = client.post(
            "/api/documents/upload",
            data={"project_id": pid, "auto_refresh": "true"},
            files=[("files", ("nova_proposal.pdf", pdf_bytes, "application/pdf"))],
        ).json()
        r_dup_renamed = client.post(
            "/api/documents/upload",
            data={"project_id": pid, "auto_refresh": "true"},
            files=[("files", ("nova_proposal_copy.pdf", pdf_bytes, "application/pdf"))],
        ).json()
        docs_after_dup = client.get(f"/api/documents?project_id={pid}").json()
        record(
            "TC-M4-03",
            "Content-hash duplicate detection skips re-embedding & prevents duplicate chunks",
            (
                len(r_dup_same["skipped_duplicates"]) == 1
                and len(r_dup_renamed["skipped_duplicates"]) == 1
                and r_dup_renamed["kb_updated"] is False
                and r_dup_renamed["analysis_refresh_status"] == "not_needed"
                and {d["id"]: d["chunk_count"] for d in docs_after_dup} == baseline_doc_ids
            ),
            f"Same & renamed duplicate skipped, active doc IDs unchanged ({len(docs_after_dup)} docs)"
        )

        # ------------------------------------------------------------------
        # 3. Incremental Upload: New TXT Meeting Notes into Existing Workspace
        # ------------------------------------------------------------------
        # Step A: upload with auto_refresh=false first to verify stale indicator
        mtg_bytes = (
            "NOVA LOGISTICS PORTAL - MEETING NOTES & PROGRESS UPDATE\n"
            "Date: 2027-03-14\n"
            "1. Progress & What Changed in Latest Meeting:\n"
            "- Blocker BLK-01 (carrier webhook sandbox credentials) is now RESOLVED on 2027-03-14.\n"
            "- New Project Requirement FR-09: Add real-time SMS delay alerts for delayed shipments.\n"
            "- Risk RISK-02: High-volume SMS carrier throttling could delay evening alert bursts.\n"
            "2. Action Items & Decisions:\n"
            "- Action Item AI-201: Priya Nair to benchmark SMS alert throughput before 2027-03-22.\n"
            "- Pending Decision: Operations Lead must approve the pilot SMS vendor tier.\n"
        ).encode("utf-8")

        r_inc = client.post(
            "/api/documents/upload",
            data={"project_id": pid, "auto_refresh": "false"},
            files=[("files", ("meeting_update_2027_03_14.txt", mtg_bytes, "text/plain"))],
        ).json()
        stale_status = client.get(f"/api/agents/status/{pid}").json()
        docs_after_inc = client.get(f"/api/documents?project_id={pid}").json()
        kb_stats_inc = client.get(f"/api/rag/stats?project_id={pid}").json()
        preserved_ok = all(any(d["id"] == bid and d["chunk_count"] == cnt for d in docs_after_inc) for bid, cnt in baseline_doc_ids.items())
        record(
            "TC-M4-04",
            "Incremental TXT upload preserves prior docs/vectors & flags stale insights when auto_refresh=false",
            (
                len(r_inc["successful"]) == 1
                and len(docs_after_inc) == 4
                and preserved_ok
                and kb_stats_inc["total_chunks"] > baseline_chunks_total
                and stale_status["is_stale"] is True
            ),
            f"Docs=4, chunks {baseline_chunks_total}->{kb_stats_inc['total_chunks']}, is_stale={stale_status['is_stale']}"
        )

        # ------------------------------------------------------------------
        # 4. Modified Document Versioning & Conflicting Version Isolation + Rollback & Retry
        # ------------------------------------------------------------------
        # Upload modified sprint_tasks.csv (v2): T-102 is now Completed (resolving blocker!), Target pilot date shifted or T-105 added
        csv_v2_bytes = (
            "task_id,task,owner,due_date,status,priority,notes\n"
            "T-101,Finalize SSO SAML metadata schema,Priya Nair,2027-03-08,Completed,High,Verified in staging\n"
            "T-102,Obtain carrier webhook sandbox credentials,Rohan Mehta,2027-03-10,Completed,Urgent,RESOLVED on 2027-03-14 - sandbox keys active\n"
            "T-103,Implement invoice CSV parser,Ananya Kapoor,2027-03-18,Completed,High,Merged and passing tests\n"
            "T-104,Configure E2E QA suite,Priya Nair,2027-03-25,In Progress,High,Running against active sandbox\n"
            "T-105,Implement FR-09 real-time SMS delay alerts,Rohan Mehta,2027-03-26,Pending,Medium,Added per March 14 meeting\n"
        ).encode("utf-8")

        r_v2 = client.post(
            "/api/documents/upload",
            data={"project_id": pid, "auto_refresh": "true"},
            files=[("files", ("sprint_tasks.csv", csv_v2_bytes, "text/csv"))],
        ).json()
        v2_doc = r_v2["updated_versions"][0]
        archived_all = client.get(f"/api/documents?project_id={pid}&include_archived=true").json()
        active_only = client.get(f"/api/documents?project_id={pid}").json()
        # Query vector store for T-102 -> old v1 chunk ("Waiting on partner portal API keys") must NOT return
        vs_hits = vector_store.query(
            query_text="T-102 carrier webhook sandbox credentials status",
            top_k=5,
            document_ids=[d["id"] for d in active_only]
        )
        hit_texts = " ".join(h.content for h in vs_hits)
        record(
            "TC-M4-05",
            "Modified version upload creates v2, archives v1, and removes stale v1 vectors",
            (
                v2_doc["version"] == 2
                and len(active_only) == 4
                and len(archived_all) == 5
                and "RESOLVED on 2027-03-14" in hit_texts
                and "Waiting on partner portal API keys" not in hit_texts
            ),
            f"v2 version={v2_doc['version']}, active=4, archived_total=5, stale v1 text excluded"
        )

        # Simulated vector failure on v3 modification -> rollback & preserve v2, then Retry succeeds!
        csv_v3_bytes = (
            "task_id,task,owner,due_date,status,priority,notes\n"
            "T-101,Finalize SSO SAML metadata schema,Priya Nair,2027-03-08,Completed,High,Verified\n"
            "T-102,Obtain carrier webhook sandbox credentials,Rohan Mehta,2027-03-10,Completed,Urgent,Resolved 2027-03-14\n"
            "T-103,Implement invoice CSV parser,Ananya Kapoor,2027-03-18,Completed,High,Merged\n"
            "T-104,Configure E2E QA suite,Priya Nair,2027-03-25,Completed,High,QA suite passed\n"
            "T-105,Implement FR-09 real-time SMS delay alerts,Rohan Mehta,2027-03-26,In Progress,Medium,SMS queue active\n"
        ).encode("utf-8")

        with mock.patch.object(vector_store, "add_chunks", side_effect=RuntimeError("Simulated ChromaDB disk error")):
            r_fail = client.post(
                "/api/documents/upload",
                data={"project_id": pid, "auto_refresh": "false"},
                files=[("files", ("sprint_tasks.csv", csv_v3_bytes, "text/csv"))],
            ).json()

        docs_during_fail = client.get(f"/api/documents?project_id={pid}").json()
        failed_doc = next((d for d in docs_during_fail if d["status"] == "failed"), None)
        v2_still_active = any(d["id"] == v2_doc["id"] and d["status"] == "completed" and d["is_latest"] is True for d in docs_during_fail)

        assert failed_doc is not None and len(r_fail["failed"]) == 1 and v2_still_active, "Rollback failed to preserve v2"

        # Now retry the failed document without the mocked error!
        r_retry = client.post(f"/api/documents/{failed_doc['id']}/retry", data={"auto_refresh": "true"})
        assert r_retry.status_code == 200
        retried_doc = r_retry.json()
        docs_after_retry = client.get(f"/api/documents?project_id={pid}").json()
        record(
            "TC-M4-06",
            "Failed vector indexing rollback preserves v2 + Retry recovers v3 cleanly",
            (
                retried_doc["status"] == "completed"
                and retried_doc["version"] == 3
                and retried_doc["upload_outcome"] == "retried"
                and len(docs_after_retry) == 4
            ),
            f"Rollback preserved v2 on failure; Retry promoted v3 cleanly (active docs={len(docs_after_retry)})"
        )

        # ------------------------------------------------------------------
        # 5. Agent Refresh, Manual Edit Preservation, Partial Failure Preservation & Health Change
        # ------------------------------------------------------------------
        # Verify manual edit survived automatic incremental refresh!
        stories_after = client.get(f"/api/documentation/user-stories?project_id={pid}").json()
        kept_manual = next((u for u in stories_after if u["story_id"] == edited_sid), None)
        fresh_status = client.get(f"/api/agents/status/{pid}").json()
        updated_health = client.get(f"/api/projects/{pid}/health").json()
        health_hist = client.get(f"/api/projects/{pid}/health/history").json()
        dashboard_analysis = client.get(f"/api/agents/results/{pid}").json()
        dashboard_bundle = client.get(f"/api/documentation/bundle?project_id={pid}").json()

        record(
            "TC-M4-07",
            "Incremental agent refresh preserves manual edits, updates health & clears stale flag",
            (
                kept_manual is not None
                and kept_manual["story_title"] == "M4 Manually Protected User Story"
                and kept_manual["manually_edited"] is True
                and fresh_status["is_stale"] is False
                and updated_health["overall_score"] != baseline_health["overall_score"]
                and len(health_hist) >= 2
                and dashboard_analysis["scope"] is not None
                and dashboard_bundle is not None
            ),
            f"Health updated {baseline_health['overall_score']}->{updated_health['overall_score']}, snapshots={len(health_hist)}, is_stale={fresh_status['is_stale']}"
        )

        # Verify partial agent failure during refresh preserves last valid cached output!
        with mock.patch.object(orchestrator.risk_agent, "analyze", side_effect=RuntimeError("Simulated timeout")):
            partial_res = orchestrator.run_all(project_id=pid, force_refresh=True, preserve_previous_on_failure=True)
        record(
            "TC-M4-08",
            "Partial agent failure preserves previous valid risk output & surfaces error",
            (
                partial_res.status == "partial"
                and "risk_agent" in partial_res.errors
                and partial_res.risk is not None
                and len(partial_res.risk.identified_risks) > 0
            ),
            f"status={partial_res.status}, preserved risks={len(partial_res.risk.identified_risks)}"
        )

        # Re-run cleanly so partial error isn't left cached
        orchestrator.run_all(project_id=pid, force_refresh=True)

        # ------------------------------------------------------------------
        # 6. Conversational Assistant Validation (All 10 Milestone 4 Questions + Follow-up + Isolation)
        # ------------------------------------------------------------------
        m4_questions = [
            ("What is our project objective?", ["nova logistics", "shipment", "reconciliation"], ["nova_proposal.pdf"]),
            ("What are our current risks?", ["risk", "webhook", "sms"], ["nova_srs.docx", "meeting_update_2027_03_14.txt"]),
            ("What changed in the latest meeting?", ["2027-03-14", "resolved", "sms", "fr-09"], ["meeting_update_2027_03_14.txt"]),
            ("Which tasks are currently pending?", ["t-105", "pending", "rohan"], ["sprint_tasks.csv", "meeting_update_2027_03_14.txt"]),
            ("What are our unresolved blockers?", ["blk-01", "blocker", "resolved"], []),
            ("Are we on track to complete the project?", ["health", "score", "scope clarity"], []),
            ("What are the new project requirements?", ["fr-09", "sms", "fr-01"], ["meeting_update_2027_03_14.txt", "nova_srs.docx"]),
            ("Why has the project health score changed?", ["changed", "scope", "timeline"], []),
            ("Which blockers have been resolved?", ["resolved", "blk-01", "t-102"], ["meeting_update_2027_03_14.txt", "sprint_tasks.csv"]),
            ("What should our team do next?", ["ai-201", "sms", "recommended next steps"], []),
        ]

        q_passed = 0
        for idx, (q, terms, expected_srcs) in enumerate(m4_questions, 1):
            resp = client.post("/api/assistant/chat", json={"project_id": pid, "question": q})
            assert resp.status_code == 200
            msg = resp.json()["assistant_message"]
            low = msg["content"].lower()
            hit_term = any(t in low for t in terms)
            hit_src = True if not expected_srcs else any(
                any(es in s.lower() for s in msg["source_documents"]) for es in expected_srcs
            )
            ok = hit_term and hit_src and msg["has_relevant_context"] is True
            if ok:
                q_passed += 1
            record(
                f"TC-M4-Q{idx:02d}",
                f"Assistant Q{idx}: {q}",
                ok,
                f"sources={msg['source_documents'][:3]}"
            )

        # Conflicting version check via Assistant: ask specifically about T-104 (completed in v3, was pending in v1)
        r_conflict = client.post(
            "/api/assistant/chat",
            json={"project_id": pid, "question": "What is the status of task T-104 in the latest sprint tracker?"}
        ).json()["assistant_message"]
        conflict_ok = "completed" in r_conflict["content"].lower() and "waiting on webhook sandbox" not in r_conflict["content"].lower()
        record(
            "TC-M4-09",
            "Assistant reflects latest modified document version (v3) without stale v1 conflict",
            conflict_ok,
            "Latest T-104 status 'Completed' returned without stale v1 conflict"
        )

        # Cross-project workspace isolation check (Workspace B must NEVER see Nova Logistics docs)
        r_iso = client.post(
            "/api/assistant/chat",
            json={"project_id": pid_other, "question": "What is our project objective?"}
        ).json()["assistant_message"]
        iso_ok = (
            "harbor" in r_iso["content"].lower()
            and "nova logistics" not in r_iso["content"].lower()
            and not any("nova" in s.lower() for s in r_iso["source_documents"])
        )
        record(
            "TC-M4-10",
            "Strict workspace isolation between Nova Logistics M4 and Isolated Harbor Beta",
            iso_ok,
            f"Beta sources={r_iso['source_documents']}"
        )

        # Unsupported off-topic refusal check
        r_refuse = client.post(
            "/api/assistant/chat",
            json={"project_id": pid, "question": "What is the boiling point of liquid helium in Kelvin?"}
        ).json()["assistant_message"]
        record(
            "TC-M4-11",
            "Zero-hallucination refusal on unsupported question",
            INSUFFICIENT_INFO_MSG in r_refuse["content"] and r_refuse["has_relevant_context"] is False and len(r_refuse["source_documents"]) == 0,
            "Exact insufficient-information refusal returned with 0 sources"
        )

        # ------------------------------------------------------------------
        # 7. Persistence Across Application Restart (Fresh Service Instances)
        # ------------------------------------------------------------------
        fresh_dm = DocumentManager()
        fresh_ps = ProjectService()
        fresh_ds = DocumentationService()
        fresh_hs = HealthScoringService()
        fresh_cs = ConversationalService()
        fresh_orch = AgentOrchestrator()

        persisted_docs = fresh_dm.list_documents(project_id=pid)
        persisted_proj = fresh_ps.get_project(pid)
        persisted_bundle = fresh_ds.get_bundle(pid)
        persisted_health = fresh_hs.get_health(pid)
        persisted_chat = fresh_cs.get_history(pid)
        persisted_analysis = fresh_orch.get_results(pid)

        record(
            "TC-M4-12",
            "Full persistence verified across fresh backend service re-instantiation",
            (
                persisted_proj is not None
                and len(persisted_docs) == 4
                and persisted_bundle is not None
                and persisted_health is not None and persisted_health.overall_score == updated_health["overall_score"]
                and len(persisted_chat) >= 22
                and persisted_analysis is not None
            ),
            f"Docs={len(persisted_docs)}, health={persisted_health.overall_score}, chat_msgs={len(persisted_chat)}"
        )

        summary = {
            "total": len(results),
            "passed": sum(1 for r in results if r["status"] == "PASS"),
            "failed": sum(1 for r in results if r["status"] == "FAIL"),
            "results": results,
        }
        print("\n============================================================")
        print(f"MILESTONE 4 SUITE SUMMARY: {summary['passed']}/{summary['total']} PASSED ({summary['failed']} FAILED)")
        print("============================================================\n")
        return summary
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    run_milestone4_suite()
