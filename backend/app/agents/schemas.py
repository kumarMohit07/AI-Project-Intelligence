from typing import List, Optional, Dict, Any, Union
from pydantic import BaseModel, Field, field_validator

class ScopeDetails(BaseModel):
    included: List[str] = Field(default_factory=list)
    excluded: List[str] = Field(default_factory=list)
    unclear: List[str] = Field(default_factory=list)

class MilestoneItem(BaseModel):
    name: str
    description: str = ""
    deadline: str = "Not specified in source documents"
    status: str = "Pending"
    source: Optional[str] = None

class TimelineItem(BaseModel):
    phase_or_event: str
    start_date: str = "Not specified in source documents"
    end_date: str = "Not specified in source documents"
    critical_deadline: str = "Not specified in source documents"
    notes: Optional[str] = None

class ResponsibilityItem(BaseModel):
    person_or_role: str
    assigned_responsibilities: List[str] = Field(default_factory=list)
    unassigned_items: List[str] = Field(default_factory=list)
    source: Optional[str] = None

class DeliverableItem(BaseModel):
    name: str
    category: str = "Software"
    description: str = ""
    target_milestone: Optional[str] = None
    source: Optional[str] = None

class ScopeOutput(BaseModel):
    project_name: str = "Project Analysis"
    project_summary: str = ""
    goals: List[str] = Field(default_factory=list)
    scope: ScopeDetails = Field(default_factory=ScopeDetails)
    milestones: List[MilestoneItem] = Field(default_factory=list)
    timelines: List[TimelineItem] = Field(default_factory=list)
    responsibilities: List[ResponsibilityItem] = Field(default_factory=list)
    deliverables: List[DeliverableItem] = Field(default_factory=list)
    missing_information: List[str] = Field(default_factory=list)
    sources: List[str] = Field(default_factory=list)

    @field_validator("deliverables", mode="before")
    @classmethod
    def coerce_deliverables(cls, v):
        if not isinstance(v, list):
            return []
        res = []
        for item in v:
            if isinstance(item, str):
                res.append({"name": item, "category": "Software", "description": item})
            else:
                res.append(item)
        return res

    @field_validator("milestones", mode="before")
    @classmethod
    def coerce_milestones(cls, v):
        if not isinstance(v, list):
            return []
        res = []
        for item in v:
            if isinstance(item, str):
                res.append({"name": item, "description": item})
            else:
                res.append(item)
        return res

    @field_validator("timelines", mode="before")
    @classmethod
    def coerce_timelines(cls, v):
        if not isinstance(v, list):
            return []
        res = []
        for item in v:
            if isinstance(item, str):
                res.append({"phase_or_event": item})
            else:
                res.append(item)
        return res

    @field_validator("responsibilities", mode="before")
    @classmethod
    def coerce_responsibilities(cls, v):
        if not isinstance(v, list):
            return []
        res = []
        for item in v:
            if isinstance(item, str):
                res.append({"person_or_role": item, "assigned_responsibilities": [item]})
            else:
                res.append(item)
        return res

class RiskItem(BaseModel):
    risk_id: str
    title: str
    description: str
    category: str = "Technical"
    probability: str = "Medium"
    impact: str = "Medium"
    severity: str = "Medium"
    risk_score: int = Field(default=50, ge=0, le=100)
    evidence: List[str] = Field(default_factory=list)
    related_tasks: List[str] = Field(default_factory=list)
    mitigation: str = ""
    sources: List[str] = Field(default_factory=list)

class RiskOutput(BaseModel):
    overall_risk_level: str = "Low"
    overall_risk_score: int = Field(default=0, ge=0, le=100)
    identified_risks: List[RiskItem] = Field(default_factory=list)
    dependency_gaps: List[str] = Field(default_factory=list)
    delivery_challenges: List[str] = Field(default_factory=list)
    recommendations: List[str] = Field(default_factory=list)
    missing_information: List[str] = Field(default_factory=list)

    @field_validator("identified_risks", mode="before")
    @classmethod
    def coerce_risks(cls, v):
        if not isinstance(v, list):
            return []
        res = []
        for i, item in enumerate(v, 1):
            if isinstance(item, str):
                res.append({
                    "risk_id": f"RISK-{i:02d}",
                    "title": item[:60],
                    "description": item,
                    "severity": "Medium",
                    "risk_score": 50
                })
            else:
                res.append(item)
        return res

class BlockerItem(BaseModel):
    blocker_id: str
    title: str
    description: str
    severity: str = "High"
    related_task: str = "Not specified"
    evidence: List[str] = Field(default_factory=list)
    sources: List[str] = Field(default_factory=list)

class ActionItem(BaseModel):
    action_id: str
    task: str
    assigned_to: str = "Not specified"
    deadline: str = "Not specified"
    status: str = "Pending"
    priority: str = "Medium"
    source: str = "Not specified"

class BlockerOutput(BaseModel):
    pending_decisions: List[str] = Field(default_factory=list)
    unresolved_issues: List[str] = Field(default_factory=list)
    blockers: List[BlockerItem] = Field(default_factory=list)
    action_items: List[ActionItem] = Field(default_factory=list)
    unassigned_tasks: List[str] = Field(default_factory=list)
    recommendations: List[str] = Field(default_factory=list)

    @field_validator("blockers", mode="before")
    @classmethod
    def coerce_blockers(cls, v):
        if not isinstance(v, list):
            return []
        res = []
        for i, item in enumerate(v, 1):
            if isinstance(item, str):
                res.append({
                    "blocker_id": f"BLK-{i:02d}",
                    "title": item[:60],
                    "description": item,
                    "severity": "High"
                })
            else:
                res.append(item)
        return res

    @field_validator("action_items", mode="before")
    @classmethod
    def coerce_actions(cls, v):
        if not isinstance(v, list):
            return []
        res = []
        for i, item in enumerate(v, 1):
            if isinstance(item, str):
                res.append({
                    "action_id": f"ACT-{i:02d}",
                    "task": item,
                    "assigned_to": "Team",
                    "status": "Pending"
                })
            else:
                res.append(item)
        return res

class AnalysisRequest(BaseModel):
    project_id: str = "default"
    document_ids: Optional[List[str]] = None
    force_refresh: bool = False

class CombinedAnalysisResponse(BaseModel):
    project_id: str
    timestamp: str
    status: str = "completed"
    execution_time_ms: float = 0.0
    scope: Optional[ScopeOutput] = None
    risk: Optional[RiskOutput] = None
    blockers: Optional[BlockerOutput] = None
    documentation: Optional[Any] = None
    health: Optional[Any] = None
    errors: Dict[str, str] = Field(default_factory=dict)
