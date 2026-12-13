from datetime import datetime
from typing import List, Optional, Dict, Any, Literal
from pydantic import BaseModel, Field


# ============================================================
# 1. Project & Workspace Models
# ============================================================

class ProjectWorkspace(BaseModel):
    id: str
    name: str
    description: str = ""
    created_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    updated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


class CreateProjectRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    description: str = Field(default="", max_length=500)


class ProjectWorkspaceSummary(ProjectWorkspace):
    document_count: int = 0
    total_chunks: int = 0
    health_score: Optional[float] = None
    health_status: str = "Unavailable"
    has_analysis: bool = False
    has_documentation: bool = False


# ============================================================
# 2. Documentation Generation Agent Models (Agent 4)
# ============================================================

class UserStoryRecord(BaseModel):
    story_id: str
    story_title: str
    user_role: str
    user_requirement: str
    business_value: str
    description: str  # "As a [user role], I want [functionality], so that [business value]."
    acceptance_criteria: List[str] = Field(default_factory=list)
    priority: str = "Medium"
    related_module: str = "Core System"
    dependencies: List[str] = Field(default_factory=list)
    source_document: str = "Not specified"
    status: str = "Draft"
    is_ai_suggested: bool = False
    manually_edited: bool = False
    created_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    updated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


class RiskRegisterRecord(BaseModel):
    risk_id: str
    risk_title: str
    risk_description: str
    risk_category: str = "Technical"  # Technical, Schedule, Resource, Dependency, Scope, Documentation, Quality, Delivery
    probability: str = "Medium"
    impact: str = "Medium"
    severity: str = "Medium"
    risk_owner: str = "Not specified"
    mitigation_strategy: str = ""
    contingency_plan: str = "Escalate to Project Lead and re-baseline impacted tasks."
    current_status: str = "Open"
    related_tasks_or_milestones: List[str] = Field(default_factory=list)
    source_document: str = "Not specified"
    evidence: List[str] = Field(default_factory=list)
    origin_type: Literal["Documented", "AI-Predicted"] = "Documented"
    manually_edited: bool = False
    created_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    updated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


class ActionItemRecord(BaseModel):
    action_id: str
    task_title: str
    description: str
    assigned_to: str = "Not specified"
    priority: str = "Medium"
    due_date: str = "Not specified"
    status: str = "Pending"
    related_blocker: str = "None"
    dependencies: List[str] = Field(default_factory=list)
    recommended_next_step: str = ""
    source_document: str = "Not specified"
    manually_edited: bool = False
    created_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    updated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


class DocumentationBundle(BaseModel):
    project_id: str = "default"
    generated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    updated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    user_stories: List[UserStoryRecord] = Field(default_factory=list)
    risk_register: List[RiskRegisterRecord] = Field(default_factory=list)
    action_items: List[ActionItemRecord] = Field(default_factory=list)
    missing_documentation: List[str] = Field(default_factory=list)
    sources_used: List[str] = Field(default_factory=list)
    preserved_manual_edits: int = 0
    generation_warnings: List[str] = Field(default_factory=list)


class GenerateDocumentationRequest(BaseModel):
    project_id: str = "default"
    doc_types: List[Literal["user_stories", "risk_register", "action_items", "all"]] = Field(default=["all"])
    overwrite_manual: bool = False
    document_ids: Optional[List[str]] = None


class UserStoryUpdateRequest(BaseModel):
    story_title: Optional[str] = None
    user_role: Optional[str] = None
    user_requirement: Optional[str] = None
    business_value: Optional[str] = None
    description: Optional[str] = None
    acceptance_criteria: Optional[List[str]] = None
    priority: Optional[str] = None
    related_module: Optional[str] = None
    dependencies: Optional[List[str]] = None
    status: Optional[str] = None


class RiskRegisterUpdateRequest(BaseModel):
    risk_title: Optional[str] = None
    risk_description: Optional[str] = None
    risk_category: Optional[str] = None
    probability: Optional[str] = None
    impact: Optional[str] = None
    severity: Optional[str] = None
    risk_owner: Optional[str] = None
    mitigation_strategy: Optional[str] = None
    contingency_plan: Optional[str] = None
    current_status: Optional[str] = None


class ActionItemUpdateRequest(BaseModel):
    task_title: Optional[str] = None
    description: Optional[str] = None
    assigned_to: Optional[str] = None
    priority: Optional[str] = None
    due_date: Optional[str] = None
    status: Optional[str] = None
    related_blocker: Optional[str] = None
    recommended_next_step: Optional[str] = None


