import React, { useState, useEffect } from 'react';
import {
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  SlidersHorizontal,
  TrendingUp,
  Info,
  Lightbulb
} from 'lucide-react';
import { ProjectHealthScore, HealthHistoryEntry, HealthWeights } from '../../types';
import { apiClient } from '../../api/client';
import {
  ProjectHealthRadar,
  DimensionContributionChart,
  HealthTrendLineChart,
} from './HealthCharts';

interface ProjectHealthViewProps {
  projectId: string;
  onHealthUpdated?: (health: ProjectHealthScore) => void;
}

export const ProjectHealthView: React.FC<ProjectHealthViewProps> = ({
  projectId,
  onHealthUpdated,
}) => {
  const [health, setHealth] = useState<ProjectHealthScore | null>(null);
  const [history, setHistory] = useState<HealthHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showWeights, setShowWeights] = useState(false);
  const [weights, setWeights] = useState<HealthWeights>({
    scope_clarity: 0.40,
    timeline_health: 0.35,
    blocker_health: 0.25,
  });

  useEffect(() => {
    loadHealth();
  }, [projectId]);

  const loadHealth = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [h, hist] = await Promise.all([
        apiClient.getProjectHealth(projectId),
        apiClient.getProjectHealthHistory(projectId),
      ]);
      setHealth(h);
      if (h?.weights) setWeights(h.weights);
      setHistory(hist);
      onHealthUpdated?.(h);
    } catch (err: any) {
      console.error('Failed to fetch health:', err);
      setErrorMsg(err?.message || 'Unable to load project health score from backend.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecalculate = async () => {
    setRecalculating(true);
    setErrorMsg(null);
    try {
      const h = await apiClient.recalculateProjectHealth(projectId, weights);
      const hist = await apiClient.getProjectHealthHistory(projectId);
      setHealth(h);
      if (h?.weights) setWeights(h.weights);
      setHistory(hist);
      onHealthUpdated?.(h);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Project health recalculation failed.');
    } finally {
      setRecalculating(false);
    }
  };

  const weightSum = weights.scope_clarity + weights.timeline_health + weights.blocker_health;

  const getBadgeStyle = (classification: string) => {
    if (classification === 'Healthy') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (classification === 'At Risk') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (classification === 'Critical') return 'bg-rose-50 text-rose-800 border-rose-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  const getBarColor = (score?: number | null) => {
    if (score === null || score === undefined) return 'bg-slate-300';
    if (score >= 80) return 'bg-emerald-600';
    if (score >= 60) return 'bg-amber-500';
    return 'bg-rose-600';
  };

  const getStrokeColor = (score?: number | null) => {
    if (score === null || score === undefined) return '#cbd5e1';
    if (score >= 80) return '#059669';
    if (score >= 60) return '#d97706';
    return '#e11d48';
  };

  const scoreValue = health?.overall_score ?? 0;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, scoreValue)) / 100) * circumference;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Project Health Scoring</h2>
          <p className="text-sm text-slate-500 mt-1">
            Deterministic multi-dimensional health evaluation across Scope Clarity, Timeline Health, and Blocker Exposure.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => setShowWeights(!showWeights)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Configure Weights</span>
          </button>

          <button
            onClick={handleRecalculate}
            disabled={recalculating || loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${recalculating ? 'animate-spin' : ''}`} />
            <span>{recalculating ? 'Calculating...' : 'Recalculate Health'}</span>
          </button>
        </div>
      </div>

      {/* Configurable Weights Panel */}
      {showWeights && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Dimension Weights (Auto-Normalized to 100%)</h3>
            <button
              onClick={() => setWeights({ scope_clarity: 0.40, timeline_health: 0.35, blocker_health: 0.25 })}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 underline cursor-pointer"
            >
              Reset Defaults (40 / 35 / 25)
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
            {[
              { key: 'scope_clarity' as const, label: 'Scope Clarity Weight' },
              { key: 'timeline_health' as const, label: 'Timeline Health Weight' },
              { key: 'blocker_health' as const, label: 'Blocker Health Weight' },
            ].map((item) => {
              const normalizedPct = weightSum > 0 ? Math.round((weights[item.key] / weightSum) * 100) : 0;
              return (
                <div key={item.key} className="space-y-1.5">
                  <div className="flex justify-between font-semibold text-slate-700">
                    <span>{item.label}</span>
                    <span className="font-mono text-blue-700">{normalizedPct}% effective</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.80}
                    step={0.05}
                    value={weights[item.key]}
                    onChange={(e) => setWeights({ ...weights, [item.key]: parseFloat(e.target.value) })}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-end">
            <button
              onClick={handleRecalculate}
              disabled={recalculating}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {recalculating ? 'Calculating...' : 'Apply Weights & Recalculate'}
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button
            onClick={loadHealth}
            className="px-3 py-1 rounded-lg bg-white border border-rose-200 font-semibold hover:bg-rose-100 transition cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !health ? (
        <div className="bg-white p-12 rounded-xl border border-slate-200 text-center text-sm text-slate-500">
          Evaluating project health metrics...
        </div>
      ) : !health ? (
        <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-sm text-slate-500 space-y-3">
          <p>Project health score is not loaded yet.</p>
          <button
            onClick={handleRecalculate}
            disabled={recalculating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${recalculating ? 'animate-spin' : ''}`} />
            <span>Calculate Project Health</span>
          </button>
        </div>
      ) : health && (
        <>
          {/* Top Overview Card with Gauge */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs flex flex-col lg:flex-row items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center gap-6">
              {/* SVG Circular Gauge */}
              <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
                <svg className="w-36 h-36 -rotate-90" viewBox="0 0 140 140">
                  <circle cx="70" cy="70" r={radius} stroke="#e2e8f0" strokeWidth="12" fill="none" />
                  {health.overall_score !== null && health.overall_score !== undefined && (
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      stroke={getStrokeColor(health.overall_score)}
                      strokeWidth="12"
                      strokeLinecap="round"
                      fill="none"
                      strokeDasharray={circumference}
                      strokeDashoffset={offset}
                    />
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-extrabold text-slate-900">
                    {health.overall_score !== null && health.overall_score !== undefined
                      ? health.overall_score
                      : 'N/A'}
                  </span>
                  <span className="text-xs font-medium text-slate-500">out of 100</span>
                </div>
              </div>

              <div className="space-y-2 text-center sm:text-left">
                <div className="flex items-center justify-center sm:justify-start gap-2.5 flex-wrap">
                  <span className={`px-3 py-1 rounded-lg text-xs font-bold border ${getBadgeStyle(health.classification)}`}>
                    {health.classification}
                  </span>
                  {health.is_provisional && (
                    <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Provisional (Incomplete Evidence)
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  Composite Health Formula
                </h3>
                <p className="text-xs text-indigo-950 font-mono bg-indigo-50/70 px-3 py-1.5 rounded-lg border border-indigo-200 inline-block">
                  Score = (Scope × {(health.weights.scope_clarity * 100).toFixed(0)}%) + (Timeline × {(health.weights.timeline_health * 100).toFixed(0)}%) + (Blockers × {(health.weights.blocker_health * 100).toFixed(0)}%)
                </p>
                <div className="text-xs text-slate-400">
                  Last calculated: {new Date(health.calculated_at).toLocaleString()}
                </div>
              </div>
            </div>

            {/* Key Metrics Snapshot */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-3 w-full lg:w-72 shrink-0">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="text-slate-500">Documents</div>
                <div className="text-base font-bold text-slate-900">{health.metrics_snapshot?.documents_count ?? 0}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="text-slate-500">Completed Tasks</div>
                <div className="text-base font-bold text-slate-900">
                  {health.metrics_snapshot?.completed_tasks ?? 0}/{health.metrics_snapshot?.total_tasks ?? 0}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="text-slate-500">Overdue Tasks</div>
                <div className="text-base font-bold text-rose-700">{health.metrics_snapshot?.overdue_tasks ?? 0}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="text-slate-500">Active Blockers</div>
                <div className="text-base font-bold text-amber-700">{health.metrics_snapshot?.active_blockers_count ?? 0}</div>
              </div>
            </div>
          </div>

          {/* Radar & Weighted Contribution Graphs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <ProjectHealthRadar health={health} />
            <DimensionContributionChart health={health} />
          </div>

          {/* Three Dimension Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[health.scope_clarity, health.timeline_health, health.blocker_health].map((dim) => (
              <div key={dim.dimension} className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{dim.dimension}</h4>
                    <span className="text-xs text-slate-500">
                      Weight: {(dim.weight * 100).toFixed(0)}% • Contribution: +{dim.weighted_contribution}
                    </span>
                  </div>
                  <span className="text-xl font-extrabold text-slate-900">
                    {dim.score !== null && dim.score !== undefined ? `${dim.score}` : 'N/A'}
                  </span>
                </div>

                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${getBarColor(dim.score)}`}
                    style={{ width: `${dim.score ?? 0}%` }}
                  />
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{dim.explanation}</p>

                {dim.missing_data_notes.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-800 space-y-1">
                    {dim.missing_data_notes.map((n, i) => (
                      <div key={i} className="flex items-start gap-1.5">
                        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{n}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Factors & Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Positive Factors */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Contributing Positive Factors</span>
              </h4>
              {health.positive_factors.length === 0 ? (
                <p className="text-xs text-slate-400">No positive evidence verified yet.</p>
              ) : (
                <ul className="space-y-2 text-xs text-slate-700">
                  {health.positive_factors.map((f, i) => (
                    <li key={i} className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-100 flex items-start gap-2">
                      <span className="text-emerald-600 font-bold">+</span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Negative Factors */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600" />
                <span>Risk & Penalty Factors</span>
              </h4>
              {health.negative_factors.length === 0 ? (
                <p className="text-xs text-slate-400">No negative deductions recorded.</p>
              ) : (
                <ul className="space-y-2 text-xs text-slate-700">
                  {health.negative_factors.map((f, i) => (
                    <li key={i} className="p-2.5 rounded-lg bg-rose-50/50 border border-rose-100 flex items-start gap-2">
                      <span className="text-rose-600 font-bold">−</span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Recommendations */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-600" />
                <span>Improvement Recommendations</span>
              </h4>
              <ul className="space-y-2 text-xs text-slate-700">
                {health.recommendations.map((r, i) => (
                  <li key={i} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2">
                    <span className="font-mono font-bold text-slate-500">{i + 1}.</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Health History Trend */}
          {history.length > 0 && (
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-blue-600" />
                  <span>Health Score Trend &amp; History ({history.length} snapshots)</span>
                </h4>
                <span className="text-xs text-slate-400">Most recent runs</span>
              </div>

              <HealthTrendLineChart history={history} />

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5 pt-2 border-t border-slate-100">
                {history.slice(-8).map((h, idx) => (
                  <div key={idx} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">{h.overall_score ?? 'N/A'}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getBadgeStyle(h.classification)}`}>
                        {h.classification}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div className={`h-full ${getBarColor(h.overall_score)}`} style={{ width: `${h.overall_score ?? 0}%` }} />
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {new Date(h.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
