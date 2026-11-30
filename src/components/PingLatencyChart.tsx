import React from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, ChevronDown, ChevronUp } from 'lucide-react';
import {
  computePingStats,
  type PingHealthStatus,
  type PingSample,
} from '../sim/pingTelemetry';

export interface PingLatencyChartProps {
  history: PingSample[];
  isPrimaryCableCut: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  showHeader?: boolean;
}

const STATUS_VISUALS: Record<
  PingHealthStatus,
  { stroke: string; textClass: string; borderClass: string }
> = {
  optimal: {
    stroke: '#22d3ee',
    textClass: 'text-cyan-300',
    borderClass: 'border-slate-800/90',
  },
  elevated: {
    stroke: '#f59e0b',
    textClass: 'text-amber-300',
    borderClass: 'border-amber-500/40',
  },
  degraded: {
    stroke: '#fb7185',
    textClass: 'text-rose-400',
    borderClass: 'border-rose-500/50',
  },
};

export const PingLatencyChart: React.FC<PingLatencyChartProps> = ({
  history,
  isPrimaryCableCut,
  collapsed = false,
  onToggleCollapse,
  showHeader = true,
}) => {
  const stats = computePingStats(history);
  const visual = STATUS_VISUALS[stats.status];
  const latestRoute =
    history.length > 0 ? history[history.length - 1].routeTag : 'Normal Fiber';

  return (
    <section
      aria-label="Grafik Fluktuasi Ping Latensi Real-Time"
      data-testid="ping-latency-chart"
      data-ping-ms={String(stats.currentMs)}
      data-ping-status={stats.status}
      data-ping-samples={String(history.length)}
      className={`rounded-xl border ${visual.borderClass} bg-[#050b18]/94 shadow-2xl overflow-hidden`}
    >
      {showHeader && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-800/85 px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <Activity
              className={`h-3.5 w-3.5 shrink-0 ${visual.textClass}`}
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
              Ping Latensi Live
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`font-mono text-xs font-bold tabular-nums ${visual.textClass}`}
              data-testid="ping-current-value"
            >
              {stats.currentMs} ms
            </span>
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={
                  collapsed ? 'Perluas grafik ping' : 'Perkecil grafik ping'
                }
                aria-expanded={!collapsed}
                className="flex h-6 w-6 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-400"
              >
                {collapsed ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {!collapsed && (
        <div className="p-3 space-y-2">
          {/* Top condition & live metric summary */}
          <div className="flex items-baseline justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={`font-semibold truncate ${visual.textClass}`}>
                {stats.statusLabel}
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-[10px] text-slate-400 truncate">
                {latestRoute}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
              Jitter ±{stats.jitterMs} ms
            </span>
          </div>

          {/* Real-time Recharts Line Chart */}
          <div className="h-[118px] w-full">
            <ResponsiveContainer width="100%" height={118}>
              <LineChart
                data={history}
                margin={{ top: 6, right: 6, left: -20, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="rgba(51, 65, 85, 0.45)"
                  strokeDasharray="2 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fill: '#64748b', fontSize: 9, fontFamily: 'monospace' }}
                  tickLine={false}
                  axisLine={{ stroke: '#1e293b' }}
                  interval="preserveStartEnd"
                  minTickGap={28}
                />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 9, fontFamily: 'monospace' }}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                  domain={[
                    0,
                    (dataMax: number) =>
                      Math.max(120, Math.ceil((dataMax + 25) / 40) * 40),
                  ]}
                  tickFormatter={(v: number) => `${v}`}
                />
                <Tooltip
                  isAnimationActive={false}
                  contentStyle={{
                    backgroundColor: '#070d1a',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    padding: '6px 9px',
                    fontSize: '11px',
                    fontFamily: 'monospace',
                    color: '#e2e8f0',
                  }}
                  labelStyle={{ color: '#94a3b8', marginBottom: '2px' }}
                  formatter={(value: unknown, name: unknown) => {
                    const num = typeof value === 'number' ? value : Number(value ?? 0);
                    const label =
                      name === 'pingMs' ? 'Ping Aktual' : 'Baseline Rute';
                    return [`${num} ms`, label];
                  }}
                />
                <Line
                  type="stepAfter"
                  dataKey="baselineMs"
                  stroke="#475569"
                  strokeWidth={1.15}
                  strokeDasharray="3 3"
                  dot={false}
                  activeDot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="pingMs"
                  stroke={visual.stroke}
                  strokeWidth={2.2}
                  dot={false}
                  activeDot={{ r: 3.5, fill: visual.stroke, strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Bottom tabular min / avg / peak readout */}
          <div className="grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-2 font-mono text-[10px] tabular-nums">
            <div>
              <span className="block text-slate-500">Min</span>
              <span className="font-semibold text-slate-200">{stats.minMs} ms</span>
            </div>
            <div>
              <span className="block text-slate-500">Rata-rata</span>
              <span className="font-semibold text-slate-100">{stats.avgMs} ms</span>
            </div>
            <div className="text-right">
              <span className="block text-slate-500">
                {isPrimaryCableCut ? 'Puncak Failover' : 'Puncak'}
              </span>
              <span
                className={`font-semibold ${
                  isPrimaryCableCut ? 'text-rose-400' : 'text-slate-200'
                }`}
              >
                {stats.maxMs} ms
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
