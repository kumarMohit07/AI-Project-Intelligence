from typing import List, Optional
from fastapi import APIRouter, HTTPException
from app.models.agents import AgentSpecification, AgentRole
from app.agents.schemas import (
    ScopeOutput,
    RiskOutput,
    BlockerOutput,
    AnalysisRequest,
    CombinedAnalysisResponse
)
from app.agents.orchestrator import orchestrator

router = APIRouter(prefix="/agents", tags=["Agents"])

@router.post("/scope/analyze", response_model=ScopeOutput)
def analyze_scope(request: AnalysisRequest = AnalysisRequest()):
    try:
        return orchestrator.run_scope_agent(
            project_id=request.project_id,
            document_ids=request.document_ids
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Scope extraction failed: {str(e)}")

@router.post("/risk/analyze", response_model=RiskOutput)
def analyze_risk(request: AnalysisRequest = AnalysisRequest()):
    try:
        return orchestrator.run_risk_agent(
            project_id=request.project_id,
            document_ids=request.document_ids
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Risk detection failed: {str(e)}")

@router.post("/blockers/analyze", response_model=BlockerOutput)
def analyze_blockers(request: AnalysisRequest = AnalysisRequest()):
    try:
        return orchestrator.run_blocker_agent(
            project_id=request.project_id,
            document_ids=request.document_ids
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Blocker identification failed: {str(e)}")

@router.post("/analyze-all", response_model=CombinedAnalysisResponse)
def analyze_all(request: AnalysisRequest = AnalysisRequest()):
    try:
        return orchestrator.run_all(
            project_id=request.project_id,
            document_ids=request.document_ids,
            force_refresh=request.force_refresh
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis pipeline failed: {str(e)}")

@router.get("/results/{project_id}", response_model=Optional[CombinedAnalysisResponse])
def get_analysis_results(project_id: str):
    return orchestrator.get_results(project_id)

@router.get("/scope/results/{project_id}", response_model=Optional[ScopeOutput])
def get_scope_results(project_id: str):
    results = orchestrator.get_results(project_id)
    return results.scope if results else None

@router.get("/risk/results/{project_id}", response_model=Optional[RiskOutput])
def get_risk_results(project_id: str):
    results = orchestrator.get_results(project_id)
    return results.risk if results else None

@router.get("/blockers/results/{project_id}", response_model=Optional[BlockerOutput])
def get_blocker_results(project_id: str):
    results = orchestrator.get_results(project_id)
    return results.blockers if results else None

@router.get("/status")
def get_all_agents_monitor_status(project_id: str = "default"):
    """Retrieve live operational status, execution metrics, and recent run history for all 4 AI agents."""
    return {
        "project_id": project_id,
        "agents": orchestrator.get_agents_monitor_status(project_id=project_id)
    }

@router.get("/status/{project_id}")
def get_analysis_status(project_id: str):
    return orchestrator.get_status(project_id)

@router.post("/{agent_id}/run")
def run_specific_agent(agent_id: str, request: AnalysisRequest = AnalysisRequest()):
    """Execute or retry a specific agent (agent-01-scope, agent-02-risk, agent-03-blockers, agent-04-documentation)."""
    try:
        result = orchestrator.run_agent_by_id(
            agent_id=agent_id,
            project_id=request.project_id,
            document_ids=request.document_ids
        )
        return {
            "status": "completed",
            "agent_id": agent_id,
            "project_id": request.project_id,
            "result": result
        }
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Agent execution failed: {str(e)}")

@router.get("/document/{doc_id}/results", response_model=Optional[CombinedAnalysisResponse])
def get_document_analysis_results(doc_id: str, project_id: str = "default"):
    return orchestrator.get_document_results(doc_id=doc_id, project_id=project_id)

@router.get("/documents/breakdown")
def get_documents_breakdown(project_id: str = "default"):
    return orchestrator.get_all_documents_breakdown(project_id=project_id)

AGENT_SPECIFICATIONS: List[AgentSpecification] = [
    AgentSpecification(
        agent_id="agent-01-scope",
        name="Scope and Deliverable Extraction Agent",
        role=AgentRole.SCOPE_DELIVERABLES,
        version="v1.0",
        description="Analyzes project proposals, SRS documents, and requirements to extract core objectives, bounded in-scope/out-of-scope functional requirements, and milestone deliverables.",
        responsibilities=[
            "Extract project objectives and success criteria",
            "Synthesize functional requirements from raw specifications",
            "Demarcate in-scope vs. out-of-scope boundaries",
            "Identify verifiable deliverables and milestone completion criteria",
            "Detect unstated assumptions and architectural constraints"
        ],
        input_artifacts=[
            "Project Proposal PDFs",
            "Software Requirement Specification (SRS) DOCX/PDFs",
            "Technical specification files"
        ],
        output_schema={
            "project_name": "string",
            "goals": "List[string]",
            "scope": "ScopeDetails",
            "milestones": "List[MilestoneItem]",
            "timelines": "List[TimelineItem]",
            "responsibilities": "List[ResponsibilityItem]",
            "deliverables": "List[DeliverableItem]"
        },
        rag_retrieval_strategy={
            "query_patterns": [
                "project scope, functional requirements, objectives, system goals",
                "deliverables, milestones, timeline, project outputs",
                "assumptions, boundaries, limitations, out of scope"
            ],
            "top_k": 6,
            "filter_types": ["pdf", "docx", "txt", "xlsx"]
        },
        prompt_blueprint="Analyze project documents and extract unambiguous scope, deliverables, and timelines.",
        interactions=[
            "Feeds baseline deliverables to Risk Detection Agent for deadline alignment."
        ]
    ),
    AgentSpecification(
        agent_id="agent-02-risk",
        name="Risk Detection and Delivery Forecasting Agent",
        role=AgentRole.RISK_FORECASTING,
        version="v1.0",
        description="Scans project updates, task lists, and meeting logs to detect schedule slippage, technical bottlenecks, resource constraints, and delivery risks.",
        responsibilities=[
            "Evaluate schedule vs. milestone commitments to identify slippage",
            "Detect technical dependency risks across architectural components",
            "Calculate quantitative risk scores (0-100)",
            "Generate actionable, proactive mitigation strategies",
            "Alert leads to delivery date feasibility challenges"
        ],
        input_artifacts=[
            "Sprint Progress Reports",
            "Task List CSVs and Excel Workbooks",
            "Meeting Notes and Weekly Updates"
        ],
        output_schema={
            "overall_risk_level": "string",
            "overall_risk_score": "integer",
            "identified_risks": "List[RiskItem]",
            "dependency_gaps": "List[string]",
            "delivery_challenges": "List[string]"
        },
        rag_retrieval_strategy={
            "query_patterns": [
                "delays, blockers, slippage, overdue, deadline risks",
                "technical debt, missing dependencies, external blockers",
                "budget, staffing, resource bottlenecks, risks"
            ],
            "top_k": 8,
            "filter_types": ["csv", "txt", "docx", "pdf", "xlsx"]
        },
        prompt_blueprint="Identify operational and technical risks evident in the project history.",
        interactions=[
            "Receives deliverables from Scope Agent to check progress against target dates."
        ]
    ),
    AgentSpecification(
        agent_id="agent-03-blockers",
        name="Blocker and Action Item Identification Agent",
        role=AgentRole.BLOCKER_ACTION_ITEMS,
        version="v1.0",
        description="Mines meeting notes, daily standup summaries, and CSV task trackers to extract unresolved blockers, pending decisions, and unassigned action items.",
        responsibilities=[
            "Extract blockers impeding developer velocity",
            "Identify action items with designated owners and target dates",
            "Highlight unresolved technical decisions and architecture questions",
            "Categorize blocker urgency"
        ],
        input_artifacts=[
            "Team Meeting Notes",
            "Standup transcripts / notes",
            "Sprint CSV tracking sheets"
        ],
        output_schema={
            "blockers": "List[BlockerItem]",
            "action_items": "List[ActionItem]",
            "pending_decisions": "List[string]",
            "unresolved_issues": "List[string]"
        },
        rag_retrieval_strategy={
            "query_patterns": [
                "action item, to-do, assignee, owner, next steps",
                "blocked by, waiting for, dependency, roadblock",
                "unresolved decision, open question, discuss next meeting"
            ],
            "top_k": 6,
            "filter_types": ["txt", "docx", "csv", "xlsx"]
        },
        prompt_blueprint="Parse team communications and task records to extract action items and blockers.",
        interactions=[
            "Shares unresolved blockers with Risk Agent to correlate risk score escalation."
        ]
    ),
    AgentSpecification(
        agent_id="agent-04-documentation",
        name="Documentation Generation Agent",
        role=AgentRole.DOCUMENTATION_GENERATION,
        version="v1.0",
        status="Active (Milestone 3)",
        description="Synthesizes structured User Stories, a comprehensive Risk Register, prioritized Action Items, and Missing Documentation insights from uploaded artifacts and Milestone 2 agent outputs.",
        responsibilities=[
            "Generate structured user stories with measurable acceptance criteria",
            "Construct traceable risk register reusing Risk Agent IDs and preventing duplicates",
            "Compile structured action item matrices without fabricating owners or due dates",
            "Identify missing documentation gaps and track provenance"
        ],
        input_artifacts=[
            "SRS Documents & Project Proposals",
            "Sprint Progress Updates & CSV Task Trackers",
            "Outputs from Scope, Risk, and Blocker Agents"
        ],
        output_schema={
            "user_stories": "List[UserStoryRecord]",
            "risk_register": "List[RiskRegisterRecord]",
            "action_items": "List[ActionItemRecord]",
            "missing_documentation": "List[string]"
        },
        rag_retrieval_strategy={
            "query_patterns": [
                "user roles, functional requirements, acceptance criteria",
                "risks, blockers, mitigation, contingency",
                "action items, owners, deadlines, status"
            ],
            "top_k": 12,
            "filter_types": ["pdf", "docx", "csv", "txt", "xlsx"]
        },
        prompt_blueprint="Synthesize source-attributed user stories, risk register, and action items reusing verified M2 agent outputs.",
        interactions=[
            "Consumes outputs from Agents 1, 2, and 3 and persists structured artifacts to Documentation Center."
        ]
    )
]

@router.get("/specifications", response_model=List[AgentSpecification])
def get_agent_specifications():
    return AGENT_SPECIFICATIONS