# ============================================================
# 3. Project Health Scoring Models
# ============================================================

class HealthWeights(BaseModel):
    scope_clarity: float = Field(default=0.40, ge=0.0, le=1.0)
    timeline_health: float = Field(default=0.35, ge=0.0, le=1.0)
    blocker_health: float = Field(default=0.25, ge=0.0, le=1.0)


class DimensionScoreDetail(BaseModel):
    dimension: str
    score: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    weight: float
    weighted_contribution: float = 0.0
    explanation: str
    positive_factors: List[str] = Field(default_factory=list)
    negative_factors: List[str] = Field(default_factory=list)
    missing_data_notes: List[str] = Field(default_factory=list)


class ProjectHealthScore(BaseModel):
    project_id: str = "default"
    overall_score: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    classification: str = "Unavailable"  # Healthy, At Risk, Critical, Provisional, Unavailable
    color: str = "gray"  # green, amber, red, gray
    is_provisional: bool = False
    weights: HealthWeights = Field(default_factory=HealthWeights)
    scope_clarity: DimensionScoreDetail
    timeline_health: DimensionScoreDetail
    blocker_health: DimensionScoreDetail
    positive_factors: List[str] = Field(default_factory=list)
    negative_factors: List[str] = Field(default_factory=list)
    recommendations: List[str] = Field(default_factory=list)
    missing_information: List[str] = Field(default_factory=list)
    metrics_snapshot: Dict[str, Any] = Field(default_factory=dict)
    calculated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


class HealthHistoryEntry(BaseModel):
    timestamp: str
    overall_score: Optional[float]
    classification: str
    scope_clarity_score: Optional[float]
    timeline_health_score: Optional[float]
    blocker_health_score: Optional[float]
    is_provisional: bool = False


class HealthRecalculateRequest(BaseModel):
    weights: Optional[HealthWeights] = None


class PortfolioHealthSummary(BaseModel):
    aggregation_method: str
    portfolio_score: Optional[float]
    portfolio_classification: str
    evaluated_projects_count: int
    unavailable_projects_count: int
    project_scores: List[Dict[str, Any]] = Field(default_factory=list)
    calculated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


# ============================================================
# 4. Conversational Project Intelligence Assistant Models
# ============================================================

class AssistantEvidenceCard(BaseModel):
    chunk_id: str
    document_name: str
    page_number: Optional[int] = None
    similarity_score: float
    excerpt: str


class AssistantChatRequest(BaseModel):
    project_id: str = "default"
    question: str = Field(..., min_length=1, max_length=2000)
    top_k: int = Field(default=6, ge=1, le=15)
    similarity_threshold: float = Field(default=0.18, ge=0.0, le=1.0)
    document_ids: Optional[List[str]] = None
    regenerate: bool = False


class AssistantMessageRecord(BaseModel):
    id: str
    project_id: str = "default"
    role: Literal["user", "assistant"]
    content: str
    factual_findings: Optional[str] = None
    recommendations: Optional[str] = None
    source_documents: List[str] = Field(default_factory=list)
    evidence_cards: List[AssistantEvidenceCard] = Field(default_factory=list)
    has_relevant_context: bool = True
    confidence_assessment: str = ""
    model_used: str = ""
    latency_ms: float = 0.0
    timestamp: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


class AssistantChatResponse(BaseModel):
    project_id: str
    user_message: AssistantMessageRecord
    assistant_message: AssistantMessageRecord


# ============================================================
# 5. Agent Monitoring & Execution Log Models
# ============================================================

class AgentExecutionLogEntry(BaseModel):
    execution_id: str
    agent_id: str
    agent_name: str
    project_id: str
    status: Literal["Idle", "Running", "Completed", "Failed", "Waiting"]
    started_at: str
    completed_at: Optional[str] = None
    duration_ms: float = 0.0
    processed_documents: int = 0
    generated_results_count: int = 0
    warnings: List[str] = Field(default_factory=list)
    error_message: Optional[str] = None


class AgentMonitorStatus(BaseModel):
    agent_id: str
    name: str
    role: str
    description: str
    status: Literal["Idle", "Running", "Completed", "Failed", "Waiting"] = "Idle"
    last_execution_time: Optional[str] = None
    execution_duration_ms: float = 0.0
    processed_documents: int = 0
    generated_results_count: int = 0
    warnings: List[str] = Field(default_factory=list)
    error_message: Optional[str] = None
    recent_history: List[AgentExecutionLogEntry] = Field(default_factory=list)
