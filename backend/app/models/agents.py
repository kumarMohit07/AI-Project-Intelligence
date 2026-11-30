from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class AgentRole(str, Enum):
    SCOPE_DELIVERABLES = "scope_deliverables_agent"
    RISK_FORECASTING = "risk_forecasting_agent"
    BLOCKER_ACTION_ITEMS = "blocker_action_items_agent"
    DOCUMENTATION_GENERATION = "documentation_generation_agent"

class AgentSpecification(BaseModel):
    agent_id: str
    name: str
    role: AgentRole
    version: str
    status: str = "Design Phase (Milestone 1 Architecture)"
    description: str
    responsibilities: List[str]
    input_artifacts: List[str]
    output_schema: Dict[str, Any]
    rag_retrieval_strategy: Dict[str, Any]
    prompt_blueprint: str
    interactions: List[str]

# Data Contracts for Future Agents (Milestone 1 Specification)

class DeliverableItem(BaseModel):
    name: str
    description: str
    acceptance_criteria: List[str]
    target_milestone: Optional[str] = None

class ScopeExtractionContract(BaseModel):
    """Output contract for Agent 1: Scope & Deliverables"""
    project_title: str
    core_objectives: List[str]
    in_scope_features: List[str]
    out_of_scope_features: List[str]
    deliverables: List[DeliverableItem]
    assumptions: List[str]
    constraints: List[str]

class RiskItem(BaseModel):
    risk_id: str
    title: str
    description: str
    category: str = Field(description="e.g., Technical, Schedule, Resource, Scope")
    severity: str = Field(description="Low, Medium, High, Critical")
    likelihood: str = Field(description="Low, Medium, High")
    risk_score: int = Field(ge=1, le=25)
    impact_analysis: str
    mitigation_strategy: str
    source_chunk_ref: Optional[str] = None

class RiskForecastingContract(BaseModel):
    """Output contract for Agent 2: Risk Detection & Forecasting"""
    overall_project_risk_level: str
    identified_risks: List[RiskItem]
    schedule_slippage_warnings: List[str]
    critical_path_challenges: List[str]
    contingency_recommendations: List[str]

class BlockerItem(BaseModel):
    blocker_id: str
    title: str
    description: str
    urgency: str = Field(description="Immediate, High, Medium")
    impacted_components: List[str]
    owner_or_role: Optional[str] = None
    action_required: str

class ActionItem(BaseModel):
    action_id: str
    task_description: str
    assignee: Optional[str] = None
    deadline_or_target: Optional[str] = None
    origin_document: str
    status: str = "Pending"

class BlockerActionContract(BaseModel):
    """Output contract for Agent 3: Blocker & Action Item Agent"""
    active_blockers: List[BlockerItem]
    action_items: List[ActionItem]
    unresolved_questions: List[str]

class UserStory(BaseModel):
    story_id: str
    as_a: str
    i_want: str
    so_that: str
    acceptance_criteria: List[str]
    priority: str

class DocumentationContract(BaseModel):
    """Output contract for Agent 4: Documentation Generation Agent"""
    generated_user_stories: List[UserStory]
    risk_register_markdown: str
    executive_action_matrix: str
    project_health_score: int = Field(ge=0, le=100)
    health_breakdown: Dict[str, int]
