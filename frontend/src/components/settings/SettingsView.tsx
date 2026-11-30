import React from 'react';
import {
  HardDrive,
  Cpu,
  Layers,
  Database
} from 'lucide-react';
import { SystemHealth, PublicConfig } from '../../types';

interface SettingsViewProps {
  health: SystemHealth | null;
  config: PublicConfig | null;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ health, config }) => {
  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="pb-2 border-b border-slate-200">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">System Configuration & Settings</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Operational parameters, vector index configurations, and LLM provider settings.
        </p>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* RAG & Ingestion Parameters */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Layers className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">RAG Ingestion Engine</h3>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Chunk Size Limit</span>
              <span className="font-mono font-medium text-slate-800">{config?.chunk_size ?? 800} characters</span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Chunk Overlap</span>
              <span className="font-mono font-medium text-slate-800">{config?.chunk_overlap ?? 150} characters</span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Top-K Retrieval Default</span>
              <span className="font-mono font-medium text-slate-800">{config?.top_k_retrieval ?? 4} chunks</span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Similarity Threshold</span>
              <span className="font-mono font-medium text-slate-800">{((config?.similarity_threshold ?? 0.25) * 100).toFixed(0)}%</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-slate-500">Allowed Formats</span>
              <span className="font-mono font-medium text-slate-800">
                {config?.allowed_extensions.join(', ') ?? '.pdf, .docx, .csv, .txt'}
              </span>
            </div>
          </div>
        </div>

        {/* Vector Database Status */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Database className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">Vector Store Configuration</h3>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Vector Database Engine</span>
              <span className="font-medium text-slate-800">ChromaDB PersistentClient</span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Embedding Model</span>
              <span className="font-mono font-medium text-slate-800">
                Standard Semantic
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Total Vectors Indexed</span>
              <span className="font-mono font-medium text-slate-800">
                {health?.vector_store.total_vectors ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-slate-500">Collection Name</span>
              <span className="font-mono font-medium text-slate-800">
                {health?.vector_store.collection ?? 'project_intelligence_kb'}
              </span>
            </div>
          </div>
        </div>

        {/* LLM Provider Configuration */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-4 md:col-span-2">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Cpu className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">LLM Generation Provider</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">Local Synthesizer</span>
                <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-semibold">
                  Active
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                High-precision extractive grounded synthesis. Zero external API keys needed. Answers strictly from retrieved chunks.
              </p>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">Google Gemini</span>
                <span className={`text-xs px-2 py-0.5 rounded font-semibold ${health?.llm_configuration.gemini_enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                  {health?.llm_configuration.gemini_enabled ? 'Enabled' : 'Configurable'}
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Connect via <code className="text-slate-700">GEMINI_API_KEY</code> in <code className="text-slate-700">.env</code>.
              </p>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">OpenAI</span>
                <span className={`text-xs px-2 py-0.5 rounded font-semibold ${health?.llm_configuration.openai_enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                  {health?.llm_configuration.openai_enabled ? 'Enabled' : 'Configurable'}
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Connect via <code className="text-slate-700">OPENAI_API_KEY</code> in <code className="text-slate-700">.env</code>.
              </p>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">Ollama</span>
                <span className={`text-xs px-2 py-0.5 rounded font-semibold ${health?.llm_configuration.ollama_enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                  {health?.llm_configuration.ollama_enabled ? 'Connected' : 'Configurable'}
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Connect to local daemon via <code className="text-slate-700">OLLAMA_BASE_URL</code> (e.g. Llama 3.2).
              </p>
            </div>
          </div>
        </div>

        {/* Storage & Environment Information */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-4 md:col-span-2">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <HardDrive className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">Physical Storage & Environment Paths</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1">
              <span className="text-slate-500 block">Upload Storage:</span>
              <code className="text-slate-800 text-xs font-mono block truncate">{health?.storage.upload_dir}</code>
            </div>
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1">
              <span className="text-slate-500 block">Available Disk Space:</span>
              <span className="font-medium text-slate-900">{health?.storage.free_disk_gb} GB Free</span>
            </div>
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1">
              <span className="text-slate-500 block">Runtime Environment:</span>
              <span className="font-medium text-slate-900 capitalize">{health?.environment} (FastAPI + React)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
