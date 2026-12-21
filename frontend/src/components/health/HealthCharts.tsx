import React, { useState } from 'react';
import { ProjectHealthScore, HealthHistoryEntry } from '../../types';

interface RadarAxis {
  key: string;
  label: string;
  shortLabel: string;
  value: number | null;
  detail: string;
}

interface ProjectHealthRadarProps {
  health: ProjectHealthScore;
}

export const ProjectHealthRadar: React.FC<ProjectHealthRadarProps> = ({ health }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalTasks = Number(health.metrics_snapshot?.total_tasks ?? 0);
  const completedTasks = Number(health.metrics_snapshot?.completed_tasks ?? 0);
  const riskScoreRaw = health.metrics_snapshot?.risk_score;

  const taskCompletionPct =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : null;
  const riskControlPct =
    typeof riskScoreRaw === 'number'
      ? Math.max(0, Math.min(100, Math.round(100 - riskScoreRaw)))
      : null;

  const axes: RadarAxis[] = [
    {
      key: 'scope',
      label: 'Scope Clarity',
      shortLabel: 'Scope',
      value: health.scope_clarity.score ?? null,
      detail:
        health.scope_clarity.score !== null && health.scope_clarity.score !== undefined
          ? `${health.scope_clarity.score}/100 (Weight ${(health.scope_clarity.weight * 100).toFixed(0)}%)`
          : 'Unavailable',
    },
    {
      key: 'timeline',
      label: 'Timeline Health',
      shortLabel: 'Timeline',
      value: health.timeline_health.score ?? null,
      detail:
        health.timeline_health.score !== null && health.timeline_health.score !== undefined
          ? `${health.timeline_health.score}/100 (Weight ${(health.timeline_health.weight * 100).toFixed(0)}%)`
          : 'Unavailable',
    },
    {
      key: 'blockers',
      label: 'Blocker Health',
      shortLabel: 'Blockers',
      value: health.blocker_health.score ?? null,
      detail:
        health.blocker_health.score !== null && health.blocker_health.score !== undefined
          ? `${health.blocker_health.score}/100 (${health.metrics_snapshot?.active_blockers_count ?? 0} active)`
          : 'Unavailable',
    },
    {
      key: 'risk_control',
      label: 'Risk Control',
      shortLabel: 'Risk Control',
      value: riskControlPct,
      detail:
        typeof riskScoreRaw === 'number'
          ? `${riskControlPct}/100 (Risk Index ${riskScoreRaw}/100)`
          : 'Run Risk Agent to measure',
    },
    {
      key: 'tasks',
      label: 'Task Completion',
      shortLabel: 'Task Done',
      value: taskCompletionPct,
      detail:
        totalTasks > 0
          ? `${taskCompletionPct}% (${completedTasks}/${totalTasks} tasks completed)`
          : 'No task tracker rows found',
    },
  ];

  const cx = 160;
  const cy = 145;
  const maxR = 92;
  const rings = [20, 40, 60, 80, 100];
  const n = axes.length;

  const getPoint = (index: number, pct: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / n;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const getPolygonPoints = (values: number[]) =>
    values
      .map((val, idx) => {
        const pt = getPoint(idx, val);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');

  const isUnavailable = health.overall_score === null || health.overall_score === undefined;
  const plotValues = axes.map((a) => (a.value !== null ? a.value : 0));
  const healthyTargetPoints = getPolygonPoints(axes.map(() => 80));
  const dataPointsStr = getPolygonPoints(plotValues);
  const activeAxis = hoveredIdx !== null ? axes[hoveredIdx] : null;

  return (
    <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-slate-900">Health Dimension Radar</h4>
          <p className="text-xs text-slate-500">
            5-axis profile vs 80% healthy benchmark
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500 shrink-0">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-blue-600/30 border border-blue-600" />
            Current
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 border-t-2 border-dashed border-emerald-500" />
            80 Target
          </span>
        </div>
      </div>

      <div className="relative flex items-center justify-center">
        <svg viewBox="0 0 320 295" className="w-full max-w-[330px] h-auto select-none">
          {/* Concentric pentagon grid rings */}
          {rings.map((ring) => (
            <polygon
              key={ring}
              points={getPolygonPoints(axes.map(() => ring))}
              fill={ring === 100 ? '#f8fafc' : 'none'}
              stroke={ring === 80 ? '#cbd5e1' : '#e2e8f0'}
              strokeWidth={ring === 100 ? '1.2' : '1'}
            />
          ))}

          {/* Scale labels on top axis */}
          {[40, 80, 100].map((val) => {
            const p = getPoint(0, val);
            return (
              <text
                key={val}
                x={p.x + 5}
                y={p.y + 3}
                fontSize="9"
                fill="#94a3b8"
                fontFamily="monospace"
              >
                {val}
              </text>
            );
          })}

          {/* Spokes */}
          {axes.map((ax, idx) => {
            const outer = getPoint(idx, 100);
            return (
              <line
                key={ax.key}
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
            );
          })}

          {/* Healthy 80% dashed target polygon */}
          <polygon
            points={healthyTargetPoints}
            fill="none"
            stroke="#10b981"
            strokeWidth="1.5"
            strokeDasharray="4 3"
            opacity="0.75"
          />

          {/* Actual Data Polygon */}
          {!isUnavailable && (
            <polygon
              points={dataPointsStr}
              fill="rgba(37, 99, 235, 0.18)"
              stroke="#2563eb"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          )}

          {/* Data Vertices & Axis Labels */}
          {axes.map((ax, idx) => {
            const pt = getPoint(idx, ax.value ?? 0);
            const labelPt = getPoint(idx, 123);
            const textAnchor =
              Math.abs(labelPt.x - cx) < 10
                ? 'middle'
                : labelPt.x > cx
                ? 'start'
                : 'end';
            const isHovered = hoveredIdx === idx;

            return (
              <g
                key={ax.key}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <text
                  x={labelPt.x}
                  y={labelPt.y}
                  textAnchor={textAnchor}
                  dominantBaseline="central"
                  fontSize="11"
                  fontWeight={isHovered ? '700' : '600'}
                  fill={isHovered ? '#1e40af' : '#334155'}
                >
                  {ax.shortLabel}
                </text>
                <text
                  x={labelPt.x}
                  y={labelPt.y + 13}
                  textAnchor={textAnchor}
                  dominantBaseline="central"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="monospace"
                  fill={ax.value !== null ? '#2563eb' : '#94a3b8'}
                >
                  {ax.value !== null ? `${ax.value}` : 'N/A'}
                </text>

                {!isUnavailable && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHovered ? 6 : 4}
                    fill={isHovered ? '#1d4ed8' : '#2563eb'}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                )}
              </g>
            );
          })}
        </svg>

        {isUnavailable && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="px-3 py-1.5 rounded-lg bg-white/95 border border-slate-200 text-xs font-semibold text-slate-500 shadow-xs">
              Upload documents to plot radar metrics
            </span>
          </div>
        )}
      </div>

      <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between gap-2 min-h-[36px]">
        {activeAxis ? (
          <>
            <span className="font-semibold text-slate-900">{activeAxis.label}:</span>
            <span className="font-mono text-blue-700 font-semibold truncate">{activeAxis.detail}</span>
          </>
        ) : (
          <span className="text-slate-500">Hover any axis point to inspect dimension metrics.</span>
        )}
      </div>
    </div>
  );
};

