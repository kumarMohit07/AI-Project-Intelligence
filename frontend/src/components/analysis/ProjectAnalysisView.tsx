import React, { useState, useEffect } from 'react';
import {
  BrainCircuit,
  Target,
  AlertTriangle,
  CheckSquare,
  FileCheck2,
  RefreshCw,
  AlertCircle,
  Check,
  Calendar,
  Flame,
  Layers,
  Files
} from 'lucide-react';
import {
  CombinedAnalysisResponse,
  ScopeOutput,
  RiskOutput,
  BlockerOutput,
  DocumentMetadata
} from '../../types';
import { apiClient } from '../../api/client';
import { DocumentationCenterView } from '../documentation/DocumentationCenterView';

interface ProjectAnalysisViewProps {
  projectId: string;
  initialTab?: 'scope' | 'risk' | 'blockers' | 'documentation';
  onRefreshParent?: () => void;
}

export const ProjectAnalysisView: React.FC<ProjectAnalysisViewProps> = ({
  projectId,
  initialTab = 'scope',
  onRefreshParent,
}) => {
  const [activeTab, setActiveTab] = useState<'scope' | 'risk' | 'blockers' | 'documentation'>(initialTab);
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [analysis, setAnalysis] = useState<CombinedAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [runningAgent, setRunningAgent] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [docRefreshKey, setDocRefreshKey] = useState(0);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    loadInitialData();
  }, [projectId]);

  const loadInitialData = async () => {
    try {
      const docs = await apiClient.listDocuments(projectId);
      setDocuments(docs);
      if (docs.length === 0) {
        setAnalysis(null);
        return;
      }
      await loadCachedAnalysis();
    } catch (err) {
      console.warn('Initial load error:', err);
    }
  };

  const loadCachedAnalysis = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const docs = await apiClient.listDocuments(projectId);
      setDocuments(docs);
      if (docs.length === 0) {
        setAnalysis(null);
        return;
      }
      const data = await apiClient.getAnalysisResults(projectId);
      setAnalysis(data && (data.scope || data.risk || data.blockers) ? data : null);
    } catch (err: any) {
      console.warn('Analysis fetch error:', err);
      setAnalysis(null);
    } finally {
      setLoading(false);
    }
  };

  const handleRunAll = async () => {
    if (documents.length === 0) {
      setErrorMsg("Please upload project documents first.");
      return;
    }
    setLoading(true);
    setRunningAgent('all');
    setErrorMsg(null);
    try {
      const data = await apiClient.analyzeAll({ project_id: projectId, force_refresh: true });
      setAnalysis(data);
      setDocRefreshKey((k) => k + 1);
      onRefreshParent?.();
    } catch (err: any) {
      setErrorMsg(`Analysis failed: ${err.message}`);
    } finally {
      setLoading(false);
      setRunningAgent(null);
    }
  };

  const handleRunScope = async () => {
    if (documents.length === 0) {
      setErrorMsg("Please upload project documents first.");
      return;
    }
    setRunningAgent('scope');
    setErrorMsg(null);
    try {
      const scopeData = await apiClient.analyzeScope({ project_id: projectId });
      setAnalysis((prev) => ({
        project_id: projectId,
        timestamp: new Date().toISOString(),
        status: 'completed',
        execution_time_ms: prev?.execution_time_ms || 250,
        scope: scopeData,
        risk: prev?.risk,
        blockers: prev?.blockers,
        errors: prev?.errors || {},
      }));
      setActiveTab('scope');
      onRefreshParent?.();
    } catch (err: any) {
      setErrorMsg(`Scope agent failed: ${err.message}`);
    } finally {
      setRunningAgent(null);
    }
  };

  const handleRunRisk = async () => {
    if (documents.length === 0) {
      setErrorMsg("Please upload project documents first.");
      return;
    }
    setRunningAgent('risk');
    setErrorMsg(null);
    try {
      const riskData = await apiClient.analyzeRisk({ project_id: projectId });
      setAnalysis((prev) => ({
        project_id: projectId,
        timestamp: new Date().toISOString(),
        status: 'completed',
        execution_time_ms: prev?.execution_time_ms || 250,
        scope: prev?.scope,
        risk: riskData,
        blockers: prev?.blockers,
        errors: prev?.errors || {},
      }));
      setActiveTab('risk');
      onRefreshParent?.();
    } catch (err: any) {
      setErrorMsg(`Risk agent failed: ${err.message}`);
    } finally {
      setRunningAgent(null);
    }
  };

  const handleRunBlockers = async () => {
    if (documents.length === 0) {
      setErrorMsg("Please upload project documents first.");
      return;
    }
    setRunningAgent('blockers');
    setErrorMsg(null);
    try {
      const blockerData = await apiClient.analyzeBlockers({ project_id: projectId });
      setAnalysis((prev) => ({
        project_id: projectId,
        timestamp: new Date().toISOString(),
        status: 'completed',
        execution_time_ms: prev?.execution_time_ms || 250,
        scope: prev?.scope,
        risk: prev?.risk,
        blockers: blockerData,
        errors: prev?.errors || {},
      }));
      setActiveTab('blockers');
      onRefreshParent?.();
    } catch (err: any) {
      setErrorMsg(`Blocker agent failed: ${err.message}`);
    } finally {
      setRunningAgent(null);
    }
  };

  const handleRunDocumentation = async () => {
    if (documents.length === 0) {
      setErrorMsg("Please upload project documents first.");
      return;
    }
    setRunningAgent('documentation');
    setErrorMsg(null);
    try {
      await apiClient.runAgentById('agent-04-documentation', projectId);
      setDocRefreshKey((k) => k + 1);
      setActiveTab('documentation');
      onRefreshParent?.();
    } catch (err: any) {
      setErrorMsg(`Documentation agent failed: ${err.message}`);
    } finally {
      setRunningAgent(null);
    }
  };

  const scope: ScopeOutput | undefined = analysis?.scope || undefined;
  const risk: RiskOutput | undefined = analysis?.risk || undefined;
  const blockers: BlockerOutput | undefined = analysis?.blockers || undefined;

  const getRiskColor = (score: number, level: string) => {
    if (level === 'Critical' || score >= 75) return 'text-rose-700 bg-rose-50 border-rose-200';
    if (level === 'High' || score >= 60) return 'text-amber-700 bg-amber-50 border-amber-200';
    if (level === 'Medium' || score >= 35) return 'text-amber-600 bg-amber-50/60 border-amber-200';
    return 'text-emerald-700 bg-emerald-50 border-emerald-200';
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 font-sans">
      {/* Header and Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200/90">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">AI Project Analysis</h2>
            <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
              All 4 Agents Unified
            </span>
          </div>
          <p className="text-sm text-slate-500 font-normal mt-1 leading-relaxed">
            Run all 4 AI Agents together or individually: Scope &amp; Deliverables, Risk Detection, Blockers &amp; Actions, and Documentation Generation.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center flex-wrap gap-2">
          <button
            onClick={handleRunAll}
            disabled={loading || runningAgent !== null || documents.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold transition shadow-sm hover:shadow-md cursor-pointer"
          >
            <BrainCircuit className={`w-4 h-4 ${runningAgent === 'all' ? 'animate-spin text-white' : 'text-blue-100'}`} />
            <span>
              {runningAgent === 'all' ? 'Running All 4 Agents...' : 'Analyze All (4 Agents)'}
            </span>
          </button>

          <button
            onClick={handleRunScope}
            disabled={loading || runningAgent !== null || documents.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-50 text-slate-700 text-xs font-semibold transition shadow-2xs cursor-pointer"
            title="Run Agent 1: Scope & Deliverables"
          >
            <Target className={`w-3.5 h-3.5 text-slate-700 ${runningAgent === 'scope' ? 'animate-spin' : ''}`} />
            <span>1. Scope</span>
          </button>

          <button
            onClick={handleRunRisk}
            disabled={loading || runningAgent !== null || documents.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-50 text-slate-700 text-xs font-semibold transition shadow-2xs cursor-pointer"
            title="Run Agent 2: Risk & Forecasting"
          >
            <AlertTriangle className={`w-3.5 h-3.5 text-amber-600 ${runningAgent === 'risk' ? 'animate-spin' : ''}`} />
            <span>2. Risk</span>
          </button>

          <button
            onClick={handleRunBlockers}
            disabled={loading || runningAgent !== null || documents.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-50 text-slate-700 text-xs font-semibold transition shadow-2xs cursor-pointer"
            title="Run Agent 3: Blockers & Actions"
          >
            <CheckSquare className={`w-3.5 h-3.5 text-emerald-600 ${runningAgent === 'blockers' ? 'animate-spin' : ''}`} />
            <span>3. Blockers</span>
          </button>

          <button
            onClick={handleRunDocumentation}
            disabled={loading || runningAgent !== null || documents.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-50 text-slate-700 text-xs font-semibold transition shadow-2xs cursor-pointer"
            title="Run Agent 4: Documentation Generation"
          >
            <FileCheck2 className={`w-3.5 h-3.5 text-slate-800 ${runningAgent === 'documentation' ? 'animate-spin' : ''}`} />
            <span>4. Docs</span>
          </button>

          <button
            onClick={() => loadCachedAnalysis()}
            disabled={loading || documents.length === 0}
            className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition shadow-2xs cursor-pointer disabled:opacity-50"
            title="Reload Cached Results"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span className="font-medium">{errorMsg}</span>
        </div>
      )}

      {/* Navigation Tabs and Content */}
      {documents.length === 0 ? (
        <div className="bg-white p-14 rounded-2xl border border-slate-200 text-center space-y-4 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mx-auto">
            <Files className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-slate-900">No Project Documents in Knowledge Base</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              All demo files have been deleted. Upload your project documents in the <strong>Project Documents</strong> section to generate grounded scope, risks, and action items.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex border-b border-slate-200 gap-2 overflow-x-auto">
            <button
              onClick={() => setActiveTab('scope')}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-bold border-b-2 transition shrink-0 cursor-pointer ${activeTab === 'scope'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
            >
              <Target className="w-4 h-4 text-blue-600" />
              <span>1. Project Scope & Deliverables</span>
            </button>

            <button
              onClick={() => setActiveTab('risk')}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-bold border-b-2 transition shrink-0 cursor-pointer ${activeTab === 'risk'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
            >
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>2. Risk Detection & Forecasting</span>
              {risk && (
                <span className={`ml-1 px-2 py-0.5 rounded-full text-xs font-bold border ${getRiskColor(risk.overall_risk_score, risk.overall_risk_level)}`}>
                  {risk.overall_risk_score}/100
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('blockers')}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-bold border-b-2 transition shrink-0 cursor-pointer ${activeTab === 'blockers'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
            >
              <CheckSquare className="w-4 h-4 text-emerald-600" />
              <span>3. Blockers & Action Items</span>
              {blockers && blockers.blockers.length > 0 && (
                <span className="ml-1 px-2 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  {blockers.blockers.length} active
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('documentation')}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-bold border-b-2 transition shrink-0 cursor-pointer ${activeTab === 'documentation'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
            >
              <FileCheck2 className="w-4 h-4 text-slate-700" />
              <span>4. Documentation Generation</span>
            </button>
          </div>

          {/* Loading Placeholder */}
          {loading && !analysis && (
            <div className="bg-white p-14 rounded-2xl border border-slate-200 text-center space-y-4 shadow-xs">
              <div className="w-10 h-10 rounded-full border-3 border-indigo-600 border-t-transparent animate-spin mx-auto" />
              <div className="text-base font-bold text-slate-900">Processing Analysis Pipeline...</div>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Extracting grounded intelligence from ChromaDB vector representations across all uploaded project documents.
              </p>
            </div>
          )}

          {/* TAB 1: PROJECT SCOPE & DELIVERABLES */}
          {activeTab === 'scope' && scope && (
            <div className="space-y-6">
              {/* Project Summary Banner */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600 block">
                  Project Overview
                </span>
                <h3 className="text-xl font-bold text-slate-900">{scope.project_name}</h3>
                <p className="text-sm text-slate-700 leading-relaxed bg-slate-50/80 p-4 rounded-xl border border-slate-200/60">
                  {scope.project_summary || 'Not specified in source documents.'}
                </p>
              </div>

              {/* Project Goals */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Target className="w-4 h-4 text-blue-600" />
                  <span>Documented Project Goals & Objectives ({scope.goals.length})</span>
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {scope.goals.map((g, idx) => (
                    <div key={idx} className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/50 flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-blue-100 text-blue-800 font-bold text-xs flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <p className="text-sm font-medium text-slate-800 leading-normal">{g}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Scope Boundaries Matrix */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Included */}
                <div className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-emerald-100">
                    <span className="text-sm font-bold text-emerald-800 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      In-Scope Features ({scope.scope.included.length})
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {scope.scope.included.map((item, idx) => (
                      <li key={idx} className="text-sm text-slate-700 flex items-start gap-2 bg-emerald-50/40 p-2.5 rounded-lg border border-emerald-100">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Excluded */}
                <div className="bg-white p-5 rounded-2xl border border-rose-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-rose-100">
                    <span className="text-sm font-bold text-rose-800 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                      Explicitly Out of Scope ({scope.scope.excluded.length})
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {scope.scope.excluded.map((item, idx) => (
                      <li key={idx} className="text-sm text-slate-700 flex items-start gap-2 bg-rose-50/40 p-2.5 rounded-lg border border-rose-100">
                        <span className="text-rose-500 font-bold text-sm shrink-0">✕</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Unclear */}
                <div className="bg-white p-5 rounded-2xl border border-amber-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-amber-100">
                    <span className="text-sm font-bold text-amber-800 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                      Scope Ambiguities ({scope.scope.unclear.length})
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {scope.scope.unclear.map((item, idx) => (
                      <li key={idx} className="text-sm text-slate-700 flex items-start gap-2 bg-amber-50/40 p-2.5 rounded-lg border border-amber-100">
                        <span className="text-amber-500 font-bold text-sm shrink-0">?</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Milestones & Deliverables */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Milestones */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                  <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-indigo-600" />
                    <span>Delivery Milestones ({scope.milestones.length})</span>
                  </h4>
                  <div className="space-y-3">
                    {scope.milestones.map((m, idx) => (
                      <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm space-y-1">
                        <div className="font-bold text-slate-900 flex items-center justify-between">
                          <span>{m.name}</span>
                          <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {m.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">Deadline: <strong className="text-slate-700">{m.deadline}</strong></p>
                        {m.description && <p className="text-xs text-slate-600 mt-1">{m.description}</p>}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Deliverables */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                  <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <Layers className="w-4 h-4 text-purple-600" />
                    <span>Deliverables Baseline ({scope.deliverables.length})</span>
                  </h4>
                  <div className="space-y-3">
                    {scope.deliverables.map((d, idx) => (
                      <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm space-y-1">
                        <div className="font-bold text-slate-900 flex items-center justify-between">
                          <span>{d.name}</span>
                          <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-slate-200 text-slate-700">
                            {d.category}
                          </span>
                        </div>
                        {d.description && <p className="text-xs text-slate-600">{d.description}</p>}
                        {d.source && <p className="text-xs text-slate-400">Ref: {d.source}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Scope Empty State */}
          {activeTab === 'scope' && !scope && !loading && (
            <div className="bg-white p-14 rounded-2xl border border-slate-200 text-center space-y-4 shadow-xs">
              <Target className="w-12 h-12 text-blue-500 mx-auto" />
              <h3 className="text-lg font-bold text-slate-900">Scope Analysis Not Generated Yet</h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Extract objectives, scope boundaries, milestones, and deliverable commitments.
              </p>
              <button
                onClick={handleRunScope}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-xs transition cursor-pointer"
              >
                <Target className="w-4 h-4" />
                <span>Run Scope Agent</span>
              </button>
            </div>
          )}

          {/* TAB 2: RISK DETECTION & DELIVERY FORECASTING */}
          {activeTab === 'risk' && risk && (
            <div className="space-y-6">
              {/* Risk Score Banner */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-600 block">
                    Composite Project Risk Assessment
                  </span>
                  <h3 className="text-xl font-bold text-slate-900">Delivery Risk & Slippage Health</h3>
                  <p className="text-sm text-slate-500 max-w-2xl">
                    Calculated dynamically from detected schedule bottlenecks, unprovisioned dependencies, and technical hurdles.
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div className="text-right">
                    <div className="text-2xl font-black text-slate-900">{risk.overall_risk_score} / 100</div>
                    <div className="text-xs font-bold text-slate-500 uppercase">Composite Risk Score</div>
                  </div>
                  <span className={`text-sm font-extrabold px-3.5 py-1.5 rounded-xl border ${getRiskColor(risk.overall_risk_score, risk.overall_risk_level)}`}>
                    {risk.overall_risk_level} Risk
                  </span>
                </div>
              </div>

              {/* Identified Risks */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-600" />
                  <span>Identified Project Risks ({risk.identified_risks.length})</span>
                </h4>
                <div className="space-y-3">
                  {risk.identified_risks.map((r) => (
                    <div key={r.risk_id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 text-sm space-y-2">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="font-bold text-slate-900 text-base">
                          [{r.risk_id}] {r.title}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs px-2.5 py-0.5 rounded-md font-semibold bg-slate-200 text-slate-700">
                            {r.category}
                          </span>
                          <span className={`text-xs px-2.5 py-0.5 rounded-md font-bold border ${getRiskColor(r.risk_score, r.severity)}`}>
                            {r.severity} Severity ({r.risk_score} pts)
                          </span>
                        </div>
                      </div>
                      <p className="text-sm text-slate-700">{r.description}</p>
                      {r.mitigation && (
                        <div className="p-3 bg-emerald-50/70 border border-emerald-200/60 rounded-lg text-xs text-emerald-900">
                          <strong>Proactive Mitigation:</strong> {r.mitigation}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Risk Empty State */}
          {activeTab === 'risk' && !risk && !loading && (
            <div className="bg-white p-14 rounded-2xl border border-slate-200 text-center space-y-4 shadow-xs">
              <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto" />
              <h3 className="text-lg font-bold text-slate-900">Risk Assessment Not Generated Yet</h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Scan project files for delivery risks, dependencies, and schedule slippage.
              </p>
              <button
                onClick={handleRunRisk}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold shadow-xs transition cursor-pointer"
              >
                <AlertTriangle className="w-4 h-4" />
                <span>Run Risk Agent</span>
              </button>
            </div>
          )}

          {/* TAB 3: BLOCKERS & ACTION ITEMS */}
          {activeTab === 'blockers' && blockers && (
            <div className="space-y-6">
              {/* Active Blockers */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600" />
                  <span>Active Roadblocks & Blockers ({blockers.blockers.length})</span>
                </h4>
                {blockers.blockers.length === 0 ? (
                  <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-sm text-emerald-800">
                    ✓ No critical blockers currently logged in project documents.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {blockers.blockers.map((b) => (
                      <div key={b.blocker_id} className="p-4 rounded-xl border border-rose-200 bg-rose-50/30 text-sm space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-rose-900 text-base">[{b.blocker_id}] {b.title}</span>
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300">
                            {b.severity} Severity
                          </span>
                        </div>
                        <p className="text-sm text-slate-700">{b.description}</p>
                        {b.related_task && (
                          <div className="text-xs text-slate-500">
                            Impacted Task: <strong className="text-slate-700">{b.related_task}</strong>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Items */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-emerald-600" />
                  <span>Assigned Action Items & Tasks ({blockers.action_items.length})</span>
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {blockers.action_items.map((act) => (
                    <div key={act.action_id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 text-sm space-y-2">
                      <div className="font-bold text-slate-900 flex justify-between items-start gap-2">
                        <span>{act.task}</span>
                        <span className="text-xs bg-slate-200 text-slate-700 px-2 py-0.5 rounded font-bold shrink-0">
                          {act.priority}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 flex items-center justify-between pt-1 border-t border-slate-200/60">
                        <span>Owner: <strong className="text-slate-800">{act.assigned_to}</strong></span>
                        <span>Due: <strong className="text-slate-800">{act.deadline || 'Unspecified'}</strong></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Blocker Empty State */}
          {activeTab === 'blockers' && !blockers && !loading && (
            <div className="bg-white p-14 rounded-2xl border border-slate-200 text-center space-y-4 shadow-xs">
              <CheckSquare className="w-12 h-12 text-emerald-500 mx-auto" />
              <h3 className="text-lg font-bold text-slate-900">Blockers & Actions Not Generated Yet</h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Extract blocked tasks, unresolved decisions, and action items with owners and deadlines.
              </p>
              <button
                onClick={handleRunBlockers}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-xs transition cursor-pointer"
              >
                <CheckSquare className="w-4 h-4" />
                <span>Run Blocker Agent</span>
              </button>
            </div>
          )}
          {/* TAB 4: DOCUMENTATION GENERATION AGENT */}
          {activeTab === 'documentation' && (
            <DocumentationCenterView
              projectId={projectId}
              documents={documents}
              embedded={true}
              externalRefreshTrigger={docRefreshKey}
            />
          )}
        </>
      )}
    </div>
  );
};
