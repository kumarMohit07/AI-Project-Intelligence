import React from 'react';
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
  CheckSquare
} from 'lucide-react';
import {
  KnowledgeBaseStats,
  DocumentMetadata,
  ProjectHealthScore,
  CombinedAnalysisResponse,
  DocumentationSummary,
  AgentMonitorStatus
} from '../../types';

interface DashboardViewProps {
  projectId: string;
  projectName: string;
  stats: KnowledgeBaseStats | null;
  documents: DocumentMetadata[];
  health: ProjectHealthScore | null;
  analysis: CombinedAnalysisResponse | null;
  docSummary: DocumentationSummary | null;
  agentsStatus: AgentMonitorStatus[];
  onNavigate: (tab: string) => void;
  onSelectDocument: (docId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  stats,
  documents,
  health,
  analysis,
  docSummary,
  onNavigate,
  onSelectDocument,
}) => {
  const completedDocs = stats?.completed_documents ?? 0;
  const totalChunks = stats?.total_chunks ?? 0;
  const breakdown = stats?.document_types_breakdown || { pdf: 0, docx: 0, csv: 0, txt: 0 };

  const risks = analysis?.risk?.identified_risks || [];
  const highRisks = risks.filter((r) => ['Critical', 'High'].includes(r.severity));
  const blockers = analysis?.blockers?.blockers || [];
  const pendingActions = (analysis?.blockers?.action_items || []).filter(
    (a) => !a.status.toLowerCase().includes('completed')
  );

  const getHealthBadge = (cls: string) => {
    if (cls === 'Healthy') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (cls === 'At Risk') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (cls === 'Critical') return 'bg-rose-50 text-rose-700 border-rose-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Executive Overview</h2>
          <p className="text-sm text-slate-500 mt-1">
            Real-time project health, risk alerts, generated documentation, and multi-agent intelligence.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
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
            Composite Risk: <strong>{analysis?.risk ? `${analysis.risk.overall_risk_score}/100 (${analysis.risk.overall_risk_level})` : 'Not run yet'}</strong>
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
              {docSummary?.has_documentation
                ? docSummary.user_stories_count + docSummary.risk_register_count + docSummary.action_items_count
                : 0}
            </span>
            <span className="text-xs text-slate-500">structured artifacts</span>
          </div>
          <div className="text-[11px] text-slate-500">
            {docSummary?.has_documentation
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
              subtitle: analysis?.scope
                ? `${analysis.scope.deliverables?.length || 0} deliverables`
                : 'Scope & milestones',
              icon: Target,
              iconClass: 'text-blue-400',
            },
            {
              target: 'analysis:risk',
              title: 'Risk & Forecasting',
              subtitle: analysis?.risk
                ? `${risks.length} risks (${highRisks.length} high)`
                : 'Detect project risks',
              icon: AlertTriangle,
              iconClass: 'text-amber-400',
            },
            {
              target: 'analysis:blockers',
              title: 'Blockers & Actions',
              subtitle: analysis?.blockers
                ? `${blockers.length} blockers • ${pendingActions.length} actions`
                : 'Blockers & tasks',
              icon: CheckSquare,
              iconClass: 'text-emerald-400',
            },
            {
              target: 'analysis:documentation',
              title: 'Documentation',
              subtitle: docSummary?.has_documentation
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

      {/* Document Formats Distribution */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Documents Type</h3>
            <p className="text-xs text-slate-500">
              {completedDocs} indexed documents • {totalChunks} vector chunks • ChromaDB {stats?.embedding_model || 'Standard Semantic'}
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
