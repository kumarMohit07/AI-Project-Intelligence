import React, { useState, useEffect } from 'react';
import {
  FileCheck2,
  Sparkles,
  Download,
  Copy,
  Check,
  Search,
  Pencil,
  Trash2,
  AlertTriangle,
  CheckSquare,
  BookOpen,
  Eye,
  X,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import {
  DocumentationBundle,
  UserStoryRecord,
  RiskRegisterRecord,
  ActionItemRecord,
  DocumentMetadata
} from '../../types';
import { apiClient } from '../../api/client';

interface DocumentationCenterViewProps {
  projectId: string;
  documents: DocumentMetadata[];
  embedded?: boolean;
  externalRefreshTrigger?: number;
}

export const DocumentationCenterView: React.FC<DocumentationCenterViewProps> = ({
  projectId,
  documents,
  embedded = false,
  externalRefreshTrigger = 0,
}) => {
  const [activeTab, setActiveTab] = useState<'user_stories' | 'risk_register' | 'action_items'>('user_stories');
  const [bundle, setBundle] = useState<DocumentationBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Modals
  const [evidenceModal, setEvidenceModal] = useState<{ title: string; source: string; items: string[] } | null>(null);
  const [editStory, setEditStory] = useState<UserStoryRecord | null>(null);
  const [editRisk, setEditRisk] = useState<RiskRegisterRecord | null>(null);
  const [editAction, setEditAction] = useState<ActionItemRecord | null>(null);

  useEffect(() => {
    loadBundle();
  }, [projectId, externalRefreshTrigger]);

  const loadBundle = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await apiClient.getDocumentationBundle(projectId);
      setBundle(data);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const hasManualEdits = Boolean(
    bundle &&
      (bundle.user_stories.some((u) => u.manually_edited) ||
        bundle.risk_register.some((r) => r.manually_edited) ||
        bundle.action_items.some((a) => a.manually_edited))
  );

  const handleGenerate = async (target: 'all' | 'user_stories' | 'risk_register' | 'action_items') => {
    if (documents.length === 0) {
      setErrorMsg('Please upload project documents first before generating documentation.');
      return;
    }

    let overwrite = false;
    if (hasManualEdits) {
      const overwriteChoice = confirm(
        'You have manually edited records in this workspace.\n\nClick OK to keep your manual edits safe while regenerating other drafts, or Cancel to abort.'
      );
      if (!overwriteChoice) return;
      overwrite = false;
    }

    setGenerating(true);
    setErrorMsg(null);
    try {
      const updated = await apiClient.generateDocumentation({
        project_id: projectId,
        doc_types: [target],
        overwrite_manual: overwrite,
      });
      setBundle(updated);
    } catch (err: any) {
      setErrorMsg(`Generation failed: ${err.message}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleCopyTabAll = () => {
    if (!bundle) return;
    let text = '';
    if (activeTab === 'user_stories') {
      text = bundle.user_stories
        .map((u) => `[${u.story_id}] ${u.story_title}\n${u.description}\nAcceptance Criteria:\n- ${u.acceptance_criteria.join('\n- ')}\nSource: ${u.source_document}`)
        .join('\n\n');
    } else if (activeTab === 'risk_register') {
      text = bundle.risk_register
        .map((r) => `[${r.risk_id}] ${r.risk_title} (${r.severity} | ${r.risk_category} | ${r.origin_type})\nOwner: ${r.risk_owner}\nMitigation: ${r.mitigation_strategy}\nSource: ${r.source_document}`)
        .join('\n\n');
    } else {
      text = bundle.action_items
        .map((a) => `[${a.action_id}] ${a.task_title} | Owner: ${a.assigned_to} | Due: ${a.due_date} | Status: ${a.status}\nNext Step: ${a.recommended_next_step}`)
        .join('\n\n');
    }
    handleCopyText('all-tab', text);
  };

  const handleSaveStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStory) return;
    try {
      const updated = await apiClient.updateUserStory(
        editStory.story_id,
        {
          story_title: editStory.story_title,
          description: editStory.description,
          priority: editStory.priority,
          status: editStory.status,
          related_module: editStory.related_module,
          acceptance_criteria: editStory.acceptance_criteria,
        },
        projectId
      );
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              user_stories: prev.user_stories.map((s) => (s.story_id === updated.story_id ? updated : s)),
            }
          : prev
      );
      setEditStory(null);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteStory = async (id: string) => {
    if (!confirm(`Delete user story ${id}?`)) return;
    try {
      await apiClient.deleteUserStory(id, projectId);
      setBundle((prev) => (prev ? { ...prev, user_stories: prev.user_stories.filter((s) => s.story_id !== id) } : prev));
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSaveRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRisk) return;
    try {
      const updated = await apiClient.updateRiskRecord(
        editRisk.risk_id,
        {
          risk_title: editRisk.risk_title,
          risk_description: editRisk.risk_description,
          risk_category: editRisk.risk_category,
          severity: editRisk.severity,
          risk_owner: editRisk.risk_owner,
          mitigation_strategy: editRisk.mitigation_strategy,
          current_status: editRisk.current_status,
        },
        projectId
      );
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              risk_register: prev.risk_register.map((r) => (r.risk_id === updated.risk_id ? updated : r)),
            }
          : prev
      );
      setEditRisk(null);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteRisk = async (id: string) => {
    if (!confirm(`Delete risk record ${id}?`)) return;
    try {
      await apiClient.deleteRiskRecord(id, projectId);
      setBundle((prev) => (prev ? { ...prev, risk_register: prev.risk_register.filter((r) => r.risk_id !== id) } : prev));
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSaveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAction) return;
    try {
      const updated = await apiClient.updateActionItem(
        editAction.action_id,
        {
          task_title: editAction.task_title,
          assigned_to: editAction.assigned_to,
          due_date: editAction.due_date,
          priority: editAction.priority,
          status: editAction.status,
          recommended_next_step: editAction.recommended_next_step,
        },
        projectId
      );
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              action_items: prev.action_items.map((a) => (a.action_id === updated.action_id ? updated : a)),
            }
          : prev
      );
      setEditAction(null);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteAction = async (id: string) => {
    if (!confirm(`Delete action item ${id}?`)) return;
    try {
      await apiClient.deleteActionItem(id, projectId);
      setBundle((prev) => (prev ? { ...prev, action_items: prev.action_items.filter((a) => a.action_id !== id) } : prev));
    } catch (err: any) {
      alert(err.message);
    }
  };

  const q = searchTerm.trim().toLowerCase();
  const filteredStories = (bundle?.user_stories || []).filter((s) => {
    const matchQ = !q || s.story_title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q) || s.user_role.toLowerCase().includes(q);
    const matchP = priorityFilter === 'all' || s.priority.toLowerCase() === priorityFilter;
    const matchS = statusFilter === 'all' || s.status.toLowerCase() === statusFilter;
    return matchQ && matchP && matchS;
  });

  const filteredRisks = (bundle?.risk_register || []).filter((r) => {
    const matchQ = !q || r.risk_title.toLowerCase().includes(q) || r.risk_description.toLowerCase().includes(q) || r.risk_owner.toLowerCase().includes(q);
    const matchP = priorityFilter === 'all' || r.severity.toLowerCase() === priorityFilter;
    const matchS = statusFilter === 'all' || r.current_status.toLowerCase() === statusFilter;
    return matchQ && matchP && matchS;
  });

  const filteredActions = (bundle?.action_items || []).filter((a) => {
    const matchQ = !q || a.task_title.toLowerCase().includes(q) || a.assigned_to.toLowerCase().includes(q) || a.description.toLowerCase().includes(q);
    const matchP = priorityFilter === 'all' || a.priority.toLowerCase() === priorityFilter;
    const matchS = statusFilter === 'all' || a.status.toLowerCase() === statusFilter;
    return matchQ && matchP && matchS;
  });

  const getSeverityBadge = (sev: string) => {
    const low = sev.toLowerCase();
    if (low === 'critical' || low === 'urgent') return 'bg-rose-50 text-rose-800 border-rose-200';
    if (low === 'high') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (low === 'medium') return 'bg-slate-100 text-slate-700 border-slate-200';
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  };

  return (
    <div className={embedded ? 'space-y-5 font-sans' : 'space-y-6 max-w-7xl mx-auto pb-12'}>
      {/* Header */}
      <div className={`flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 ${embedded ? 'bg-white p-5 rounded-xl border border-slate-200 shadow-2xs' : 'pb-4 border-b border-slate-200'}`}>
        <div>
          {embedded ? (
            <h3 className="text-base font-bold text-slate-900 tracking-tight">Agent 4: Documentation Generation Center</h3>
          ) : (
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Documentation Center</h2>
          )}
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Automated User Stories, Risk Register, Action Items, and Missing Documentation insights powered by Agent 4.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            onClick={() => handleGenerate('all')}
            disabled={generating || documents.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition shadow-sm"
          >
            <Sparkles className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
            <span>{generating ? 'Generating...' : bundle ? 'Regenerate All Docs' : 'Generate All Docs'}</span>
          </button>

          <button
            onClick={() => handleGenerate(activeTab)}
            disabled={generating || documents.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-semibold cursor-pointer transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
            <span>Regenerate Tab</span>
          </button>

          {bundle && (
            <>
              <button
                onClick={handleCopyTabAll}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer transition"
              >
                {copiedKey === 'all-tab' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Copy</span>
              </button>

              <a
                href={apiClient.getExportCsvUrl(projectId, activeTab)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </a>

              <a
                href={apiClient.getExportPdfUrl(projectId, 'all')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PDF Report</span>
              </a>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Missing Documentation Banner */}
      {bundle && bundle.missing_documentation.length > 0 && (
        <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Missing Documentation Gaps ({bundle.missing_documentation.length})</span>
            </div>
            <span className="text-xs text-slate-500">
              Last generated: {new Date(bundle.updated_at || bundle.generated_at).toLocaleString()}
            </span>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs text-amber-950">
            {bundle.missing_documentation.map((gap, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="font-bold text-amber-700">•</span>
                <span>{gap}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Empty State */}
      {!loading && !bundle && (
        <div className="bg-white p-14 rounded-xl border border-slate-200 text-center space-y-4">
          <FileCheck2 className="w-10 h-10 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">No Generated Documentation Yet</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Run the Documentation Generation Agent to synthesize User Stories, Risk Register, and Action Items from your uploaded documents.
            </p>
          </div>
          <button
            onClick={() => handleGenerate('all')}
            disabled={generating || documents.length === 0}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition"
          >
            <Sparkles className="w-4 h-4" />
            <span>Generate Documentation</span>
          </button>
        </div>
      )}

      {/* Tabs + Search/Filters + Content */}
      {bundle && (
        <>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex gap-2 overflow-x-auto">
              {[
                { id: 'user_stories' as const, label: 'User Stories', count: bundle.user_stories.length, icon: BookOpen },
                { id: 'risk_register' as const, label: 'Risk Register', count: bundle.risk_register.length, icon: AlertTriangle },
                { id: 'action_items' as const, label: 'Action Items', count: bundle.action_items.length, icon: CheckSquare },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      setActiveTab(t.id);
                      setPriorityFilter('all');
                      setStatusFilter('all');
                    }}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition shrink-0 cursor-pointer ${
                      active ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[11px] ${active ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-700'}`}>
                      {t.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search records..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-hidden focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
              >
                <option value="all">{activeTab === 'risk_register' ? 'All Severities' : 'All Priorities'}</option>
                <option value="critical">Critical</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
              >
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="pending">Pending</option>
                <option value="in progress">In Progress</option>
                <option value="blocked">Blocked</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          {/* TAB 1: USER STORIES */}
          {activeTab === 'user_stories' && (
            <div className="space-y-3">
              {filteredStories.map((s) => (
                <div key={s.story_id} className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">{s.story_id}</span>
                        <h4 className="text-sm font-bold text-slate-900">{s.story_title}</h4>
                        {s.is_ai_suggested && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                            AI Suggested
                          </span>
                        )}
                        {s.manually_edited && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Manually Edited
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-800 bg-slate-50 px-3.5 py-2.5 rounded-lg border border-slate-200/80">
                        {s.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`px-2 py-0.5 rounded text-xs font-bold border ${getSeverityBadge(s.priority)}`}>
                        {s.priority}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-700">
                        {s.status}
                      </span>
                      <button
                        onClick={() => handleCopyText(s.story_id, `${s.story_id}: ${s.description}`)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                        title="Copy story"
                      >
                        {copiedKey === s.story_id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => setEditStory({ ...s })}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                        title="Edit user story"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteStory(s.story_id)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Delete user story"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {s.acceptance_criteria.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Acceptance Criteria</span>
                      <ul className="space-y-1 text-xs text-slate-700">
                        {s.acceptance_criteria.map((ac, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="text-emerald-600 font-bold">✓</span>
                            <span>{ac}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
                    <span>Module: <strong className="text-slate-700">{s.related_module}</strong> • Role: <strong className="text-slate-700">{s.user_role}</strong></span>
                    <span>Source: <strong className="text-slate-700">{s.source_document}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 2: RISK REGISTER */}
          {activeTab === 'risk_register' && (
            <div className="space-y-3">
              {filteredRisks.map((r) => (
                <div key={r.risk_id} className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">{r.risk_id}</span>
                        <h4 className="text-sm font-bold text-slate-900">{r.risk_title}</h4>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${r.origin_type === 'AI-Predicted' ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                          {r.origin_type}
                        </span>
                        {r.manually_edited && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">Edited</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{r.risk_description}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-700">{r.risk_category}</span>
                      <span className={`px-2 py-0.5 rounded text-xs font-bold border ${getSeverityBadge(r.severity)}`}>{r.severity}</span>
                      <button
                        onClick={() => setEvidenceModal({ title: `${r.risk_id}: ${r.risk_title}`, source: r.source_document, items: r.evidence })}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                        title="View source evidence"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setEditRisk({ ...r })}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                        title="Edit risk"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteRisk(r.risk_id)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Delete risk"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-100 text-emerald-950">
                      <strong>Mitigation:</strong> {r.mitigation_strategy}
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
                      <strong>Contingency:</strong> {r.contingency_plan}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
                    <span>
                      Owner: <strong className="text-slate-800">{r.risk_owner}</strong> • Probability: <strong>{r.probability}</strong> • Impact: <strong>{r.impact}</strong> • Status: <strong>{r.current_status}</strong>
                    </span>
                    <span>Source: <strong className="text-slate-700">{r.source_document}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 3: ACTION ITEMS */}
          {activeTab === 'action_items' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase font-bold">
                  <tr>
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Task & Next Step</th>
                    <th className="py-3 px-4">Owner</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {filteredActions.map((a) => (
                    <tr key={a.action_id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{a.action_id}</td>
                      <td className="py-3 px-4 max-w-md space-y-1">
                        <div className="font-semibold text-slate-900">
                          {a.task_title}
                          {a.manually_edited && <span className="ml-2 text-[10px] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-200">Edited</span>}
                        </div>
                        <div className="text-slate-500">{a.recommended_next_step}</div>
                      </td>
                      <td className="py-3 px-4 font-medium">{a.assigned_to}</td>
                      <td className="py-3 px-4 font-mono">{a.due_date}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded font-bold border ${getSeverityBadge(a.priority)}`}>{a.priority}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">{a.status}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-500">{a.source_document}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button onClick={() => setEditAction({ ...a })} className="p-1.5 rounded hover:bg-slate-100 text-slate-500 cursor-pointer" title="Edit">
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => handleDeleteAction(a.action_id)} className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer" title="Delete">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Evidence Modal */}
      {evidenceModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">{evidenceModal.title}</h3>
              <button onClick={() => setEvidenceModal(null)} className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-500">Source: <strong>{evidenceModal.source}</strong></div>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {evidenceModal.items.map((ev, i) => (
                <div key={i} className="p-3 rounded-lg bg-slate-50 border border-slate-200 font-mono text-xs text-slate-700">
                  {ev}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Edit User Story Modal */}
      {editStory && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveStory} className="bg-white rounded-xl border border-slate-200 max-w-xl w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Edit User Story ({editStory.story_id})</h3>
              <button type="button" onClick={() => setEditStory(null)} className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Title</label>
                <input className="w-full p-2 border border-slate-300 rounded-lg" value={editStory.story_title} onChange={(e) => setEditStory({ ...editStory, story_title: e.target.value })} />
              </div>
              <div>
                <label className="font-semibold block mb-1">Description</label>
                <textarea rows={3} className="w-full p-2 border border-slate-300 rounded-lg" value={editStory.description} onChange={(e) => setEditStory({ ...editStory, description: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Priority</label>
                  <select className="w-full p-2 border border-slate-300 rounded-lg" value={editStory.priority} onChange={(e) => setEditStory({ ...editStory, priority: e.target.value })}>
                    <option>High</option><option>Medium</option><option>Low</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Status</label>
                  <select className="w-full p-2 border border-slate-300 rounded-lg" value={editStory.status} onChange={(e) => setEditStory({ ...editStory, status: e.target.value })}>
                    <option>Draft</option><option>Planned</option><option>In Progress</option><option>In Review</option><option>Completed</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditStory(null)} className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Risk Modal */}
      {editRisk && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveRisk} className="bg-white rounded-xl border border-slate-200 max-w-xl w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Edit Risk Record ({editRisk.risk_id})</h3>
              <button type="button" onClick={() => setEditRisk(null)} className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Title</label>
                <input className="w-full p-2 border border-slate-300 rounded-lg" value={editRisk.risk_title} onChange={(e) => setEditRisk({ ...editRisk, risk_title: e.target.value })} />
              </div>
              <div>
                <label className="font-semibold block mb-1">Mitigation Strategy</label>
                <textarea rows={2} className="w-full p-2 border border-slate-300 rounded-lg" value={editRisk.mitigation_strategy} onChange={(e) => setEditRisk({ ...editRisk, mitigation_strategy: e.target.value })} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Severity</label>
                  <select className="w-full p-2 border border-slate-300 rounded-lg" value={editRisk.severity} onChange={(e) => setEditRisk({ ...editRisk, severity: e.target.value })}>
                    <option>Critical</option><option>High</option><option>Medium</option><option>Low</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Owner</label>
                  <input className="w-full p-2 border border-slate-300 rounded-lg" value={editRisk.risk_owner} onChange={(e) => setEditRisk({ ...editRisk, risk_owner: e.target.value })} />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Status</label>
                  <select className="w-full p-2 border border-slate-300 rounded-lg" value={editRisk.current_status} onChange={(e) => setEditRisk({ ...editRisk, current_status: e.target.value })}>
                    <option>Open</option><option>Mitigated</option><option>Closed</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditRisk(null)} className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Action Item Modal */}
      {editAction && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveAction} className="bg-white rounded-xl border border-slate-200 max-w-xl w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Edit Action Item ({editAction.action_id})</h3>
              <button type="button" onClick={() => setEditAction(null)} className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Task Title</label>
                <input className="w-full p-2 border border-slate-300 rounded-lg" value={editAction.task_title} onChange={(e) => setEditAction({ ...editAction, task_title: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Owner</label>
                  <input className="w-full p-2 border border-slate-300 rounded-lg" value={editAction.assigned_to} onChange={(e) => setEditAction({ ...editAction, assigned_to: e.target.value })} />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Due Date</label>
                  <input className="w-full p-2 border border-slate-300 rounded-lg" value={editAction.due_date} onChange={(e) => setEditAction({ ...editAction, due_date: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Priority</label>
                  <select className="w-full p-2 border border-slate-300 rounded-lg" value={editAction.priority} onChange={(e) => setEditAction({ ...editAction, priority: e.target.value })}>
                    <option>Urgent</option><option>High</option><option>Medium</option><option>Low</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Status</label>
                  <select className="w-full p-2 border border-slate-300 rounded-lg" value={editAction.status} onChange={(e) => setEditAction({ ...editAction, status: e.target.value })}>
                    <option>Pending</option><option>In Progress</option><option>Blocked</option><option>Completed</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditAction(null)} className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer">Save Changes</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