interface DimensionContributionChartProps {
  health: ProjectHealthScore;
}

export const DimensionContributionChart: React.FC<DimensionContributionChartProps> = ({ health }) => {
  const dims = [
    { detail: health.scope_clarity, accent: 'bg-blue-600', lightBg: 'bg-blue-50', text: 'text-blue-700' },
    { detail: health.timeline_health, accent: 'bg-indigo-600', lightBg: 'bg-indigo-50', text: 'text-indigo-700' },
    { detail: health.blocker_health, accent: 'bg-emerald-600', lightBg: 'bg-emerald-50', text: 'text-emerald-700' },
  ];

  const getScoreColor = (s?: number | null) => {
    if (s === null || s === undefined) return 'bg-slate-300';
    if (s >= 80) return 'bg-emerald-600';
    if (s >= 60) return 'bg-amber-500';
    return 'bg-rose-600';
  };

  return (
    <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-slate-900">Weighted Score Graph</h4>
          <p className="text-xs text-slate-500">
            Dimension score (0–100) vs composite point contribution
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-mono font-bold shrink-0">
          {health.overall_score !== null && health.overall_score !== undefined
            ? `${health.overall_score} / 100`
            : 'N/A'}
        </span>
      </div>

      {/* Dimension Comparison Bars */}
      <div className="space-y-4">
        {dims.map(({ detail, lightBg, text }) => {
          const score = detail.score ?? 0;
          const maxWeighted = Math.round(detail.weight * 100 * 10) / 10;
          return (
            <div key={detail.dimension} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-slate-800 truncate">{detail.dimension}</span>
                  <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${lightBg} ${text}`}>
                    {(detail.weight * 100).toFixed(0)}% wt
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono">
                  <span className="text-slate-900 font-bold">
                    {detail.score !== null && detail.score !== undefined ? `${detail.score}/100` : 'N/A'}
                  </span>
                  <span className="text-slate-400">•</span>
                  <span className="text-blue-700 font-semibold">
                    +{detail.weighted_contribution} / {maxWeighted} pts
                  </span>
                </div>
              </div>

              <div className="relative w-full h-3.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
                {/* 80% Healthy benchmark marker */}
                <div
                  className="absolute top-0 bottom-0 w-px bg-emerald-600/60 z-10"
                  style={{ left: '80%' }}
                  title="Healthy threshold (80)"
                />
                {/* 60% At-Risk marker */}
                <div
                  className="absolute top-0 bottom-0 w-px bg-amber-500/60 z-10"
                  style={{ left: '60%' }}
                  title="At-Risk threshold (60)"
                />
                <div
                  className={`h-full rounded-full transition-all duration-500 ${getScoreColor(detail.score)}`}
                  style={{ width: `${Math.max(0, Math.min(100, score))}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Stacked Contribution Bar to Composite Score */}
      <div className="pt-3 border-t border-slate-100 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700">Composite Health Composition</span>
          <span className="text-slate-500 font-mono">
            {health.overall_score !== null && health.overall_score !== undefined
              ? `${health.overall_score} total pts`
              : 'No active workspace evidence'}
          </span>
        </div>

        <div className="w-full h-5 bg-slate-100 rounded-lg overflow-hidden border border-slate-200 flex">
          {health.overall_score !== null && health.overall_score !== undefined ? (
            <>
              <div
                className="h-full bg-blue-600 transition-all duration-500"
                style={{ width: `${Math.max(0, health.scope_clarity.weighted_contribution)}%` }}
                title={`Scope Clarity: +${health.scope_clarity.weighted_contribution} pts`}
              />
              <div
                className="h-full bg-indigo-500 transition-all duration-500"
                style={{ width: `${Math.max(0, health.timeline_health.weighted_contribution)}%` }}
                title={`Timeline Health: +${health.timeline_health.weighted_contribution} pts`}
              />
              <div
                className="h-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${Math.max(0, health.blocker_health.weighted_contribution)}%` }}
                title={`Blocker Health: +${health.blocker_health.weighted_contribution} pts`}
              />
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" />
            Scope (+{health.scope_clarity.weighted_contribution})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-indigo-500" />
            Timeline (+{health.timeline_health.weighted_contribution})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
            Blockers (+{health.blocker_health.weighted_contribution})
          </span>
        </div>
      </div>
    </div>
  );
};

interface HealthTrendLineChartProps {
  history: HealthHistoryEntry[];
}

export const HealthTrendLineChart: React.FC<HealthTrendLineChartProps> = ({ history }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(true);

  const points = history.slice(-12);
  if (points.length === 0) return null;

  const w = 720;
  const h = 210;
  const padL = 36;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const getX = (idx: number) => {
    if (points.length === 1) return padL + innerW / 2;
    return padL + (idx / (points.length - 1)) * innerW;
  };
  const getY = (score?: number | null) => {
    const val = Math.max(0, Math.min(100, score ?? 0));
    return padT + innerH - (val / 100) * innerH;
  };

  const buildPath = (extractor: (e: HealthHistoryEntry) => number | null | undefined) =>
    points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(extractor(pt)).toFixed(1)}`)
      .join(' ');

  const overallPath = buildPath((e) => e.overall_score);
  const areaPath =
    points.length > 1
      ? `${overallPath} L ${getX(points.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-blue-600 rounded-full" />
            Overall Health
          </span>
          {showBreakdown && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-indigo-500 rounded-full" />
                Scope
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-amber-500 rounded-full" />
                Timeline
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-emerald-500 rounded-full" />
                Blockers
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowBreakdown(!showBreakdown)}
          className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer self-start sm:self-auto"
        >
          {showBreakdown ? 'Hide Dimension Lines' : 'Show Dimension Lines'}
        </button>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[460px] h-52 select-none">
          <defs>
            <linearGradient id="healthAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines & Thresholds */}
          {[0, 20, 40, 60, 80, 100].map((val) => {
            const y = getY(val);
            const isHealthy = val === 80;
            const isRisk = val === 60;
            return (
              <g key={val}>
                <line
                  x1={padL}
                  y1={y}
                  x2={w - padR}
                  y2={y}
                  stroke={isHealthy ? '#10b981' : isRisk ? '#f59e0b' : '#e2e8f0'}
                  strokeWidth={isHealthy || isRisk ? '1.2' : '1'}
                  strokeDasharray={isHealthy || isRisk ? '4 3' : undefined}
                  opacity={isHealthy || isRisk ? 0.65 : 1}
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fontFamily="monospace"
                  fill={isHealthy ? '#059669' : isRisk ? '#d97706' : '#94a3b8'}
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* Area under Overall Score */}
          {areaPath && <path d={areaPath} fill="url(#healthAreaGrad)" />}

          {/* Optional Dimension Lines */}
          {showBreakdown && points.length > 1 && (
            <>
              <path
                d={buildPath((e) => e.scope_clarity_score)}
                fill="none"
                stroke="#6366f1"
                strokeWidth="1.5"
                opacity="0.7"
              />
              <path
                d={buildPath((e) => e.timeline_health_score)}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1.5"
                opacity="0.7"
              />
              <path
                d={buildPath((e) => e.blocker_health_score)}
                fill="none"
                stroke="#10b981"
                strokeWidth="1.5"
                opacity="0.7"
              />
            </>
          )}

          {/* Overall Health Line */}
          {points.length > 1 && (
            <path
              d={overallPath}
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Interactive Data Points */}
          {points.map((pt, idx) => {
            const x = getX(idx);
            const y = getY(pt.overall_score);
            const isHovered = hoveredIdx === idx;
            return (
              <g
                key={`${pt.timestamp}-${idx}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + innerH}
                  stroke="#94a3b8"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                  opacity={isHovered ? 0.6 : 0}
                />
                <circle
                  cx={x}
                  cy={y}
                  r={isHovered ? 6 : 4}
                  fill="#2563eb"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text
                  x={x}
                  y={h - 10}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill={isHovered ? '#1e40af' : '#64748b'}
                  fontWeight={isHovered ? '700' : '500'}
                >
                  {new Date(pt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected / Latest Point Summary */}
      {hovered && (
        <div className="px-3.5 py-2 rounded-lg bg-indigo-50/60 border border-indigo-200/80 text-xs flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-slate-800">
            Snapshot ({new Date(hovered.timestamp).toLocaleString()}):
          </span>
          <div className="flex flex-wrap items-center gap-3 font-mono">
            <span className="font-bold text-blue-700">
              Overall: {hovered.overall_score ?? 'N/A'} ({hovered.classification})
            </span>
            <span className="text-indigo-700">Scope: {hovered.scope_clarity_score ?? '-'}</span>
            <span className="text-amber-700">Timeline: {hovered.timeline_health_score ?? '-'}</span>
            <span className="text-emerald-700">Blockers: {hovered.blocker_health_score ?? '-'}</span>
          </div>
        </div>
      )}
    </div>
  );
};

