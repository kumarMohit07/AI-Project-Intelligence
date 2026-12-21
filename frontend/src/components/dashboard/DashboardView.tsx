import React, { useState } from 'react';
import {
  FileText,
  Upload,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRight,
  BrainCircuit,
  HeartPulse,
  AlertTriangle,
  FileCheck2,
  Bot,
  Target,
  CheckSquare,
  RefreshCw,
  ShieldAlert,
  Users,
  Calendar
} from 'lucide-react';
import {
  KnowledgeBaseStats,
  DocumentMetadata,
  ProjectHealthScore,
  CombinedAnalysisResponse,
  DocumentationSummary,
  DocumentationBundle,
  AgentMonitorStatus,
  PipelineStatusSummary
} from '../../types';
import { apiClient } from '../../api/client';

interface DashboardViewProps {
  projectId: string;
  projectName: string;
  stats: KnowledgeBaseStats | null;
  documents: DocumentMetadata[];
  health: ProjectHealthScore | null;
  analysis: CombinedAnalysisResponse | null;
  docSummary: DocumentationSummary | null;
  docBundle?: DocumentationBundle | null;
  pipelineStatus?: PipelineStatusSummary | null;
  agentsStatus: AgentMonitorStatus[];
  isLoading?: boolean;
  error?: string | null;
  onRefresh?: () => void;
  onNavigate: (tab: string) => void;
  onSelectDocument: (docId: string) => void;
}

