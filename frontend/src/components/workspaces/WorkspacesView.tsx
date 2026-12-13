import React, { useState } from 'react';
import {
  FolderKanban,
  Plus,
  Trash2,
  CheckCircle2,
  FileText,
  Layers,
  HeartPulse,
  ArrowRight,
  AlertCircle
} from 'lucide-react';
import { ProjectWorkspaceSummary, PortfolioHealthSummary } from '../../types';
import { apiClient } from '../../api/client';

interface WorkspacesViewProps {
  projects: ProjectWorkspaceSummary[];
  activeProjectId: string;
  portfolioHealth: PortfolioHealthSummary | null;
  onSelectProject: (projectId: string) => void;
  onRefresh: () => Promise<void>;
  onNavigate: (tab: string) => void;
}

export const WorkspacesView: React.FC<WorkspacesViewProps> = ({
  projects,
  activeProjectId,
  portfolioHealth,
  onSelectProject,
  onRefresh,
  onNavigate,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setErrorMsg(null);
    try {
      const created = await apiClient.createProject(name.trim(), description.trim());
      setName('');
      setDescription('');
      setShowForm(false);
      await onRefresh();
      onSelectProject(created.id);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create workspace');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string, projName: string) => {
    if (!confirm(`Delete workspace "${projName}"? Documents in this workspace remain unlinked.`)) return;
    try {
      await apiClient.deleteProject(id);
      if (activeProjectId === id) {
        onSelectProject('default');
      }
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not delete workspace');
    }
  };

  const getHealthBadge = (score: number | null | undefined, status: string) => {
    if (score === null || score === undefined || status === 'Unavailable') {
      return 'bg-slate-100 text-slate-600 border-slate-200';
    }
    if (score >= 80) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (score >= 60) return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-rose-50 text-rose-700 border-rose-200';
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Project Workspaces</h2>
          <p className="text-sm text-slate-500 mt-1">
            Organize isolated project knowledge bases, multi-agent analysis, documentation, and health tracking per workspace.
          </p>
        </div>

        <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition shadow-sm cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Workspace</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Portfolio Health Aggregation Card */}
      {portfolioHealth && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              <HeartPulse className="w-4 h-4 text-emerald-600" />
              <span>Portfolio Health Summary</span>
            </div>
            <p className="text-xs text-slate-600 max-w-2xl">
              {portfolioHealth.aggregation_method}
            </p>
          </div>
          <div className="flex items-center gap-4 shrink-0 bg-slate-50 px-4 py-3 rounded-xl border border-slate-200">
            <div className="text-right">
              <div className="text-xl font-bold text-slate-900">
                {portfolioHealth.portfolio_score !== null && portfolioHealth.portfolio_score !== undefined
                  ? `${portfolioHealth.portfolio_score}/100`
                  : 'Unavailable'}
              </div>
              <div className="text-xs text-slate-500">
                {portfolioHealth.evaluated_projects_count} evaluated / {portfolioHealth.unavailable_projects_count} pending data
              </div>
            </div>
            <span className={`px-3 py-1 rounded-lg text-xs font-bold border ${getHealthBadge(portfolioHealth.portfolio_score, portfolioHealth.portfolio_classification)}`}>
              {portfolioHealth.portfolio_classification}
            </span>
          </div>
        </div>
      )}

      {/* Create Workspace Form */}
      {showForm && (
        <form onSubmit={handleCreate} className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Create Isolated Project Workspace</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Workspace Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mobile Banking Rewrite Q2"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-hidden focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief scope or team context..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-hidden focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || !name.trim()}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {creating ? 'Creating...' : 'Create Workspace'}
            </button>
          </div>
        </form>
      )}

      {/* Workspace Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {projects.map((proj) => {
          const isActive = proj.id === activeProjectId;
          return (
            <div
              key={proj.id}
              className={`bg-white rounded-xl border p-5 flex flex-col justify-between space-y-4 transition ${
                isActive ? 'border-slate-900 ring-1 ring-slate-900/10 shadow-xs' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${isActive ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}>
                      <FolderKanban className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate" title={proj.name}>
                        {proj.name}
                      </h3>
                      <span className="text-xs font-mono text-slate-400">{proj.id}</span>
                    </div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-md text-xs font-bold border shrink-0 ${getHealthBadge(proj.health_score, proj.health_status)}`}>
                    {proj.health_score !== null && proj.health_score !== undefined
                      ? `${proj.health_score}/100`
                      : proj.health_status}
                  </span>
                </div>

                <p className="text-xs text-slate-600 line-clamp-2 min-h-[2rem]">
                  {proj.description || 'Isolated project workspace for document ingestion, RAG analysis, and risk scoring.'}
                </p>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    <span><strong className="text-slate-900">{proj.document_count}</strong> docs</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <Layers className="w-3.5 h-3.5 text-slate-400" />
                    <span><strong className="text-slate-900">{proj.total_chunks}</strong> chunks</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className={`px-2 py-0.5 rounded font-medium ${proj.has_analysis ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {proj.has_analysis ? 'Agents Analyzed' : 'Analysis Pending'}
                  </span>
                  <span className={`px-2 py-0.5 rounded font-medium ${proj.has_documentation ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {proj.has_documentation ? 'Docs Generated' : 'Docs Pending'}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                {isActive ? (
                  <button
                    onClick={() => onNavigate('dashboard')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Active Workspace</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      onSelectProject(proj.id);
                      onNavigate('dashboard');
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition"
                  >
                    <span>Switch Workspace</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}

                {proj.id !== 'default' && (
                  <button
                    onClick={() => handleDelete(proj.id, proj.name)}
                    className="p-2 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    title="Delete workspace"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
