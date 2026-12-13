import os
import io
import csv
import json
from datetime import datetime
from typing import List, Optional, Dict, Any
import pymupdf as fitz
from app.config import settings
from app.models.milestone3 import (
    DocumentationBundle,
    UserStoryRecord,
    RiskRegisterRecord,
    ActionItemRecord,
    UserStoryUpdateRequest,
    RiskRegisterUpdateRequest,
    ActionItemUpdateRequest
)
from app.agents.documentation_agent import documentation_agent


class DocumentationService:
    """Persists, queries, edits, deletes, and exports generated project documentation."""

    def __init__(self):
        self.storage_dir = settings.DOCUMENTATION_DIR
        os.makedirs(self.storage_dir, exist_ok=True)

    def _file_path(self, project_id: str) -> str:
        safe_id = "".join(c for c in (project_id or "default") if c.isalnum() or c in "-_")
        return os.path.join(self.storage_dir, f"{safe_id}_documentation.json")

    def get_bundle(self, project_id: str = "default") -> Optional[DocumentationBundle]:
        path = self._file_path(project_id)
        if not os.path.exists(path):
            return None
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
                return DocumentationBundle.model_validate(data)
        except Exception:
            return None

    def save_bundle(self, project_id: str, bundle: DocumentationBundle) -> DocumentationBundle:
        bundle.project_id = project_id
        bundle.updated_at = datetime.utcnow().isoformat()
        path = self._file_path(project_id)
        os.makedirs(self.storage_dir, exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            f.write(bundle.model_dump_json(indent=2))
        return bundle

    def generate_and_save(
        self,
        project_id: str = "default",
        doc_types: Optional[List[str]] = None,
        overwrite_manual: bool = False,
        document_ids: Optional[List[str]] = None,
        scope_output=None,
        risk_output=None,
        blocker_output=None
    ) -> DocumentationBundle:
        from app.services.document_manager import document_manager

        if document_ids is None:
            document_ids = document_manager.get_project_document_ids(project_id)

        requested = set(doc_types or ["all"])
        if "all" in requested:
            requested = {"user_stories", "risk_register", "action_items"}

        existing = self.get_bundle(project_id)
        generated = documentation_agent.analyze(
            document_ids=document_ids,
            project_id=project_id,
            scope_output=scope_output,
            risk_output=risk_output,
            blocker_output=blocker_output,
            doc_types=list(requested)
        )

        if existing is None:
            return self.save_bundle(project_id, generated)

        preserved_count = 0

        # Merge User Stories
        if "user_stories" in requested:
            if overwrite_manual:
                merged_us = generated.user_stories
            else:
                manual_us = {u.story_id: u for u in existing.user_stories if u.manually_edited}
                preserved_count += len(manual_us)
                merged_us = list(manual_us.values())
                for item in generated.user_stories:
                    if item.story_id not in manual_us:
                        merged_us.append(item)
                merged_us.sort(key=lambda x: x.story_id)
        else:
            merged_us = existing.user_stories

        # Merge Risk Register
        if "risk_register" in requested:
            if overwrite_manual:
                merged_rr = generated.risk_register
            else:
                manual_rr = {r.risk_id: r for r in existing.risk_register if r.manually_edited}
                preserved_count += len(manual_rr)
                merged_rr = list(manual_rr.values())
                for item in generated.risk_register:
                    if item.risk_id not in manual_rr:
                        merged_rr.append(item)
                merged_rr.sort(key=lambda x: x.risk_id)
        else:
            merged_rr = existing.risk_register

        # Merge Action Items
        if "action_items" in requested:
            if overwrite_manual:
                merged_ai = generated.action_items
            else:
                manual_ai = {a.action_id: a for a in existing.action_items if a.manually_edited}
                preserved_count += len(manual_ai)
                merged_ai = list(manual_ai.values())
                for item in generated.action_items:
                    if item.action_id not in manual_ai:
                        merged_ai.append(item)
                merged_ai.sort(key=lambda x: x.action_id)
        else:
            merged_ai = existing.action_items

        merged = DocumentationBundle(
            project_id=project_id,
            generated_at=generated.generated_at,
            updated_at=datetime.utcnow().isoformat(),
            user_stories=merged_us,
            risk_register=merged_rr,
            action_items=merged_ai,
            missing_documentation=generated.missing_documentation or existing.missing_documentation,
            sources_used=generated.sources_used or existing.sources_used,
            preserved_manual_edits=preserved_count,
            generation_warnings=generated.generation_warnings
        )
        return self.save_bundle(project_id, merged)

    def _require_bundle(self, project_id: str) -> DocumentationBundle:
        bundle = self.get_bundle(project_id)
        if not bundle:
            bundle = DocumentationBundle(project_id=project_id)
        return bundle

    # ---------------------------------------------------------
    # CRUD: User Stories
    # ---------------------------------------------------------
    def get_user_stories(self, project_id: str = "default") -> List[UserStoryRecord]:
        bundle = self.get_bundle(project_id)
        return bundle.user_stories if bundle else []

    def update_user_story(self, project_id: str, story_id: str, patch: UserStoryUpdateRequest) -> Optional[UserStoryRecord]:
        bundle = self._require_bundle(project_id)
        for idx, story in enumerate(bundle.user_stories):
            if story.story_id == story_id:
                data = story.model_dump()
                updates = patch.model_dump(exclude_unset=True)
                data.update(updates)
                data["manually_edited"] = True
                data["updated_at"] = datetime.utcnow().isoformat()
                updated = UserStoryRecord(**data)
                bundle.user_stories[idx] = updated
                self.save_bundle(project_id, bundle)
                return updated
        return None

    def delete_user_story(self, project_id: str, story_id: str) -> bool:
        bundle = self._require_bundle(project_id)
        orig_len = len(bundle.user_stories)
        bundle.user_stories = [s for s in bundle.user_stories if s.story_id != story_id]
        if len(bundle.user_stories) == orig_len:
            return False
        self.save_bundle(project_id, bundle)
        return True

    # ---------------------------------------------------------
    # CRUD: Risk Register
    # ---------------------------------------------------------
    def get_risk_register(self, project_id: str = "default") -> List[RiskRegisterRecord]:
        bundle = self.get_bundle(project_id)
        return bundle.risk_register if bundle else []

    def update_risk_record(self, project_id: str, risk_id: str, patch: RiskRegisterUpdateRequest) -> Optional[RiskRegisterRecord]:
        bundle = self._require_bundle(project_id)
        for idx, rec in enumerate(bundle.risk_register):
            if rec.risk_id == risk_id:
                data = rec.model_dump()
                data.update(patch.model_dump(exclude_unset=True))
                data["manually_edited"] = True
                data["updated_at"] = datetime.utcnow().isoformat()
                updated = RiskRegisterRecord(**data)
                bundle.risk_register[idx] = updated
                self.save_bundle(project_id, bundle)
                return updated
        return None

    def delete_risk_record(self, project_id: str, risk_id: str) -> bool:
        bundle = self._require_bundle(project_id)
        orig_len = len(bundle.risk_register)
        bundle.risk_register = [r for r in bundle.risk_register if r.risk_id != risk_id]
        if len(bundle.risk_register) == orig_len:
            return False
        self.save_bundle(project_id, bundle)
        return True

    # ---------------------------------------------------------
    # CRUD: Action Items
    # ---------------------------------------------------------
    def get_action_items(self, project_id: str = "default") -> List[ActionItemRecord]:
        bundle = self.get_bundle(project_id)
        return bundle.action_items if bundle else []

    def update_action_item(self, project_id: str, action_id: str, patch: ActionItemUpdateRequest) -> Optional[ActionItemRecord]:
        bundle = self._require_bundle(project_id)
        for idx, rec in enumerate(bundle.action_items):
            if rec.action_id == action_id:
                data = rec.model_dump()
                data.update(patch.model_dump(exclude_unset=True))
                data["manually_edited"] = True
                data["updated_at"] = datetime.utcnow().isoformat()
                updated = ActionItemRecord(**data)
                bundle.action_items[idx] = updated
                self.save_bundle(project_id, bundle)
                return updated
        return None

    def delete_action_item(self, project_id: str, action_id: str) -> bool:
        bundle = self._require_bundle(project_id)
        orig_len = len(bundle.action_items)
        bundle.action_items = [a for a in bundle.action_items if a.action_id != action_id]
        if len(bundle.action_items) == orig_len:
            return False
        self.save_bundle(project_id, bundle)
        return True

    # ---------------------------------------------------------
    # Summary & Export (CSV / PDF)
    # ---------------------------------------------------------
    def get_summary(self, project_id: str = "default") -> Dict[str, Any]:
        bundle = self.get_bundle(project_id)
        if not bundle:
            return {
                "project_id": project_id,
                "has_documentation": False,
                "user_stories_count": 0,
                "risk_register_count": 0,
                "action_items_count": 0,
                "missing_documentation_count": 0,
                "manual_edits_count": 0,
                "generated_at": None,
                "updated_at": None
            }
        manual_edits = (
            sum(1 for u in bundle.user_stories if u.manually_edited)
            + sum(1 for r in bundle.risk_register if r.manually_edited)
            + sum(1 for a in bundle.action_items if a.manually_edited)
        )
        return {
            "project_id": project_id,
            "has_documentation": True,
            "user_stories_count": len(bundle.user_stories),
            "risk_register_count": len(bundle.risk_register),
            "action_items_count": len(bundle.action_items),
            "missing_documentation_count": len(bundle.missing_documentation),
            "manual_edits_count": manual_edits,
            "generated_at": bundle.generated_at,
            "updated_at": bundle.updated_at,
            "missing_documentation": bundle.missing_documentation,
            "sources_used": bundle.sources_used
        }

    def export_csv(self, project_id: str = "default", doc_type: str = "all") -> str:
        bundle = self._require_bundle(project_id)
        buf = io.StringIO()
        writer = csv.writer(buf)

        if doc_type in ["user_stories", "all"]:
            writer.writerow([
                "Section", "Story ID", "Title", "User Role", "Description",
                "Acceptance Criteria", "Priority", "Module", "Dependencies",
                "Source Document", "Status", "AI Suggested"
            ])
            for u in bundle.user_stories:
                writer.writerow([
                    "User Story", u.story_id, u.story_title, u.user_role, u.description,
                    " | ".join(u.acceptance_criteria), u.priority, u.related_module,
                    " | ".join(u.dependencies), u.source_document, u.status,
                    "Yes" if u.is_ai_suggested else "No"
                ])
            if doc_type == "all":
                writer.writerow([])

        if doc_type in ["risk_register", "all"]:
            writer.writerow([
                "Section", "Risk ID", "Title", "Category", "Probability", "Impact",
                "Severity", "Owner", "Mitigation Strategy", "Contingency Plan",
                "Status", "Origin", "Source Document"
            ])
            for r in bundle.risk_register:
                writer.writerow([
                    "Risk Register", r.risk_id, r.risk_title, r.risk_category,
                    r.probability, r.impact, r.severity, r.risk_owner,
                    r.mitigation_strategy, r.contingency_plan, r.current_status,
                    r.origin_type, r.source_document
                ])
            if doc_type == "all":
                writer.writerow([])

        if doc_type in ["action_items", "all"]:
            writer.writerow([
                "Section", "Action ID", "Task Title", "Description", "Assigned To",
                "Priority", "Due Date", "Status", "Related Blocker",
                "Recommended Next Step", "Source Document"
            ])
            for a in bundle.action_items:
                writer.writerow([
                    "Action Item", a.action_id, a.task_title, a.description,
                    a.assigned_to, a.priority, a.due_date, a.status,
                    a.related_blocker, a.recommended_next_step, a.source_document
                ])

        return buf.getvalue()

    def export_pdf(self, project_id: str = "default", doc_type: str = "all") -> bytes:
        bundle = self._require_bundle(project_id)
        doc = fitz.open()

        page = doc.new_page()
        y = 50
        margin_x = 45
        max_y = 780

        def write_line(text: str, fontsize: int = 10, bold: bool = False, indent: int = 0):
            nonlocal page, y
            # Wrap long lines manually around 92 chars
            width = max(45, 92 - int(indent / 4))
            words = str(text).split()
            lines = []
            cur = ""
            for w in words:
                if len(cur) + len(w) + 1 <= width:
                    cur = f"{cur} {w}".strip()
                else:
                    if cur:
                        lines.append(cur)
                    cur = w
            if cur:
                lines.append(cur)
            if not lines:
                lines = [""]

            for l in lines:
                if y > max_y:
                    page = doc.new_page()
                    y = 50
                fontname = "helv" if not bold else "hebo"
                page.insert_text((margin_x + indent, y), l, fontsize=fontsize, fontname=fontname)
                y += fontsize + 4

        write_line(f"AI Project Intelligence - Generated Documentation ({project_id})", fontsize=14, bold=True)
        write_line(f"Generated At: {bundle.generated_at}", fontsize=9)
        y += 8

        if doc_type in ["user_stories", "all"] and bundle.user_stories:
            write_line(f"1. USER STORIES ({len(bundle.user_stories)})", fontsize=12, bold=True)
            y += 4
            for u in bundle.user_stories:
                tag = " [AI-Suggested]" if u.is_ai_suggested else ""
                write_line(f"[{u.story_id}] {u.story_title}{tag} ({u.priority} | {u.status})", fontsize=10, bold=True)
                write_line(u.description, fontsize=9, indent=8)
                write_line(f"Module: {u.related_module} | Source: {u.source_document}", fontsize=8, indent=8)
                for ac in u.acceptance_criteria:
                    write_line(f"- AC: {ac}", fontsize=8, indent=12)
                y += 4

        if doc_type in ["risk_register", "all"] and bundle.risk_register:
            y += 6
            write_line(f"2. RISK REGISTER ({len(bundle.risk_register)})", fontsize=12, bold=True)
            y += 4
            for r in bundle.risk_register:
                write_line(f"[{r.risk_id}] {r.risk_title} [{r.severity} | {r.risk_category} | {r.origin_type}]", fontsize=10, bold=True)
                write_line(f"Description: {r.risk_description}", fontsize=9, indent=8)
                write_line(f"Owner: {r.risk_owner} | Status: {r.current_status} | Source: {r.source_document}", fontsize=8, indent=8)
                write_line(f"Mitigation: {r.mitigation_strategy}", fontsize=8, indent=8)
                y += 4

        if doc_type in ["action_items", "all"] and bundle.action_items:
            y += 6
            write_line(f"3. ACTION ITEMS ({len(bundle.action_items)})", fontsize=12, bold=True)
            y += 4
            for a in bundle.action_items:
                write_line(f"[{a.action_id}] {a.task_title} ({a.status} | Priority: {a.priority})", fontsize=10, bold=True)
                write_line(f"Owner: {a.assigned_to} | Due: {a.due_date} | Source: {a.source_document}", fontsize=8, indent=8)
                write_line(f"Next Step: {a.recommended_next_step}", fontsize=8, indent=8)
                y += 4

        if bundle.missing_documentation:
            y += 6
            write_line("4. MISSING DOCUMENTATION GAPS", fontsize=12, bold=True)
            for gap in bundle.missing_documentation:
                write_line(f"- {gap}", fontsize=9, indent=8)

        pdf_bytes = doc.tobytes()
        doc.close()
        return pdf_bytes


documentation_service = DocumentationService()