interface UnifiedActionItem {
  id: string;
  title: string;
  assignedTo: string;
  dueDate: string;
  status: string;
  priority: string;
  relatedBlocker?: string;
  nextStep?: string;
  source: string;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  projectId,
  stats,
  documents,
  health,
  analysis,
  docSummary,
  docBundle,
  pipelineStatus,
  isLoading = false,
  error = null,
  onRefresh,
  onNavigate,
  onSelectDocument,
}) => {
  const [refreshingInsights, setRefreshingInsights] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const hasDocs = documents.length > 0;
  const completedDocs = stats?.completed_documents ?? 0;
  const totalChunks = stats?.total_chunks ?? 0;
  const breakdown = stats?.document_types_breakdown || { pdf: 0, docx: 0, csv: 0, txt: 0 };

  const risks = hasDocs ? (analysis?.risk?.identified_risks || []) : [];
  const registerById = new Map(
    (hasDocs ? docBundle?.risk_register || [] : []).map((r) => [r.risk_id, r])
  );
  const registerByTitle = new Map(
    (hasDocs ? docBundle?.risk_register || [] : []).map((r) => [r.risk_title.trim().toLowerCase(), r])
  );

  const highRisks = risks.filter((r) => ['Critical', 'High'].includes(r.severity));
  const mediumRisks = risks.filter((r) => r.severity === 'Medium');
  const lowRisks = risks.filter((r) => r.severity === 'Low');
  const blockers = hasDocs ? (analysis?.blockers?.blockers || []) : [];

  // Deduplicate action items across Blocker Agent and Documentation Agent
  const unifiedActions: UnifiedActionItem[] = React.useMemo(() => {
    if (!hasDocs) return [];
    const seenKeys = new Set<string>();
    const merged: UnifiedActionItem[] = [];

    const addItem = (item: UnifiedActionItem) => {
      const normTitle = item.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
      const idKey = item.id.trim().toLowerCase();
      if (seenKeys.has(`id:${idKey}`) || seenKeys.has(`title:${normTitle}`)) return;
      seenKeys.add(`id:${idKey}`);
      if (normTitle) seenKeys.add(`title:${normTitle}`);
      merged.push(item);
    };

    for (const da of docBundle?.action_items || []) {
      addItem({
        id: da.action_id,
        title: da.task_title,
        assignedTo: da.assigned_to || 'Not specified',
        dueDate: da.due_date || 'Not specified',
        status: da.status || 'Pending',
        priority: da.priority || 'Medium',
        relatedBlocker: da.related_blocker && da.related_blocker !== 'None' ? da.related_blocker : undefined,
        nextStep: da.recommended_next_step || undefined,
        source: da.source_document || 'Project Docs',
      });
    }
    for (const a of analysis?.blockers?.action_items || []) {
      addItem({
        id: a.action_id,
        title: a.task,
        assignedTo: a.assigned_to || 'Not specified',
        dueDate: a.deadline || 'Not specified',
        status: a.status || 'Pending',
        priority: a.priority || 'Medium',
        source: a.source || 'Project Docs',
      });
    }
    return merged;
  }, [hasDocs, analysis, docBundle]);

  const pendingActions = unifiedActions.filter(
    (a) => !a.status.toLowerCase().includes('completed')
  );
  const highPriorityPending = pendingActions.filter((a) =>
    ['critical', 'urgent', 'high'].includes(a.priority.toLowerCase())
  );

  const handleRefreshInsights = async () => {
    if (!hasDocs) return;
    setRefreshingInsights(true);
    setRefreshError(null);
    try {
      await apiClient.analyzeAll({ project_id: projectId, force_refresh: true });
      onRefresh?.();
    } catch (err: any) {
      setRefreshError(err?.message || 'Failed to refresh insights');
    } finally {
      setRefreshingInsights(false);
    }
  };

  const getHealthBadge = (cls: string) => {
    if (cls === 'Healthy') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (cls === 'At Risk') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (cls === 'Critical') return 'bg-rose-50 text-rose-700 border-rose-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  const getBarColor = (score?: number | null) => {
    if (score === null || score === undefined) return 'bg-slate-300';
    if (score >= 80) return 'bg-emerald-600';
    if (score >= 60) return 'bg-amber-500';
    return 'bg-rose-600';
  };

  const getSeverityBadge = (sev: string) => {
    const low = sev.toLowerCase();
    if (low === 'critical' || low === 'urgent') return 'bg-rose-50 text-rose-800 border-rose-200';
    if (low === 'high') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (low === 'medium') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  };

  const scope = hasDocs ? analysis?.scope : undefined;
  const completedTasksSnapshot = Number(health?.metrics_snapshot?.completed_tasks ?? 0);
  const totalTasksSnapshot = Number(health?.metrics_snapshot?.total_tasks ?? 0);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Executive Overview</h2>
          <p className="text-sm text-slate-500 mt-1">
            Real-time project health, risk summary, pending actions, scope coverage, and multi-agent intelligence.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {hasDocs && (
            <button
              onClick={handleRefreshInsights}
              disabled={refreshingInsights}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs sm:text-sm font-semibold transition cursor-pointer"
              title="Refresh AI agents & Project Health against latest documents"
            >
              <RefreshCw className={`w-4 h-4 text-blue-600 ${refreshingInsights ? 'animate-spin' : ''}`} />
              <span>{refreshingInsights ? 'Refreshing...' : 'Refresh Insights'}</span>
            </button>
          )}
          <button
            onClick={() => onNavigate('assistant')}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold transition cursor-pointer"
          >
            <Bot className="w-4 h-4 text-blue-600" />
            <span>Ask Assistant</span>
          </button>
          <button
            onClick={() => onNavigate('analysis')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition shadow-sm cursor-pointer"
          >
            <BrainCircuit className="w-4 h-4" />
            <span>AI Project Analysis</span>
          </button>
          <button
            onClick={() => onNavigate('documents')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold transition shadow-sm cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Documents</span>
          </button>
        </div>
      </div>

      {/* Loading, Error, and Stale Cache Banners */}
      {(error || refreshError) && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error || refreshError}</span>
          </div>
          {onRefresh && (
            <button
              onClick={onRefresh}
              className="px-3 py-1 rounded-lg bg-white border border-rose-200 font-semibold hover:bg-rose-100 transition cursor-pointer shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {hasDocs && pipelineStatus?.is_stale && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>
              <strong>Knowledge Base Updated:</strong> New or modified documents were indexed after the last AI analysis run. Refresh insights to reflect updated risks, blockers, and health scores.
            </span>
          </div>
          <button
            onClick={handleRefreshInsights}
            disabled={refreshingInsights}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold transition cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingInsights ? 'animate-spin' : ''}`} />
            <span>{refreshingInsights ? 'Updating...' : 'Refresh Now'}</span>
          </button>
        </div>
      )}

      {isLoading && documents.length === 0 && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
          <Clock className="w-4 h-4 animate-spin text-blue-600" />
          <span>Loading live workspace intelligence...</span>
        </div>
      )}

      {/* Top Executive KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Project Health Score */}
        <button
          onClick={() => onNavigate('health')}
          className="text-left bg-white p-5 rounded-xl border border-slate-200 shadow-2xs hover:border-slate-300 transition space-y-2 cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Project Health</span>
            <HeartPulse className="w-4 h-4 text-slate-500" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {health?.overall_score !== null && health?.overall_score !== undefined ? `${health.overall_score}` : 'N/A'}
            </span>
            <span className={`px-2.5 py-0.5 rounded-md text-xs font-bold border ${getHealthBadge(health?.classification || 'Unavailable')}`}>
              {health?.classification || 'Unavailable'}
            </span>
          </div>
          {health && health.overall_score !== null && (
            <div className="text-[11px] text-slate-500 flex gap-2 pt-1">
              <span>Scope: <strong>{health.scope_clarity.score ?? '-'}</strong></span>
              <span>•</span>
              <span>Time: <strong>{health.timeline_health.score ?? '-'}</strong></span>
              <span>•</span>
              <span>Block: <strong>{health.blocker_health.score ?? '-'}</strong></span>
            </div>
          )}
        </button>

        {/* High Priority Risks */}
        <button
          onClick={() => onNavigate('analysis:risk')}
          className="text-left bg-white p-5 rounded-xl border border-slate-200 shadow-2xs hover:border-slate-300 transition space-y-2 cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">High-Priority Risks</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{highRisks.length}</span>
            <span className="text-xs text-slate-500">of {risks.length} total identified</span>
          </div>
          <div className="text-[11px] text-slate-500">
            Composite Risk: <strong>{hasDocs && analysis?.risk ? `${analysis.risk.overall_risk_score}/100 (${analysis.risk.overall_risk_level})` : 'Not run yet'}</strong>
          </div>
        </button>

        {/* Critical Blockers */}
        <button
          onClick={() => onNavigate('analysis:blockers')}
          className="text-left bg-white p-5 rounded-xl border border-slate-200 shadow-2xs hover:border-slate-300 transition space-y-2 cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Blockers</span>
            <AlertCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{blockers.length}</span>
            <span className="text-xs text-slate-500">{pendingActions.length} pending action items</span>
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {blockers[0] ? blockers[0].title : 'No active blockers logged'}
          </div>
        </button>

        {/* Documentation Summary */}
        <button
          onClick={() => onNavigate('analysis:documentation')}
          className="text-left bg-white p-5 rounded-xl border border-slate-200 shadow-2xs hover:border-slate-300 transition space-y-2 cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Generated Docs</span>
            <FileCheck2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {hasDocs && docSummary?.has_documentation
                ? docSummary.user_stories_count + docSummary.risk_register_count + docSummary.action_items_count
                : 0}
            </span>
            <span className="text-xs text-slate-500">structured artifacts</span>
          </div>
          <div className="text-[11px] text-slate-500">
            {hasDocs && docSummary?.has_documentation
              ? `${docSummary.user_stories_count} Stories • ${docSummary.risk_register_count} Risks • ${docSummary.action_items_count} Actions`
              : `${documents.length} source docs (${completedDocs} indexed, ${totalChunks} chunks)`}
          </div>
        </button>
      </div>

      {/* AI Project Analysis Quick Launch Banner (Compact) */}
      <div className="bg-slate-900 text-white p-4 rounded-xl border border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-indigo-300 shrink-0" />
              <h3 className="text-sm font-bold text-white tracking-tight">AI Project Analysis</h3>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
                4 Agents
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Jump directly to any agent module.
            </p>
          </div>
          <button
            onClick={() => onNavigate('analysis')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold transition shadow-xs cursor-pointer self-start sm:self-auto shrink-0"
          >
            <span>Open AI Project Analysis</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            {
              target: 'analysis:scope',
              title: 'Scope & Deliverables',
              subtitle: hasDocs && analysis?.scope
                ? `${analysis.scope.deliverables?.length || 0} deliverables`
                : 'Scope & milestones',
              icon: Target,
              iconClass: 'text-blue-400',
            },
            {
              target: 'analysis:risk',
              title: 'Risk & Forecasting',
              subtitle: hasDocs && analysis?.risk
                ? `${risks.length} risks (${highRisks.length} high)`
                : 'Detect project risks',
              icon: AlertTriangle,
              iconClass: 'text-amber-400',
            },
            {
              target: 'analysis:blockers',
              title: 'Blockers & Actions',
              subtitle: hasDocs && analysis?.blockers
                ? `${blockers.length} blockers • ${pendingActions.length} actions`
                : 'Blockers & tasks',
              icon: CheckSquare,
              iconClass: 'text-emerald-400',
            },
            {
              target: 'analysis:documentation',
              title: 'Documentation',
              subtitle: hasDocs && docSummary?.has_documentation
                ? `${docSummary.user_stories_count} stories • ${docSummary.risk_register_count} risks`
                : 'Stories & registers',
              icon: FileCheck2,
              iconClass: 'text-indigo-300',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.target}
                onClick={() => onNavigate(item.target)}
                className="text-left px-3 py-2.5 rounded-lg border border-slate-700/80 bg-slate-800/70 hover:bg-slate-800 hover:border-blue-500/50 transition flex items-center justify-between gap-2 cursor-pointer group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-white font-semibold text-xs">
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${item.iconClass}`} />
                    <span className="truncate">{item.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-300 truncate mt-0.5">{item.subtitle}</p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-white shrink-0 transition" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Project Insights & Risk Summary Dashboard Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 5.1 Project Health Score & Dimension Breakdown */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-emerald-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Project Health &amp; Dimension Breakdown</h3>
                <p className="text-[11px] text-slate-500">
                  {health?.calculated_at ? `Updated: ${new Date(health.calculated_at).toLocaleString()}` : 'Not calculated yet'}
                </p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('health')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Health &amp; Radar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!health || health.overall_score === null || health.overall_score === undefined ? (
            <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5">
              <div className="font-semibold text-slate-800">Project Health Unavailable (Provisional)</div>
              <p>
                {health?.recommendations?.[0] || 'Upload project documents and run AI Project Analysis to calculate real Scope, Timeline, and Blocker health dimensions.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between bg-slate-50 px-4 py-3 rounded-xl border border-slate-200">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-slate-900">{health.overall_score}</span>
                  <span className="text-xs text-slate-500">/ 100 Overall</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600 font-medium">
                    Unresolved Blockers: <strong>{blockers.length}</strong>
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-md text-xs font-bold border ${getHealthBadge(health.classification)}`}>
                    {health.classification}
                  </span>
                </div>
              </div>

              {[
                { label: 'Scope Clarity', detail: health.scope_clarity },
                { label: 'Timeline Health (Risk-Adjusted)', detail: health.timeline_health },
                { label: 'Blocker Health', detail: health.blocker_health },
              ].map(({ label, detail }) => (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      {label} <span className="text-slate-400 font-normal">({Math.round(detail.weight * 100)}%)</span>
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {detail.score !== null && detail.score !== undefined ? `${detail.score}/100` : 'N/A'}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${getBarColor(detail.score)}`}
                      style={{ width: `${Math.max(0, Math.min(100, detail.score ?? 0))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 5.2 Risk Summary */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Risk Summary &amp; Mitigations</h3>
                <p className="text-[11px] text-slate-500">
                  {hasDocs && analysis?.risk
                    ? `Composite Risk: ${analysis.risk.overall_risk_score}/100 (${analysis.risk.overall_risk_level})`
                    : 'Run Risk & Forecasting agent to populate'}
                </p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('analysis:risk')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Full Risks</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
              <div className="font-bold text-base text-slate-900">{risks.length}</div>
              <div className="text-[11px] text-slate-500">Total</div>
            </div>
            <div className="p-2 rounded-lg bg-rose-50/70 border border-rose-200">
              <div className="font-bold text-base text-rose-800">{highRisks.length}</div>
              <div className="text-[11px] text-rose-700">High/Crit</div>
            </div>
            <div className="p-2 rounded-lg bg-amber-50/70 border border-amber-200">
              <div className="font-bold text-base text-amber-800">{mediumRisks.length}</div>
              <div className="text-[11px] text-amber-700">Medium</div>
            </div>
            <div className="p-2 rounded-lg bg-emerald-50/70 border border-emerald-200">
              <div className="font-bold text-base text-emerald-800">{lowRisks.length}</div>
              <div className="text-[11px] text-emerald-700">Low</div>
            </div>
          </div>

          {risks.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              {hasDocs
                ? 'No risks extracted yet. Click Refresh Insights or open Risk & Forecasting.'
                : 'Upload project documents to detect and score delivery risks.'}
            </p>
          ) : (
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {risks.slice(0, 4).map((r) => {
                const reg = registerById.get(r.risk_id) || registerByTitle.get(r.title.trim().toLowerCase());
                return (
                  <div key={r.risk_id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 truncate">
                        [{r.risk_id}] {r.title}
                      </span>
                      <span className={`px-2 py-0.5 rounded font-semibold border shrink-0 text-[11px] ${getSeverityBadge(r.severity)}`}>
                        {r.severity}
                      </span>
                    </div>
                    <p className="text-slate-600 line-clamp-2">{r.description}</p>
                    <div className="text-[11px] text-slate-700">
                      <strong className="text-slate-800">Mitigation:</strong> {r.mitigation}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-0.5">
                      <span>Owner: <strong>{reg?.risk_owner || 'Not specified'}</strong></span>
                      <span>Status: <strong>{reg?.current_status || 'Open'}</strong></span>
                      <span className="truncate">Ref: {(r.sources && r.sources.length > 0 ? r.sources.join(', ') : reg?.source_document) || 'Workspace Docs'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 5.3 Action Items & 5.4 Scope Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 5.3 Deduplicated Action Items */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-blue-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Pending &amp; Priority Action Items</h3>
                <p className="text-[11px] text-slate-500">
                  {pendingActions.length} pending ({highPriorityPending.length} high/urgent priority) • Deduplicated across agents
                </p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('analysis:blockers')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>All Actions</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {pendingActions.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              {hasDocs ? 'No pending action items found in current workspace analysis.' : 'Upload task trackers or meeting notes to extract assigned action items.'}
            </p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {pendingActions.slice(0, 6).map((act) => (
                <div key={act.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      [{act.id}] {act.title}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${getSeverityBadge(act.priority)}`}>
                        {act.priority}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-slate-700">
                        {act.status}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                    <span>Owner: <strong>{act.assignedTo}</strong></span>
                    <span>Due: <strong>{act.dueDate}</strong></span>
                    {act.relatedBlocker && <span className="text-rose-700">Blocker: {act.relatedBlocker}</span>}
                  </div>
                  {act.nextStep && (
                    <div className="text-[11px] text-slate-500 truncate">
                      Next: {act.nextStep}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 5.4 Scope Summary */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-indigo-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Scope, Deliverables &amp; Milestones</h3>
                <p className="text-[11px] text-slate-500">
                  {scope ? scope.project_name : 'Scope & Deliverable Extraction summary'}
                </p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('analysis:scope')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Full Scope</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!scope ? (
            <p className="text-xs text-slate-500 py-4">
              {hasDocs ? 'Run Scope & Deliverables agent to summarize project objectives, milestones, and owners.' : 'Upload project charter, SRS, or proposals to extract project scope.'}
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              {scope.goals.length > 0 && (
                <div>
                  <div className="font-semibold text-slate-800 mb-1">Key Objectives ({scope.goals.length})</div>
                  <ul className="space-y-1 text-slate-600">
                    {scope.goals.slice(0, 3).map((g, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="text-blue-600 font-bold">•</span>
                        <span className="line-clamp-1">{g}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="font-bold text-slate-900">{scope.scope?.included?.length ?? 0}</div>
                  <div className="text-[11px] text-slate-500">In-Scope Items</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="font-bold text-slate-900">{scope.deliverables?.length ?? 0}</div>
                  <div className="text-[11px] text-slate-500">Deliverables</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="font-bold text-slate-900">
                    {totalTasksSnapshot > 0 ? `${completedTasksSnapshot}/${totalTasksSnapshot}` : scope.milestones?.length ?? 0}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {totalTasksSnapshot > 0 ? 'Tasks Done' : 'Milestones'}
                  </div>
                </div>
              </div>

              {scope.milestones.length > 0 && (
                <div>
                  <div className="font-semibold text-slate-800 mb-1 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    <span>Timeline &amp; Milestones</span>
                  </div>
                  <div className="space-y-1">
                    {scope.milestones.slice(0, 3).map((m, idx) => (
                      <div key={idx} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200">
                        <span className="font-medium text-slate-800 truncate pr-2">{m.name}</span>
                        <span className="text-[11px] text-slate-500 shrink-0">{m.deadline} • {m.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {scope.responsibilities.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap pt-1 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                    <Users className="w-3.5 h-3.5" /> Owners:
                  </span>
                  {scope.responsibilities.slice(0, 5).map((r, i) => (
                    <span key={i} className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium">
                      {r.person_or_role}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Document Formats Distribution */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Documents Type</h3>
            <p className="text-xs text-slate-500">
              {completedDocs} indexed documents • {totalChunks} vector chunks • ChromaDB {stats?.embedding_model || 'Standard Semantic'}
              {stats?.last_kb_updated_at ? ` • Last KB Update: ${new Date(stats.last_kb_updated_at).toLocaleString()}` : ''}
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-1 rounded-lg self-start sm:self-auto">
            {documents.length} Total Documents
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { type: 'PDF', count: breakdown.pdf || 0, label: 'Proposals & SRS' },
            { type: 'DOCX', count: breakdown.docx || 0, label: 'Requirements & Notes' },
            { type: 'XLSX', count: breakdown.xlsx || 0, label: 'Workbooks & Trackers' },
            { type: 'CSV', count: breakdown.csv || 0, label: 'Task Lists & Data' },
            { type: 'TXT', count: breakdown.txt || 0, label: 'Sprint Updates & Logs' },
          ].map((item) => (
            <div key={item.type} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded font-mono font-bold bg-white border border-slate-200 text-slate-800 text-xs">
                  {item.type}
                </span>
                <span className="text-lg font-bold text-slate-900">{item.count}</span>
              </div>
              <span className="text-xs text-slate-500 font-medium">{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Documents Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Uploaded Documents</h3>
            <p className="text-xs text-slate-500 mt-0.5">Click any document to inspect extracted text chunks.</p>
          </div>
          <button
            onClick={() => onNavigate('documents')}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 transition cursor-pointer"
          >
            <span>Manage Files</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {documents.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <FileText className="w-9 h-9 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">No documents uploaded in this workspace</div>
            <button
              onClick={() => onNavigate('documents')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Upload Documents</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold text-xs uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-5">Filename</th>
                  <th className="py-3 px-5">Type</th>
                  <th className="py-3 px-5">Size</th>
                  <th className="py-3 px-5">Chunks</th>
                  <th className="py-3 px-5">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {documents.slice(0, 6).map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-5 font-medium text-slate-900 max-w-[240px] truncate">{doc.filename}</td>
                    <td className="py-3 px-5">
                      <span className="px-2 py-0.5 rounded font-mono uppercase text-xs font-semibold bg-slate-100 text-slate-700">
                        {doc.file_type}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-slate-600 text-xs">{doc.file_size_readable}</td>
                    <td className="py-3 px-5 text-slate-800 font-semibold text-xs">{doc.chunk_count}</td>
                    <td className="py-3 px-5">
                      {doc.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-xs font-semibold border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" /> Indexed
                        </span>
                      ) : doc.status === 'failed' ? (
                        <span className="inline-flex items-center gap-1 text-rose-700 bg-rose-50 px-2 py-0.5 rounded text-xs font-semibold border border-rose-200">
                          <AlertCircle className="w-3 h-3" /> Failed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 bg-amber-50 px-2 py-0.5 rounded text-xs font-semibold border border-amber-200">
                          <Clock className="w-3 h-3 animate-spin" /> Processing
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        onClick={() => onSelectDocument(doc.id)}
                        className="text-slate-700 hover:text-slate-900 font-semibold text-xs underline cursor-pointer"
                      >
                        Inspect Chunks
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
