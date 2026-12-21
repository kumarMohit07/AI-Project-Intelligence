# Final Mentor Demonstration Script (6–8 Minutes)

**Platform:** AI Project Intelligence & Risk Advisor  
**Live URLs:** Frontend `http://localhost:5173` | Backend API `http://localhost:8000`  
**Demo Dataset (Sanitized):** Located in [tests/sample_incremental_demo/](tests/sample_incremental_demo/)

> **Note:** The files in `tests/sample_incremental_demo/` are sanitized demonstration fixtures prepared for live presentation and are kept separate from private workspace runtime data.

---

## 1. Project Introduction & Problem Statement (0:00 – 1:00)

- **Open `http://localhost:5173` (Executive Overview)**.
- Explain the core problem: engineering and student teams scatter specifications, task trackers, proposals, and standup notes across disconnected files, causing missed deadlines and unmitigated risks.
- Explain the solution: a workspace-isolated RAG + 4-Agent platform that ingests multi-format documents locally, detects risks and blockers deterministically, generates structured project documentation, scores overall project health, and answers team questions strictly from uploaded evidence.

## 2. Create Clean Workspace & Upload Baseline Documents (1:00 – 2:30)

1. Navigate to **Workspaces** and click **New Workspace** (e.g., `Nova Logistics Demo`). Point out that an empty workspace explicitly displays `Unavailable` health rather than a fake baseline score.
2. Switch into the workspace, open **Documents**, and confirm **"Automatically refresh 4 AI agents, documentation & Project Health"** is checked.
3. Upload the baseline files from `tests/sample_incremental_demo/`:
   - `01_project_charter.txt`
   - `02_sprint_tasks.csv`
4. Highlight the real ingestion pipeline stages (`Uploaded → Validating & Deduplicating → Extracting Text & Chunking → Generating Embeddings → Indexed`), the `v1` version badges, and the automatic agent & health refresh banner.

## 3. Executive Overview & Four AI Agents (2:30 – 4:15)

1. Return to **Executive Overview** (`Project Insights & Risk Summary Dashboard`):
   - Walk through the 4 KPI cards (`Project Health`, `High-Priority Risks`, `Active Blockers`, `Generated Docs`).
   - Show the **Project Health & Dimension Breakdown** (Scope Clarity, Timeline Health, Blocker Health), **Risk Summary & Mitigations**, **Pending Action Items** (deduplicated across Blocker & Documentation agents), and **Scope, Deliverables & Milestones**.
2. Click directly into **AI Project Analysis** (using either the dark-navy banner cards or sidebar):
   - Briefly inspect Tabs 1–3 (`Scope & Deliverables`, `Risk & Forecasting`, `Blockers & Actions`) and Tab 4 (`Documentation Generation Center` showing User Stories, Risk Register, Action Items, and CSV/PDF download buttons).
3. Open **Project Health** to show the interactive 5-axis **Health Dimension Radar**, **Weighted Score Graph**, configurable weight sliders, and **Health Score Trend** line chart.

## 4. Incremental Upload, Duplicate Guard & Versioning Demo (4:15 – 5:45)

1. Return to **Documents** and re-upload `01_project_charter.txt` to demonstrate **SHA-256 Duplicate Detection**: point out the indigo alert confirming embeddings were preserved without duplicate re-indexing.
2. Now incrementally upload the new meeting update `03_incremental_meeting_update.txt` (`BLK-01` resolved on March 14, new requirement `FR-09` real-time SMS alerts, new action item `AI-201`) and modified task tracker `04_updated_sprint_status.csv`:
   - Confirm previously uploaded documents remain intact while total chunks increase cleanly.
   - Return to **Executive Overview** and **Project Health** to show the updated Health Score and historical trend snapshot.

## 5. Conversational Project Intelligence Assistant (5:45 – 7:00)

1. Open **Intelligence Assistant** and ask:
   - `"What changed in the latest meeting?"` → Shows `FR-09` SMS alerts and `BLK-01` resolution citing `03_incremental_meeting_update.txt`.
   - `"Which blockers have been resolved?"` → Shows resolved `BLK-01` and completed `T-102`.
   - `"Why has the project health score changed?"` → Explains exact score delta across snapshots.
   - `"What is the orbital trajectory of Apollo 11?"` → Demonstrates strict insufficient-information refusal with zero fabricated citations.

## 6. Conclusion & Testing Summary (7:00 – 7:30)

- Summarize **Agent Management** real execution logs and end-to-end test results (**22/22 PASS** in `tests/test_milestone4.py`, plus Milestone 1–3 regression coverage and `0` frontend build errors).
