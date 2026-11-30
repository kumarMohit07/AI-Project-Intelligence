import React, { useState, useEffect } from 'react';
import {
  Cpu,
  ArrowRight,
  CheckCircle2
} from 'lucide-react';
import { AgentSpecification } from '../../types';
import { apiClient } from '../../api/client';

export const SystemArchitectureView: React.FC = () => {
  const [agents, setAgents] = useState<AgentSpecification[]>([]);
  const [activeAgentId, setActiveAgentId] = useState<string>('agent-01-scope');

  useEffect(() => {
    loadSpecs();
  }, []);

  const loadSpecs = async () => {
    try {
      const data = await apiClient.getAgentSpecifications();
      setAgents(data);
    } catch (e: any) {
      console.error('Failed to load agent specifications:', e);
    }
  };

  const selectedAgent = agents.find((a) => a.agent_id === activeAgentId) || agents[0];

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Title */}
      <div className="pb-2 border-b border-slate-200">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">System & Multi-Agent Architecture</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Detailed technical specifications, data contracts, and interaction topologies for the platform's multi-agent intelligence pipeline.
        </p>
      </div>

      {/* Global Architecture Topology Diagram */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">End-to-End System Flow (Milestone 1 Foundation → Multi-Agent Expansion)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Unified knowledge base grounding multi-agent specialized inference.
            </p>
          </div>
          <span className="text-xs font-mono px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
            System Topology v2.0
          </span>
        </div>

        {/* Visual Pipeline Flow */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 relative">
          {/* Stage 1: Ingestion */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3 relative group">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 font-bold text-xs">
              01
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">Document Ingestion</div>
              <p className="text-xs text-slate-500 mt-1">
                PyMuPDF, python-docx, pandas parser for PDF, DOCX, CSV, TXT. Validation & SHA-256 hash tracking.
              </p>
            </div>
            <div className="text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded font-semibold border border-emerald-200 inline-block">
              Implemented in M1
            </div>
          </div>

          {/* Stage 2: Chunk & Embed */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3 relative group">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 font-bold text-xs">
              02
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">Semantic Vector Store</div>
              <p className="text-xs text-slate-500 mt-1">
                Sliding window chunking with sentence boundaries, standard semantic embeddings, and ChromaDB persistent storage.
              </p>
            </div>
            <div className="text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded font-semibold border border-emerald-200 inline-block">
              Implemented in M1
            </div>
          </div>

          {/* Stage 3: Grounded RAG */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3 relative group">
            <div className="w-8 h-8 rounded-lg bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-700 font-bold text-xs">
              03
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">Grounded RAG Engine</div>
              <p className="text-xs text-slate-500 mt-1">
                Top-k cosine similarity retrieval, threshold filtering, verifiable source citations, and interactive RAG playground.
              </p>
            </div>
            <div className="text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded font-semibold border border-emerald-200 inline-block">
              Implemented in M1 & M2
            </div>
          </div>

          {/* Stage 4: Multi-Agent Orchestration */}
          <div className="p-4 rounded-xl border border-emerald-300 bg-emerald-50/20 space-y-3 relative group shadow-xs">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-800 font-bold text-xs">
              04
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">Multi-Agent Swarm</div>
              <p className="text-xs text-slate-500 mt-1">
                Collaborative autonomous agents: Scope & Deliverables, Risk Forecasting, and Blocker & Action Items.
              </p>
            </div>
            <div className="text-xs text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded font-semibold border border-emerald-300 inline-block">
              Active in Milestone 2
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Agent Architecture Specifications */}
      <div className="space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">Specialized Project Intelligence Agents</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Architectural blueprints, input/output schemas, prompt strategies, and inter-agent topologies.
          </p>
        </div>

        {/* Agent Selector Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {agents.map((agent) => {
            const isActive = selectedAgent?.agent_id === agent.agent_id;
            return (
              <button
                key={agent.agent_id}
                onClick={() => setActiveAgentId(agent.agent_id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition flex items-center gap-2 ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>{agent.name}</span>
              </button>
            );
          })}
        </div>

        {/* Selected Agent Specification Detail */}
        {selectedAgent && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-base font-bold text-slate-900">{selectedAgent.name}</h4>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                    Role: {selectedAgent.role}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
                  {selectedAgent.description}
                </p>
              </div>
              <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-md border border-emerald-200 self-start sm:self-auto">
                {selectedAgent.status}
              </div>
            </div>

            {/* Grid of details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Core Responsibilities */}
              <div className="space-y-3">
                <span className="text-xs font-semibold text-slate-900 uppercase tracking-wider block">
                  Core Responsibilities
                </span>
                <ul className="space-y-2 text-xs text-slate-600">
                  {selectedAgent.responsibilities.map((r, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Input Artifacts & Inter-Agent Interactions */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-900 uppercase tracking-wider block">
                    Target Input Artifacts
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedAgent.input_artifacts.map((artifact, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-medium border border-slate-200"
                      >
                        {artifact}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-900 uppercase tracking-wider block">
                    Inter-Agent Interaction Flow
                  </span>
                  <ul className="space-y-1.5 text-xs text-slate-600">
                    {selectedAgent.interactions.map((inter, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>{inter}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* RAG Retrieval Strategy */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <span className="text-xs font-semibold text-slate-900 uppercase tracking-wider block">
                RAG Query Patterns & Vector Strategy
              </span>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs space-y-2">
                <div className="flex items-center gap-4 text-slate-600">
                  <span>
                    Top-K Retrieval: <strong>{selectedAgent.rag_retrieval_strategy.top_k} chunks</strong>
                  </span>
                  <span>
                    Filter Formats:{' '}
                    <strong>{selectedAgent.rag_retrieval_strategy.filter_types.join(', ')}</strong>
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="text-xs text-slate-500 block font-medium">Query Expansion Templates:</span>
                  <div className="flex flex-wrap gap-2">
                    {selectedAgent.rag_retrieval_strategy.query_patterns.map((p, idx) => (
                      <code key={idx} className="bg-white px-2 py-1 rounded border border-slate-200 text-slate-800 text-xs font-mono">
                        "{p}"
                      </code>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Output Schema Contract */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <span className="text-xs font-semibold text-slate-900 uppercase tracking-wider block">
                Formal Output Data Contract (Pydantic Schema)
              </span>
              <pre className="bg-slate-900 text-slate-100 p-4 rounded-xl text-xs font-mono overflow-x-auto leading-relaxed">
                {JSON.stringify(selectedAgent.output_schema, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
