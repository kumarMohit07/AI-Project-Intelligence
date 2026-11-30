import os
import sys
from pathlib import Path

# Add backend directory to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.services.document_manager import document_manager
from app.agents.scope_agent import scope_agent
from app.agents.risk_agent import risk_agent
from app.agents.blocker_agent import blocker_agent
from app.agents.orchestrator import orchestrator
from app.agents.schemas import ScopeOutput, RiskOutput, BlockerOutput, CombinedAnalysisResponse

def run_milestone2_tests():
    print("\n=======================================================")
    print("RUNNING MILESTONE 2 MULTI-AGENT VERIFICATION TEST SUITE")
    print("=======================================================\n")

    # Ensure documents exist in the knowledge base
    docs = document_manager.list_documents()
    print(f"Knowledge Base Active Documents: {len(docs)}")
    assert len(docs) > 0, "Knowledge base must have documents indexed for testing"

    # -------------------------------------------------------------
    # Test 1: Agent 1 - Scope & Deliverable Extraction
    # -------------------------------------------------------------
    print("Test 1: Agent 1 (Scope & Deliverable Extraction Agent)...")
    scope_result = scope_agent.analyze()
    assert isinstance(scope_result, ScopeOutput), "Must return ScopeOutput instance"
    assert len(scope_result.goals) > 0, "Should extract project goals"
    assert len(scope_result.scope.included) > 0, "Should extract in-scope features"
    assert len(scope_result.milestones) > 0, "Should extract milestones"
    assert len(scope_result.deliverables) > 0, "Should extract deliverables"
    assert len(scope_result.sources) > 0, "Should include source references"
    print(f"  ✓ Project: '{scope_result.project_name}'")
    print(f"  ✓ Goals Extracted: {len(scope_result.goals)}")
    print(f"  ✓ Scope Features (Included): {len(scope_result.scope.included)}")
    print(f"  ✓ Milestones: {len(scope_result.milestones)} | Deliverables: {len(scope_result.deliverables)}")
    print(f"  ✓ Documented Responsibilities: {len(scope_result.responsibilities)}")
    print(f"  ✓ Sources Cited: {scope_result.sources}")

    # -------------------------------------------------------------
    # Test 2: Agent 2 - Risk Detection & Delivery Forecasting
    # -------------------------------------------------------------
    print("\nTest 2: Agent 2 (Risk Detection & Delivery Forecasting Agent)...")
    risk_result = risk_agent.analyze()
    assert isinstance(risk_result, RiskOutput), "Must return RiskOutput instance"
    assert 0 <= risk_result.overall_risk_score <= 100, f"Risk score must be 0-100, got {risk_result.overall_risk_score}"
    assert risk_result.overall_risk_level in ["Low", "Medium", "High", "Critical"]
    assert len(risk_result.identified_risks) > 0, "Must identify risks from sprint tracker / notes"
    assert len(risk_result.dependency_gaps) > 0, "Must identify dependency gaps"
    assert len(risk_result.recommendations) > 0, "Must provide mitigation recommendations"
    
    # Check that risks have evidence and mitigation
    top_risk = risk_result.identified_risks[0]
    assert len(top_risk.evidence) > 0, "Risk must have supporting verbatim evidence"
    assert len(top_risk.mitigation) > 0, "Risk must have recommended mitigation"
    print(f"  ✓ Overall Risk Level: {risk_result.overall_risk_level} (Score: {risk_result.overall_risk_score}/100)")
    print(f"  ✓ Identified Risks: {len(risk_result.identified_risks)}")
    print(f"  ✓ Sample Risk: [{top_risk.risk_id}] {top_risk.title} ({top_risk.severity})")
    print(f"  ✓ Dependency Gaps: {len(risk_result.dependency_gaps)}")
    print(f"  ✓ Forecasting Limitations Explicitly Noted: {len(risk_result.missing_information) > 0}")

    # -------------------------------------------------------------
    # Test 3: Agent 3 - Blocker & Action Item Identification
    # -------------------------------------------------------------
    print("\nTest 3: Agent 3 (Blocker & Action Item Identification Agent)...")
    blocker_result = blocker_agent.analyze()
    assert isinstance(blocker_result, BlockerOutput), "Must return BlockerOutput instance"
    assert len(blocker_result.blockers) > 0, "Should detect active blockers from notes/csv"
    assert len(blocker_result.action_items) > 0, "Should detect action items"
    assert len(blocker_result.pending_decisions) > 0, "Should detect pending decisions"
    
    top_blocker = blocker_result.blockers[0]
    top_action = blocker_result.action_items[0]
    print(f"  ✓ Active Blockers: {len(blocker_result.blockers)} (e.g. [{top_blocker.blocker_id}] {top_blocker.title})")
    print(f"  ✓ Action Items: {len(blocker_result.action_items)} (e.g. [{top_action.action_id}] {top_action.task[:40]}...)")
    print(f"  ✓ Pending Decisions: {len(blocker_result.pending_decisions)}")
    print(f"  ✓ Unassigned Tasks Noted: {len(blocker_result.unassigned_tasks)}")

    # -------------------------------------------------------------
    # Test 4: Agent Orchestrator & Combined Analysis
    # -------------------------------------------------------------
    print("\nTest 4: Multi-Agent Orchestrator (analyze_all & caching)...")
    combined = orchestrator.run_all(project_id="test_proj", force_refresh=True)
    assert isinstance(combined, CombinedAnalysisResponse), "Must return CombinedAnalysisResponse"
    assert combined.status in ["completed", "partial"], f"Status was {combined.status}"
    assert combined.scope is not None, "Scope result missing from combined"
    assert combined.risk is not None, "Risk result missing from combined"
    assert combined.blockers is not None, "Blockers result missing from combined"
    assert combined.execution_time_ms > 0, "Execution time must be recorded"
    print(f"  ✓ Orchestration Status: {combined.status} in {combined.execution_time_ms} ms")
    print(f"  ✓ Scope Ready: {combined.scope is not None}")
    print(f"  ✓ Risk Ready: {combined.risk is not None}")
    print(f"  ✓ Blockers Ready: {combined.blockers is not None}")

    # Test cache retrieval
    cached = orchestrator.get_results("test_proj")
    assert cached is not None, "Cached result must be retrievable"
    assert cached.project_id == "test_proj"
    print(f"  ✓ Cache Persistence Verified: Retrieved project '{cached.project_id}'")

    # -------------------------------------------------------------
    # Test 5: Failure Scenario & Isolation (Non-existent document filter)
    # -------------------------------------------------------------
    print("\nTest 5: Graceful Handling when No Relevant Documents Match...")
    empty_scope = scope_agent.analyze(document_ids=["non-existent-doc-id-999"])
    assert "Not specified" in empty_scope.project_name or "Not specified" in empty_scope.project_summary
    assert len(empty_scope.missing_information) > 0
    print(f"  ✓ Scope Agent Handled Zero-Doc Case Gracefully: {empty_scope.missing_information[0]}")

    empty_risk = risk_agent.analyze(document_ids=["non-existent-doc-id-999"])
    assert empty_risk.overall_risk_score == 0
    assert len(empty_risk.missing_information) > 0
    print(f"  ✓ Risk Agent Handled Zero-Doc Case Gracefully: {empty_risk.missing_information[0][:60]}...")

    print("\n=======================================================")
    print("ALL 5 MILESTONE 2 AGENT VERIFICATION TESTS PASSED!")
    print("=======================================================\n")

if __name__ == "__main__":
    run_milestone2_tests()
