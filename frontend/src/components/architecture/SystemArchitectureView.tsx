import React, { useState, useEffect } from 'react';
import {
  Cpu,
  ArrowRight,
  CheckCircle2,
  Play,
  RefreshCw,
  Clock,
  AlertTriangle,
  Activity
} from 'lucide-react';
import { AgentSpecification, AgentMonitorStatus } from '../../types';
import { apiClient } from '../../api/client';

interface SystemArchitectureViewProps {
  projectId: string;
  onRefreshParent?: () => void;
}

export const SystemArchitectureView: React.FC<SystemArchitectureViewProps> = ({
  projectId,
  onRefreshParent,
}) => {
  const [agents, setAgents] = useState<AgentSpecification[]>([]);
  const [monitorAgents, setMonitorAgents] = useState<AgentMonitorStatus[]>([]);
  const [activeAgentId, setActiveAgentId] = useState<string>('agent-01-scope');
  const [runningAgentId, setRunningAgentId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    loadAll();
  }, [projectId]);

  const loadAll = async () => {
    try {
      const [specs, mon] = await Promise.all([
        apiClient.getAgentSpecifications(),
        apiClient.getAgentsMonitorStatus(projectId),
      ]);
      setAgents(specs);
      setMonitorAgents(mon.agents);
    } catch (e: any) {
      console.error('Failed to load agent specifications:', e);
    }
  };

  const handleRunAgent = async (agentId: string) => {
    setRunningAgentId(agentId);
    setErrorMsg(null);
    try {
      await apiClient.runAgentById(agentId, projectId);
      await loadAll();
      onRefreshParent?.();
    } catch (err: any) {
      setErrorMsg(`Agent run failed: ${err.message}`);
      await loadAll();
    } finally {
      setRunningAgentId(null);
    }
  };

  const selectedAgent = agents.find((a) => a.agent_id === activeAgentId) || agents[0];

  const getStatusStyle = (status: string) => {
    if (status === 'Completed') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (status === 'Running') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (status === 'Failed') return 'bg-rose-50 text-rose-800 border-rose-200';
    if (status === 'Waiting') return 'bg-slate-100 text-slate-700 border-slate-300';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Agent Management & System Architecture</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Live execution monitoring, retry controls, execution history, and technical contracts for the 4-Agent pipeline.
          </p>
        </div>
        <button
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Live Agent Monitoring Cards */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
          <Activity className="w-4 h-4 text-slate-700" />
          <span>Autonomous Agents Operational Status (Workspace: {projectId})</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {monitorAgents.map((mon) => {
            const isRunning = runningAgentId === mon.agent_id || mon.status === 'Running';
            return (
              <div key={mon.agent_id} className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-slate-900">{mon.name}</h4>
                      <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${getStatusStyle(isRunning ? 'Running' : mon.status)}`}>
                        {isRunning ? 'Running' : mon.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">{mon.description}</p>
                  </div>

                  <button
                    onClick={() => handleRunAgent(mon.agent_id)}
                    disabled={runningAgentId !== null}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold shrink-0 cursor-pointer transition shadow-xs"
                  >
                    {isRunning ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                    <span>{mon.status === 'Failed' ? 'Retry' : 'Run Agent'}</span>
                  </button>
                </div>

                {/* Telemetry Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200/80">
                  <div>
                    <div className="text-slate-400 text-[11px]">Last Run</div>
                    <div className="font-semibold text-slate-800 truncate">
                      {mon.last_execution_time
                        ? new Date(mon.last_execution_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                        : 'Never'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[11px]">Duration</div>
                    <div className="font-mono font-semibold text-slate-800">{mon.execution_duration_ms.toFixed(0)} ms</div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[11px]">Processed Docs</div>
                    <div className="font-mono font-semibold text-slate-800">{mon.processed_documents}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[11px]">Generated Items</div>
                    <div className="font-mono font-semibold text-slate-800">{mon.generated_results_count}</div>
                  </div>
                </div>

                {mon.error_message && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    <strong>Error:</strong> {mon.error_message}
                  </div>
                )}

                {mon.warnings.length > 0 && (
                  <div className="text-[11px] text-amber-800 bg-amber-50/70 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    <strong>Note:</strong> {mon.warnings[0]}
                  </div>
                )}

                {/* Recent Execution History */}
                {mon.recent_history.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-slate-100">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>Recent Runs ({mon.recent_history.length})</span>
                    </div>
                    <div className="space-y-1 max-h-24 overflow-y-auto text-[11px]">
                      {mon.recent_history.slice(0, 3).map((h) => (
                        <div key={h.execution_id} className="flex items-center justify-between text-slate-600 bg-slate-50/60 px-2 py-1 rounded">
                          <span className="font-mono">{h.execution_id}</span>
                          <span>{h.status} • {h.generated_results_count} items • {h.duration_ms.toFixed(0)}ms</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Global Architecture Topology Diagram */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">End-to-End Multi-Agent RAG Pipeline (Milestones 1–3)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Unified knowledge base powering 4 specialized agents, Health Scoring, and Conversational RAG Assistant.
            </p>
          </div>
          <span className="text-xs font-mono px-3 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
            Architecture v3.0
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs">01</div>
            <div className="text-sm font-semibold text-slate-900">Document Ingestion</div>
            <p className="text-xs text-slate-500">PDF, DOCX, CSV, XLSX, TXT extraction with SHA-256 deduplication and workspace tagging.</p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs">02</div>
            <div className="text-sm font-semibold text-slate-900">ChromaDB Vector Index</div>
            <p className="text-xs text-slate-500">Sentence-boundary chunks embedded locally using Standard Semantic 384-d cosine vectors.</p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs">03</div>
            <div className="text-sm font-semibold text-slate-900">4 Cooperative Agents</div>
            <p className="text-xs text-slate-500">Scope, Risk, Blocker, and Documentation Generation Agents sharing validated schemas.</p>
          </div>
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/30 space-y-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-700 text-white flex items-center justify-center font-bold text-xs">04</div>
            <div className="text-sm font-semibold text-slate-900">Health & RAG Assistant</div>
            <p className="text-xs text-slate-500">Deterministic Health Scoring (40/35/25) + Project-isolated Conversational RAG Assistant.</p>
          </div>
        </div>
      </div>

      {/* Specialized Agent Specifications */}
      <div className="space-y-4">
        <h3 className="text-base font-bold text-slate-900">Agent Specifications & Data Contracts</h3>

        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {agents.map((agent) => {
            const isActive = selectedAgent?.agent_id === agent.agent_id;
            return (
              <button
                key={agent.agent_id}
                onClick={() => setActiveAgentId(agent.agent_id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition flex items-center gap-2 cursor-pointer ${isActive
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

        {selectedAgent && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-base font-bold text-slate-900">{selectedAgent.name}</h4>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                    Role: {selectedAgent.role}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">{selectedAgent.description}</p>
              </div>
              <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-md border border-emerald-200 self-start">
                {selectedAgent.status}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <span className="text-xs font-semibold text-slate-900 uppercase tracking-wider block">Core Responsibilities</span>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {selectedAgent.responsibilities.map((r, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3">
                <span className="text-xs font-semibold text-slate-900 uppercase tracking-wider block">Target Artifacts & Flow</span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedAgent.input_artifacts.map((artifact, i) => (
                    <span key={i} className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-medium border border-slate-200">
                      {artifact}
                    </span>
                  ))}
                </div>
                <ul className="space-y-1 text-xs text-slate-600 pt-1">
                  {selectedAgent.interactions.map((inter, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{inter}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <span className="text-xs font-semibold text-slate-900 uppercase tracking-wider block">Output Schema</span>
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
