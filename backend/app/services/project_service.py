import os
import json
import uuid
from datetime import datetime
from typing import List, Optional
from app.config import settings
from app.models.milestone3 import ProjectWorkspace, CreateProjectRequest


class ProjectService:
    """Manages project workspaces for strict project-level data isolation."""

    def __init__(self):
        self.projects_dir = settings.PROJECTS_DIR
        self.registry_file = os.path.join(self.projects_dir, "projects.json")
        os.makedirs(self.projects_dir, exist_ok=True)
        self._ensure_default_project()

    def _ensure_default_project(self):
        projects = self._load_all()
        if not any(p.id == "default" for p in projects):
            default_proj = ProjectWorkspace(
                id="default",
                name="Default Project Workspace",
                description="Primary workspace containing uploaded project artifacts and multi-agent intelligence.",
                created_at=datetime.utcnow().isoformat(),
                updated_at=datetime.utcnow().isoformat(),
            )
            projects.insert(0, default_proj)
            self._save_all(projects)

    def _load_all(self) -> List[ProjectWorkspace]:
        if not os.path.exists(self.registry_file):
            return []
        try:
            with open(self.registry_file, "r", encoding="utf-8") as f:
                raw = json.load(f)
                return [ProjectWorkspace(**item) for item in raw]
        except Exception:
            return []

    def _save_all(self, projects: List[ProjectWorkspace]):
        os.makedirs(self.projects_dir, exist_ok=True)
        with open(self.registry_file, "w", encoding="utf-8") as f:
            json.dump([p.model_dump(mode="json") for p in projects], f, indent=2)

    def list_projects(self) -> List[ProjectWorkspace]:
        self._ensure_default_project()
        return self._load_all()

    def get_project(self, project_id: str) -> Optional[ProjectWorkspace]:
        self._ensure_default_project()
        for p in self._load_all():
            if p.id == project_id:
                return p
        return None

    def create_project(self, req: CreateProjectRequest) -> ProjectWorkspace:
        self._ensure_default_project()
        projects = self._load_all()
        slug = "".join(c.lower() if c.isalnum() else "-" for c in req.name).strip("-")
        slug = "-".join(part for part in slug.split("-") if part)[:24] or "project"
        new_id = f"{slug}-{str(uuid.uuid4())[:6]}"
        now = datetime.utcnow().isoformat()
        proj = ProjectWorkspace(
            id=new_id,
            name=req.name.strip(),
            description=req.description.strip(),
            created_at=now,
            updated_at=now,
        )
        projects.append(proj)
        self._save_all(projects)
        return proj

    def delete_project(self, project_id: str) -> bool:
        if project_id == "default":
            raise ValueError("The default project workspace cannot be deleted.")
        projects = self._load_all()
        remaining = [p for p in projects if p.id != project_id]
        if len(remaining) == len(projects):
            return False
        self._save_all(remaining)
        return True


project_service = ProjectService()
