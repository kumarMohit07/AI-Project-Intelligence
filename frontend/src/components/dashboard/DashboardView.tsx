import React from 'react';
import {
  FileText,
  Database,
  Layers,
  Upload,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRight,
  BrainCircuit,
  Sparkles
} from 'lucide-react';
import { KnowledgeBaseStats, DocumentMetadata } from '../../types';

interface DashboardViewProps {
  stats: KnowledgeBaseStats | null;
  documents: DocumentMetadata[];
  onNavigate: (tab: string) => void;
  onSelectDocument: (docId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  stats,
  documents,
  onNavigate,
  onSelectDocument,
}) => {
  const completedDocs = stats?.completed_documents ?? 0;
  const totalChunks = stats?.total_chunks ?? 0;
  const breakdown = stats?.document_types_breakdown || { pdf: 0, docx: 0, csv: 0, txt: 0 };

  return (
    <div className="space-y-7 max-w-7xl mx-auto">
      {/* Title & Quick Action bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Project Intelligence Overview</h2>
          <p className="text-sm text-slate-500 mt-1">
            Real-time status of ingested project documentation, vector store indexing, and RAG knowledge base.
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => onNavigate('analysis')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition shadow-sm hover:shadow"
          >
            <BrainCircuit className="w-4 h-4" />
            <span>AI Project Analysis</span>
          </button>
          <button
            onClick={() => onNavigate('documents')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition shadow-sm hover:shadow"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Documents</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Uploaded Documents</span>
            <FileText className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{documents.length}</span>
            <span className="text-sm text-slate-500">
              ({completedDocs} indexed)
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Vector Chunks</span>
            <Layers className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{totalChunks}</span>
            <span className="text-sm text-slate-500">chunks</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Vector Storage</span>
            <Database className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {stats?.storage_size_bytes ? (stats.storage_size_bytes / 1024).toFixed(1) : '0'} KB
            </span>
            <span className="text-sm text-slate-500">payload</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Embedding Engine</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-semibold text-slate-900 truncate">
              ChromaDB
            </span>
          </div>
        </div>
      </div>

      {/* Feature Capabilities Banner */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-xs font-medium border border-blue-400/20">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Autonomous Multi-Agent Architecture</span>
          </div>
          <h3 className="text-lg font-bold text-white tracking-tight">
            Comprehensive Project Intelligence Suite
          </h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Ingest SRS, meeting notes, task trackers, or proposal PDFs. The platform continuously extracts project scope & deliverables, forecasts delivery risks, and surfaces active blockers and action items.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate('analysis')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-sm font-semibold transition shadow-sm"
          >
            <span>Explore All Agents</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Document Formats Distribution */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Document Type Distribution</h3>
            <p className="text-sm text-slate-500">Formats are extracted and chunked preserving page, section, and row metadata.</p>
          </div>
          <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg self-start sm:self-auto">
            {documents.length} Total Documents
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {[
            { type: 'PDF', count: breakdown.pdf || 0, label: 'Proposals & SRS' },
            { type: 'DOCX', count: breakdown.docx || 0, label: 'Requirements & Specs' },
            { type: 'XLSX', count: breakdown.xlsx || 0, label: 'Workbooks & Trackers' },
            { type: 'CSV', count: breakdown.csv || 0, label: 'Task Lists & Data' },
            { type: 'TXT', count: breakdown.txt || 0, label: 'Meeting Notes & Logs' },
          ].map((item) => (
            <div key={item.type} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between space-y-2">
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded-md font-mono font-bold bg-white border border-slate-200 text-slate-800 text-xs">
                  {item.type}
                </span>
                <span className="text-lg font-bold text-slate-900">{item.count}</span>
              </div>
              <span className="text-xs text-slate-500 font-medium leading-tight">{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Documents Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Uploaded Documents</h3>
            <p className="text-sm text-slate-500 mt-0.5">Click any document to inspect its extracted chunks and embeddings.</p>
          </div>
          <button
            onClick={() => onNavigate('documents')}
            className="text-sm font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1.5 transition"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {documents.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="text-base font-semibold text-slate-800">No documents uploaded yet</div>
            <p className="text-sm text-slate-500 max-w-sm mx-auto">
              Upload project proposals, SRS documents, meeting notes, or task CSVs to build the unified knowledge base.
            </p>
            <button
              onClick={() => onNavigate('documents')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition"
            >
              <Upload className="w-4 h-4" />
              <span>Upload First Document</span>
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
                  <th className="py-3 px-5">Pages / Rows</th>
                  <th className="py-3 px-5">Chunks</th>
                  <th className="py-3 px-5">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {documents.slice(0, 5).map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-5 font-medium text-slate-900 max-w-[220px] truncate">
                      {doc.filename}
                    </td>
                    <td className="py-3.5 px-5">
                      <span className="px-2.5 py-1 rounded-md font-mono uppercase text-xs font-semibold bg-slate-100 text-slate-700">
                        {doc.file_type}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-slate-600">{doc.file_size_readable}</td>
                    <td className="py-3.5 px-5 text-slate-600">{doc.page_count ?? 'N/A'}</td>
                    <td className="py-3.5 px-5 text-slate-800 font-semibold">{doc.chunk_count}</td>
                    <td className="py-3.5 px-5">
                      {doc.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md text-xs font-semibold border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Indexed
                        </span>
                      ) : doc.status === 'failed' ? (
                        <span className="inline-flex items-center gap-1.5 text-rose-700 bg-rose-50 px-2.5 py-1 rounded-md text-xs font-semibold border border-rose-200">
                          <AlertCircle className="w-3.5 h-3.5" /> Failed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-amber-700 bg-amber-50 px-2.5 py-1 rounded-md text-xs font-semibold border border-amber-200">
                          <Clock className="w-3.5 h-3.5 animate-spin" /> Processing
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        onClick={() => onSelectDocument(doc.id)}
                        className="text-blue-600 hover:text-blue-800 font-semibold text-xs hover:underline"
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
