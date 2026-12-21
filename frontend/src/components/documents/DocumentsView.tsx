import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  FileText,
  Trash2,
  Download,
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  X,
  FileSpreadsheet,
  FileCode,
  FileCheck,
  FileCheck2,
  BrainCircuit,
  Target,
  AlertTriangle,
  CheckSquare,
  ArrowRight,
  RefreshCw,
  RotateCcw,
  Info
} from 'lucide-react';
import { DocumentMetadata, DocumentDetailResponse, CombinedAnalysisResponse } from '../../types';
import { apiClient } from '../../api/client';

interface DocumentsViewProps {
  projectId: string;
  documents: DocumentMetadata[];
  onRefresh: () => void;
  selectedDocId: string | null;
  onClearSelectedDoc: () => void;
  onNavigate?: (tab: string) => void;
}

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  projectId,
  documents,
  onRefresh,
  selectedDocId,
  onClearSelectedDoc,
  onNavigate,
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [runningAgent, setRunningAgent] = useState<'scope' | 'risk' | 'blockers' | 'documentation' | 'all' | null>(null);
  const [latestAnalysis, setLatestAnalysis] = useState<CombinedAnalysisResponse | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null);
  const [refreshWarning, setRefreshWarning] = useState<string | null>(null);
  const [autoRefreshOnUpload, setAutoRefreshOnUpload] = useState<boolean>(true);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [retryingDocId, setRetryingDocId] = useState<string | null>(null);
  const [detailModal, setDetailModal] = useState<DocumentDetailResponse | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-load details if selectedDocId was passed
  useEffect(() => {
    if (selectedDocId) {
      loadDetails(selectedDocId);
    }
  }, [selectedDocId]);

  // Load existing analysis if already performed
  useEffect(() => {
    if (documents.length > 0) {
      loadLatestAnalysis();
    } else {
      setLatestAnalysis(null);
    }
  }, [documents.length, projectId]);

  const loadLatestAnalysis = async () => {
    try {
      const data = await apiClient.getAnalysisResults(projectId);
      if (data && (data.scope || data.risk || data.blockers)) {
        setLatestAnalysis(data);
      } else {
        setLatestAnalysis(null);
      }
    } catch (err) {
      console.warn('Could not load cached analysis:', err);
    }
  };

  const loadDetails = async (id: string) => {
    try {
      const data = await apiClient.getDocumentDetails(id);
      setDetailModal(data);
    } catch (err: any) {
      alert(`Could not load document chunks: ${err.message}`);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    await uploadFiles(Array.from(files));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const uploadFiles = async (fileList: File[]) => {
    setIsUploading(true);
    setUploadError(null);
    setUploadSuccess(null);
    setDuplicateNotice(null);
    setRefreshWarning(null);
    setUploadStage(
      autoRefreshOnUpload
        ? 'Uploaded → Validating & Deduplicating → Extracting & Embedding → Updating Agents & Health'
        : 'Uploaded → Validating & Deduplicating → Extracting & Generating Embeddings'
    );

    try {
      const resp = await apiClient.uploadDocuments(fileList, projectId, autoRefreshOnUpload);
      if (resp.failed.length > 0) {
        const errDetails = resp.failed.map((f) => `${f.filename}: ${f.error}`).join(' | ');
        setUploadError(`Some files failed safely without affecting existing knowledge base: ${errDetails}`);
      }
      if (resp.skipped_duplicates && resp.skipped_duplicates.length > 0) {
        const dupNames = resp.skipped_duplicates.map((d) => `${d.filename} (v${d.version ?? 1})`).join(', ');
        setDuplicateNotice(
          `Identical content detected (SHA-256 match) for: ${dupNames}. Preserved existing embeddings without duplicate indexing.`
        );
      }
      if (resp.successful.length > 0) {
        const updCount = resp.updated_versions?.length ?? 0;
        const newCount = resp.successful.length - updCount;
        const syncNote =
          resp.analysis_refresh_status === 'refreshed'
            ? 'AI agents & Project Health automatically refreshed.'
            : resp.analysis_refresh_status === 'stale'
            ? 'Knowledge base updated; run AI Project Analysis to refresh agent insights.'
            : resp.analysis_refresh_status === 'partial' || resp.analysis_refresh_status === 'failed_preserved'
            ? 'Knowledge base updated; previous successful agent outputs preserved where refresh encountered warnings.'
            : 'Knowledge base updated.';
        setUploadSuccess(
          `Incremental update complete: ${newCount} new, ${updCount} updated version(s). ${syncNote}`
        );
        if (resp.refresh_warnings && resp.refresh_warnings.length > 0) {
          setRefreshWarning(`Refresh warning (previous results preserved): ${resp.refresh_warnings.join(' | ')}`);
        }
        onRefresh();
      } else if (resp.skipped_duplicates && resp.skipped_duplicates.length > 0) {
        onRefresh();
      }
    } catch (err: any) {
      setUploadError(err.message || 'Upload operation failed');
    } finally {
      setIsUploading(false);
      setUploadStage(null);
    }
  };

  const handleRetryDocument = async (docId: string, filename: string) => {
    setRetryingDocId(docId);
    setUploadError(null);
    try {
      const retried = await apiClient.retryDocument(docId, autoRefreshOnUpload);
      if (retried.status === 'completed') {
        setUploadSuccess(`Retry succeeded for "${filename}" (${retried.chunk_count} chunks indexed).`);
      } else {
        setUploadError(`Retry failed for "${filename}": ${retried.error_message || 'Processing failed'}`);
      }
      onRefresh();
    } catch (err: any) {
      setUploadError(`Retry failed for "${filename}": ${err.message}`);
    } finally {
      setRetryingDocId(null);
    }
  };

  const handleRunScope = async () => {
    setRunningAgent('scope');
    try {
      const scopeData = await apiClient.analyzeScope({ project_id: projectId });
      setLatestAnalysis((prev) => ({
        project_id: prev?.project_id || projectId,
        timestamp: new Date().toISOString(),
        status: 'completed',
        execution_time_ms: prev?.execution_time_ms || 250,
        scope: scopeData,
        risk: prev?.risk,
        blockers: prev?.blockers,
        errors: prev?.errors || {},
      }));
      onRefresh();
    } catch (err: any) {
      alert(`Scope Agent failed: ${err.message}`);
    } finally {
      setRunningAgent(null);
    }
  };

  const handleRunRisk = async () => {
    setRunningAgent('risk');
    try {
      const riskData = await apiClient.analyzeRisk({ project_id: projectId });
      setLatestAnalysis((prev) => ({
        project_id: prev?.project_id || projectId,
        timestamp: new Date().toISOString(),
        status: 'completed',
        execution_time_ms: prev?.execution_time_ms || 250,
        scope: prev?.scope,
        risk: riskData,
        blockers: prev?.blockers,
        errors: prev?.errors || {},
      }));
      onRefresh();
    } catch (err: any) {
      alert(`Risk Agent failed: ${err.message}`);
    } finally {
      setRunningAgent(null);
    }
  };

  const handleRunBlockers = async () => {
    setRunningAgent('blockers');
    try {
      const blockerData = await apiClient.analyzeBlockers({ project_id: projectId });
      setLatestAnalysis((prev) => ({
        project_id: prev?.project_id || projectId,
        timestamp: new Date().toISOString(),
        status: 'completed',
        execution_time_ms: prev?.execution_time_ms || 250,
        scope: prev?.scope,
        risk: prev?.risk,
        blockers: blockerData,
        errors: prev?.errors || {},
      }));
      onRefresh();
    } catch (err: any) {
      alert(`Blocker Agent failed: ${err.message}`);
    } finally {
      setRunningAgent(null);
    }
  };

  const handleRunDocumentation = async () => {
    setRunningAgent('documentation');
    try {
      const docBundle = await apiClient.runAgentById('agent-04-documentation', projectId);
      setLatestAnalysis((prev) => ({
        project_id: prev?.project_id || projectId,
        timestamp: new Date().toISOString(),
        status: 'completed',
        execution_time_ms: prev?.execution_time_ms || 250,
        scope: prev?.scope,
        risk: prev?.risk,
        blockers: prev?.blockers,
        documentation: docBundle?.result || docBundle,
        errors: prev?.errors || {},
      }));
      onRefresh();
    } catch (err: any) {
      alert(`Documentation Agent failed: ${err.message}`);
    } finally {
      setRunningAgent(null);
    }
  };

  const handleRunAll = async () => {
    setRunningAgent('all');
    try {
      const analysisData = await apiClient.analyzeAll({ project_id: projectId, force_refresh: true });
      setLatestAnalysis(analysisData);
      onRefresh();
    } catch (err: any) {
      alert(`All Agents analysis failed: ${err.message}`);
    } finally {
      setRunningAgent(null);
    }
  };

  const handleDelete = async (docId: string, filename: string) => {
    if (!confirm(`Are you sure you want to delete "${filename}" and purge all its vectors from the knowledge base?`)) {
      return;
    }

    try {
      await apiClient.deleteDocument(docId);
      if (detailModal?.metadata.id === docId) {
        setDetailModal(null);
        onClearSelectedDoc();
      }
      onRefresh();
    } catch (err: any) {
      alert(`Failed to delete document: ${err.message}`);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      await uploadFiles(Array.from(files));
    }
  };

  const getFormatIcon = (type: string) => {
    switch (type) {
      case 'pdf':
        return <FileText className="w-4 h-4 text-rose-500" />;
      case 'docx':
        return <FileCheck className="w-4 h-4 text-blue-500" />;
      case 'csv':
      case 'xlsx':
      case 'xls':
        return <FileSpreadsheet className="w-4 h-4 text-emerald-600" />;
      default:
        return <FileCode className="w-4 h-4 text-slate-600" />;
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Upload Project Documents</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Add project files so the AI can analyze them and build your knowledge base.
          </p>
        </div>
      </div>

      {/* Upload Zone */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-4">
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={handleDragOver}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition ${isDragging
            ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-200'
            : 'border-slate-300 hover:border-slate-400 bg-slate-50/50 hover:bg-slate-50'
            } group`}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            multiple
            accept=".pdf,.docx,.doc,.csv,.txt,.xlsx,.xls,.md,.json,.log,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/plain,text/csv,text/markdown,application/json"
            className="hidden"
          />
          <div className="w-12 h-12 rounded-full bg-white border border-slate-200 shadow-2xs flex items-center justify-center mx-auto mb-3 group-hover:scale-105 transition">
            <Upload className={`w-5 h-5 ${isDragging ? 'text-indigo-600' : 'text-slate-700'}`} />
          </div>
          <div className="text-sm font-semibold text-slate-900">
            {isUploading
              ? 'Processing Incremental Upload...'
              : isDragging
                ? 'Drop files here to upload'
                : 'Click to upload or drag and drop'}
          </div>
          {uploadStage ? (
            <p className="text-xs font-mono text-blue-700 mt-1.5">{uploadStage}</p>
          ) : (
            <p className="text-xs text-slate-500 mt-1 max-w-lg mx-auto">
              Add new meeting notes, sprint updates, or updated versions incrementally without losing prior indexed documents. Supports <span className="font-medium text-slate-700">PDF, DOCX, XLSX, CSV, TXT, MD, JSON</span> up to 25MB.
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1 text-xs text-slate-600">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoRefreshOnUpload}
              onChange={(e) => setAutoRefreshOnUpload(e.target.checked)}
              className="rounded border-slate-300 accent-blue-600 cursor-pointer"
            />
            <span className="font-medium text-slate-700">
              Automatically refresh 4 AI agents, documentation &amp; Project Health after knowledge base update
            </span>
          </label>
          <span className="text-slate-400">SHA-256 deduplication &amp; version tracking enabled</span>
        </div>

        {/* Status Alerts */}
        {uploadError && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-3 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            <div className="space-y-1">
              <span className="font-semibold">Document Processing Error:</span>
              <p className="leading-relaxed">{uploadError}</p>
            </div>
          </div>
        )}

        {duplicateNotice && (
          <div className="p-3.5 rounded-lg bg-indigo-50 border border-indigo-200 flex items-start gap-3 text-xs text-indigo-900">
            <Info className="w-4 h-4 shrink-0 text-indigo-600 mt-0.5" />
            <span>{duplicateNotice}</span>
          </div>
        )}

        {refreshWarning && (
          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <span>{refreshWarning}</span>
          </div>
        )}

        {uploadSuccess && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span className="font-medium">{uploadSuccess}</span>
          </div>
        )}
      </div>

      {/* AI Multi-Agent Intelligence Section (Available when documents are uploaded) */}
      {documents.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shadow-2xs">
                <BrainCircuit className={`w-4 h-4 ${runningAgent !== null ? 'animate-spin' : ''}`} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">AI Project Assistant</h3>
                <p className="text-xs text-slate-500">
                  Run each agent separately on your uploaded documents, or run all at once.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleRunAll}
                disabled={runningAgent !== null}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition disabled:opacity-50"
                title="Run All Agents"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${runningAgent === 'all' ? 'animate-spin' : ''}`} />
                <span>{runningAgent === 'all' ? 'Running All Agents...' : 'Run All Agents'}</span>
              </button>

              {onNavigate && (
                <button
                  onClick={() => onNavigate('analysis')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
                >
                  <span>Open AI Project Analysis</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 4-Column Independent Agent Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Column 1: Scope & Objectives */}
            <div className="p-5 rounded-xl border border-blue-100 bg-blue-50/20 space-y-3.5 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-blue-950 flex items-center gap-2">
                    <Target className="w-4 h-4 text-blue-600" />
                    <span>Project Scope & Goals</span>
                  </span>
                  <span className="text-xs font-mono font-semibold text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded-md">
                    Agent 1
                  </span>
                </div>

                {latestAnalysis?.scope ? (
                  <div className="space-y-2.5">
                    <div className="text-sm font-semibold text-slate-900 line-clamp-1" title={latestAnalysis.scope.project_name}>
                      {latestAnalysis.scope.project_name || 'Project Scope'}
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {latestAnalysis.scope.project_summary || 'No project summary extracted.'}
                    </p>
                    <div className="pt-2.5 border-t border-blue-100/80 space-y-1.5">
                      <div className="text-xs font-semibold text-blue-900 uppercase tracking-wider">
                        Extracted Goals ({latestAnalysis.scope.goals.length}):
                      </div>
                      <ul className="text-xs text-slate-700 space-y-1">
                        {latestAnalysis.scope.goals.slice(0, 2).map((g, i) => (
                          <li key={i} className="flex items-start gap-1.5 truncate">
                            <span className="text-blue-500 font-bold">•</span>
                            <span className="truncate">{g}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="text-xs text-blue-800 font-semibold pt-1">
                      Deliverables: <span className="font-bold">{latestAnalysis.scope.deliverables.length}</span> identified
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-3 leading-relaxed">
                    Extracts project charter, objectives, deliverables, and boundaries from your uploaded documents.
                  </p>
                )}
              </div>

              <button
                onClick={handleRunScope}
                disabled={runningAgent !== null}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold transition shadow-2xs"
              >
                <Target className={`w-3.5 h-3.5 ${runningAgent === 'scope' ? 'animate-spin' : ''}`} />
                <span>{runningAgent === 'scope' ? 'Running Scope Agent...' : latestAnalysis?.scope ? 'Re-run Scope Agent' : 'Run Scope Agent'}</span>
              </button>
            </div>

            {/* Column 2: Risk Analysis */}
            <div className="p-5 rounded-xl border border-amber-100 bg-amber-50/20 space-y-3.5 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-amber-950 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Risk Analysis</span>
                  </span>
                  <span className="text-xs font-mono font-semibold text-amber-700 bg-amber-100/70 px-2 py-0.5 rounded-md">
                    Agent 2
                  </span>
                </div>

                {latestAnalysis?.risk ? (
                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between">
                      <div className="text-xs font-medium text-slate-600">Risk Assessment:</div>
                      <span className={`px-2.5 py-0.5 rounded-md text-xs font-bold border ${latestAnalysis.risk.overall_risk_level === 'Critical' || latestAnalysis.risk.overall_risk_score >= 75
                        ? 'bg-rose-100 text-rose-800 border-rose-300'
                        : latestAnalysis.risk.overall_risk_level === 'High'
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        }`}>
                        {latestAnalysis.risk.overall_risk_level || 'Low'} ({latestAnalysis.risk.overall_risk_score}/100)
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-500 ${latestAnalysis.risk.overall_risk_score >= 70
                          ? 'bg-rose-500'
                          : latestAnalysis.risk.overall_risk_score >= 40
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                          }`}
                        style={{ width: `${Math.min(latestAnalysis.risk.overall_risk_score, 100)}%` }}
                      />
                    </div>
                    <div className="pt-2.5 border-t border-amber-100/80 space-y-1.5">
                      <div className="text-xs font-semibold text-amber-900 uppercase tracking-wider">
                        Top Identified Risks ({latestAnalysis.risk.identified_risks.length}):
                      </div>
                      <ul className="text-xs text-slate-700 space-y-1">
                        {latestAnalysis.risk.identified_risks.slice(0, 2).map((r, i) => (
                          <li key={i} className="flex items-start gap-1.5 truncate">
                            <span className="text-amber-600 font-bold shrink-0">•</span>
                            <span className="truncate font-medium text-slate-800">{r.title}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="text-xs text-amber-900 font-semibold pt-1">
                      Dependency Gaps: <span className="font-bold">{latestAnalysis.risk.dependency_gaps.length}</span> flagged
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-3 leading-relaxed">
                    Evaluates schedule risks, estimates risk score (0-100), and spots missing dependencies in project milestones.
                  </p>
                )}
              </div>

              <button
                onClick={handleRunRisk}
                disabled={runningAgent !== null}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold transition shadow-2xs"
              >
                <AlertTriangle className={`w-3.5 h-3.5 ${runningAgent === 'risk' ? 'animate-spin' : ''}`} />
                <span>{runningAgent === 'risk' ? 'Running Risk Agent...' : latestAnalysis?.risk ? 'Re-run Risk Agent' : 'Run Risk Agent'}</span>
              </button>
            </div>

            {/* Column 3: Blockers & Actions */}
            <div className="p-5 rounded-xl border border-emerald-100 bg-emerald-50/20 space-y-3.5 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-emerald-950 flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-emerald-600" />
                    <span>Blockers & Action Items</span>
                  </span>
                  <span className="text-xs font-mono font-semibold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-md">
                    Agent 3
                  </span>
                </div>

                {latestAnalysis?.blockers ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-600">Active Blockers:</span>
                      <span className={`px-2.5 py-0.5 rounded-md text-xs font-bold ${latestAnalysis.blockers.blockers.length > 0
                        ? 'bg-rose-100 text-rose-800 border border-rose-200'
                        : 'bg-emerald-100 text-emerald-800'
                        }`}>
                        {latestAnalysis.blockers.blockers.length} Active
                      </span>
                    </div>
                    <div className="pt-2.5 border-t border-emerald-100/80 space-y-1.5">
                      <div className="text-xs font-semibold text-emerald-900 uppercase tracking-wider">
                        Next Action Items ({latestAnalysis.blockers.action_items.length}):
                      </div>
                      <ul className="text-xs text-slate-700 space-y-1">
                        {latestAnalysis.blockers.action_items.slice(0, 2).map((a, i) => (
                          <li key={i} className="flex items-start gap-1.5 truncate">
                            <span className="text-emerald-500 font-bold shrink-0">•</span>
                            <span className="truncate">{a.task} ({a.assigned_to})</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="text-xs text-emerald-900 font-semibold pt-1">
                      Pending Decisions: <span className="font-bold">{latestAnalysis.blockers.pending_decisions.length}</span> approvals
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-3 leading-relaxed">
                    Surfaces urgent blockers, unassigned tasks, and actionable next steps from meetings, tickets, and trackers.
                  </p>
                )}
              </div>

              <button
                onClick={handleRunBlockers}
                disabled={runningAgent !== null}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition shadow-2xs"
              >
                <CheckSquare className={`w-3.5 h-3.5 ${runningAgent === 'blockers' ? 'animate-spin' : ''}`} />
                <span>{runningAgent === 'blockers' ? 'Running Blocker Agent...' : latestAnalysis?.blockers ? 'Re-run Blocker Agent' : 'Run Blocker Agent'}</span>
              </button>
            </div>

            {/* Column 4: Documentation Generation */}
            <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3.5 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-slate-700" />
                    <span>Documentation</span>
                  </span>
                  <span className="text-xs font-mono font-semibold text-slate-700 bg-slate-200/80 px-2 py-0.5 rounded-md">
                    Agent 4
                  </span>
                </div>

                {(latestAnalysis as any)?.documentation ? (
                  <div className="space-y-2 text-xs text-slate-600">
                    <div>
                      Stories: <strong className="text-slate-900">{(latestAnalysis as any).documentation.user_stories?.length ?? 0}</strong>
                    </div>
                    <div>
                      Risk Register: <strong className="text-slate-900">{(latestAnalysis as any).documentation.risk_register?.length ?? 0}</strong>
                    </div>
                    <div>
                      Action Items: <strong className="text-slate-900">{(latestAnalysis as any).documentation.action_items?.length ?? 0}</strong>
                    </div>
                    <div>
                      Missing Gaps: <strong className="text-amber-700">{(latestAnalysis as any).documentation.missing_documentation?.length ?? 0}</strong>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-3 leading-relaxed">
                    Synthesizes User Stories, Risk Register, Action Items, and Missing Documentation insights with CSV/PDF export.
                  </p>
                )}
              </div>

              <button
                onClick={handleRunDocumentation}
                disabled={runningAgent !== null}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold transition shadow-2xs cursor-pointer"
              >
                <FileCheck2 className={`w-3.5 h-3.5 ${runningAgent === 'documentation' ? 'animate-spin' : ''}`} />
                <span>{runningAgent === 'documentation' ? 'Generating Docs...' : (latestAnalysis as any)?.documentation ? 'Re-run Docs Agent' : 'Run Docs Agent'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Uploaded Documents  */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Uploaded Documents</h3>
            <p className="text-sm text-slate-500 mt-0.5">Total documents registered: {documents.length}</p>
          </div>
        </div>

        {documents.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            No project documents uploaded yet. Use the upload area above to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold text-xs uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-5">Document</th>
                  <th className="py-3 px-5">Format</th>
                  <th className="py-3 px-5">Version</th>
                  <th className="py-3 px-5">Size</th>
                  <th className="py-3 px-5">Pages / Rows</th>
                  <th className="py-3 px-5">Chunks</th>
                  <th className="py-3 px-5">Uploaded</th>
                  <th className="py-3 px-5">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-5 font-medium text-slate-900">
                      <div className="flex items-center gap-2.5">
                        {getFormatIcon(doc.file_type)}
                        <span className="truncate max-w-[220px]" title={doc.filename}>
                          {doc.filename}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-5">
                      <span className="px-2.5 py-1 rounded-md font-mono uppercase text-xs font-semibold bg-slate-100 text-slate-700">
                        {doc.file_type}
                      </span>
                    </td>
                    <td className="py-3.5 px-5">
                      <span className={`px-2 py-0.5 rounded font-mono text-xs font-semibold border ${
                        (doc.version ?? 1) > 1
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}>
                        v{doc.version ?? 1}{(doc.version ?? 1) > 1 ? ' Updated' : ''}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-slate-600">{doc.file_size_readable}</td>
                    <td className="py-3.5 px-5 text-slate-600">{doc.page_count ?? 'N/A'}</td>
                    <td className="py-3.5 px-5 font-semibold text-slate-900">{doc.chunk_count}</td>
                    <td className="py-3.5 px-5 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(doc.updated_at || doc.upload_timestamp).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-5">
                      {doc.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md text-xs font-semibold border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {doc.processing_stage || 'Indexed'}
                        </span>
                      ) : doc.status === 'failed' ? (
                        <span
                          className="inline-flex items-center gap-1.5 text-rose-700 bg-rose-50 px-2.5 py-1 rounded-md text-xs font-semibold border border-rose-200 cursor-help"
                          title={doc.error_message || 'Processing failed'}
                        >
                          <AlertCircle className="w-3.5 h-3.5" /> Failed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-amber-700 bg-amber-50 px-2.5 py-1 rounded-md text-xs font-semibold border border-amber-200">
                          <Clock className="w-3.5 h-3.5 animate-spin" /> {doc.processing_stage || doc.status}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {doc.status === 'failed' && (
                          <button
                            onClick={() => handleRetryDocument(doc.id, doc.filename)}
                            disabled={retryingDocId === doc.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
                            title="Retry document extraction and indexing"
                          >
                            <RotateCcw className={`w-3.5 h-3.5 ${retryingDocId === doc.id ? 'animate-spin' : ''}`} />
                            <span>Retry</span>
                          </button>
                        )}
                        <button
                          onClick={() => loadDetails(doc.id)}
                          className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition"
                          title="Inspect Chunks"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <a
                          href={apiClient.getDownloadUrl(doc.id)}
                          download={doc.filename}
                          className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition"
                          title="Download Raw File"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                        <button
                          onClick={() => handleDelete(doc.id, doc.filename)}
                          className="p-2 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition"
                          title="Delete Document"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Document Chunks Inspector Modal */}
      {detailModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-base font-semibold text-slate-900">
                    {detailModal.metadata.filename}
                  </h3>
                  <span className="px-2.5 py-1 rounded-md font-mono uppercase text-xs font-semibold bg-slate-200 text-slate-800">
                    {detailModal.metadata.file_type}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  ID: {detailModal.metadata.id} | {detailModal.chunks.length} Chunks Indexed in ChromaDB
                </p>
              </div>
              <button
                onClick={() => {
                  setDetailModal(null);
                  onClearSelectedDoc();
                }}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 text-sm bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 text-xs block mb-0.5">Total Words:</span>
                  <span className="font-semibold text-slate-900">{detailModal.metadata.word_count}</span>
                </div>
                <div>
                  <span className="text-slate-500 text-xs block mb-0.5">Pages / Rows:</span>
                  <span className="font-semibold text-slate-900">{detailModal.metadata.page_count ?? 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-500 text-xs block mb-0.5">File Size:</span>
                  <span className="font-semibold text-slate-900">{detailModal.metadata.file_size_readable}</span>
                </div>
                <div>
                  <span className="text-slate-500 text-xs block mb-0.5">Status:</span>
                  <span className="font-semibold text-emerald-600 capitalize">{detailModal.metadata.status}</span>
                </div>
              </div>

              <div className="space-y-3.5">
                <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                  Indexed Text Chunks ({detailModal.chunks.length})
                </h4>
                {detailModal.chunks.length === 0 ? (
                  <div className="text-sm text-slate-500 p-4 bg-slate-50 rounded-xl border border-slate-200 text-center">
                    No chunks generated for this document.
                  </div>
                ) : (
                  detailModal.chunks.map((chunk) => (
                    <div
                      key={chunk.id}
                      className="border border-slate-200 rounded-xl p-4 bg-white hover:border-slate-300 transition space-y-2.5 text-sm"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500 border-b border-slate-100 pb-2">
                        <span className="font-mono font-semibold text-slate-700">Chunk #{chunk.chunk_index}</span>
                        <div className="flex items-center gap-3">
                          {chunk.page_number && <span>Page {chunk.page_number}</span>}
                          <span>{chunk.word_count} words ({chunk.character_count} chars)</span>
                        </div>
                      </div>
                      <div className="text-slate-700 font-mono text-xs bg-slate-50/80 p-3 rounded-lg border border-slate-100 whitespace-pre-wrap leading-relaxed">
                        {chunk.content}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
