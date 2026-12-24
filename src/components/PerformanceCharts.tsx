/**
 * Kumpulan komponen visualisasi analitik lanjutan untuk halaman **Performa**:
 * 1. `EquityBarChart`       : Bar vertikal capsule (bar profit tertinggi disorot cyan terang)
 * 2. `TradePnlLineChart`    : Grafik garis pergerakan PnL per eksekusi
 * 3. `WinRateTrendChart`    : Grafik tren Win Rate kumulatif (%) dari waktu ke waktu
 * 4. `CalendarHeatmap`      : Matriks aktivitas & hasil harian 10 minggu terakhir
 *
 * Seluruh data dihitung langsung dari transaksi nyata di SQLite (`trades`).
 */
"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EquityCurvePoint, TradeItem } from "@/types";

/** Helper format nominal PnL bertanda `+`/`-`. */
function formatSigned(value: number): string {
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(value)}`;
}

/** Helper format ringkas sumbu Y (contoh: 100K, 1.2M). */
function formatCompactAxis(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}K`;
  return String(value);
}

/* ========================================================================== */
/* 1. EQUITY BAR CHART (Capsule bars bergaya referensi #1)                    */
/* ========================================================================== */

/** Properti komponen `EquityBarChart`. */
interface EquityBarChartProps {
  points: EquityCurvePoint[];
  isDark?: boolean;
}

/**
 * Grafik batang vertikal membulat untuk membandingkan nominal PnL antar trade.
 * Trade dengan profit terbesar otomatis disorot dengan warna cyan terang,
 * sementara trade minus mengarah ke bawah garis 0 berwarna rose.
 */
export function EquityBarChart({ points, isDark = true }: EquityBarChartProps) {
  const bestIndex = useMemo(() => {
    if (points.length === 0) return -1;
    let idx = 0;
    for (let i = 1; i < points.length; i++) {
      if (points[i].pnlAmount > points[idx].pnlAmount) idx = i;
    }
    return idx;
  }, [points]);

  if (points.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
        Belum ada eksekusi tertutup untuk ditampilkan.
      </div>
    );
  }

  const data = points.map((p, idx) => ({
    label: p.symbol,
    rawPnl: p.pnlAmount,
    isWin: p.pnlAmount >= 0,
    isBest: idx === bestIndex && p.pnlAmount > 0,
  }));

  return (
    <div className="h-56 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 14, right: 12, left: 0, bottom: 2 }}>
          <CartesianGrid
            stroke={isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.07)"}
            vertical={false}
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            interval={0}
            tick={{ fill: "#64748b", fontSize: 11 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#64748b", fontSize: 11 }}
            tickFormatter={formatCompactAxis}
            width={56}
          />
          <ReferenceLine
            y={0}
            stroke={isDark ? "rgba(148,163,184,0.35)" : "rgba(100,116,139,0.45)"}
          />
          <Tooltip
            cursor={{ fill: isDark ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.04)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as (typeof data)[number];
              return (
                <div className="rounded-xl border border-white/15 bg-[#0e1a22] px-3 py-2 text-xs shadow-xl">
                  <p className="font-mono text-slate-400">{d.label}</p>
                  <p
                    className={`mt-0.5 font-mono font-bold tabular-nums ${
                      d.isWin ? "text-cyan-300" : "text-rose-400"
                    }`}
                  >
                    {formatSigned(d.rawPnl)}
                  </p>
                </div>
              );
            }}
          />
          <Bar
            dataKey="rawPnl"
            radius={[8, 8, 8, 8]}
            maxBarSize={44}
            isAnimationActive={false}
          >
            {data.map((entry, idx) => (
              <Cell
                key={idx}
                fill={
                  entry.isBest
                    ? "#22c5f7"
                    : entry.isWin
                      ? isDark
                        ? "#1e293b"
                        : "#cbd5e1"
                      : isDark
                        ? "rgba(244,63,94,0.55)"
                        : "rgba(225,29,72,0.65)"
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ========================================================================== */
/* 2. TRADE PNL LINE CHART                                                    */
/* ========================================================================== */

/**
 * Grafik garis biru-cyan menunjukkan progres kumulatif PnL seperti panel "Monthly P&L".
 */
export function TradePnlLineChart({
  points,
  isDark = true,
}: EquityBarChartProps) {
  if (points.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
        Belum ada data PnL untuk ditampilkan.
      </div>
    );
  }

  const data =
    points.length === 1
      ? [
          { label: "Start", cumulativePnl: 0 },
          { label: points[0].symbol, cumulativePnl: points[0].cumulativePnl },
        ]
      : points.map((p) => ({ label: p.symbol, cumulativePnl: p.cumulativePnl }));

  return (
    <div className="h-56 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 14, right: 12, left: 4, bottom: 2 }}>
          <CartesianGrid
            stroke={isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.07)"}
            vertical={false}
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            interval={0}
            padding={{ left: 20, right: 20 }}
            tick={{ fill: "#64748b", fontSize: 11 }}
          />
          <YAxis
            orientation="right"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#64748b", fontSize: 11 }}
            tickFormatter={formatCompactAxis}
            width={54}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as {
                label: string;
                cumulativePnl: number;
              };
              return (
                <div className="rounded-xl border border-white/15 bg-[#0e1a22] px-3 py-2 text-xs shadow-xl">
                  <p className="font-mono text-slate-400">{d.label}</p>
                  <p className="mt-0.5 font-mono font-bold text-sky-300 tabular-nums">
                    {formatSigned(d.cumulativePnl)}
                  </p>
                </div>
              );
            }}
          />
          <Line
            type="linear"
            dataKey="cumulativePnl"
            stroke="#38bdf8"
            strokeWidth={2}
            isAnimationActive={false}
            dot={{ r: 3.5, fill: "#38bdf8", strokeWidth: 0 }}
            activeDot={{ r: 5, fill: "#7dd3fc" }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ========================================================================== */
/* 3. WIN RATE TREND CHART                                                    */
/* ========================================================================== */

/** Properti komponen `WinRateTrendChart`. */
interface WinRateTrendChartProps {
  trades: TradeItem[];
  isDark?: boolean;
}

/**
 * Grafik area hijau menunjukkan perubahan **Win Rate kumulatif (%)** seiring
 * bertambahnya trade saham yang ditutup.
 */
export function WinRateTrendChart({
  trades,
  isDark = true,
}: WinRateTrendChartProps) {
  const trendData = useMemo(() => {
    const closed = trades
      .filter((t) => t.status === "closed" && t.outcome !== null)
      .sort((a, b) =>
        (a.closedAt ?? a.updatedAt).localeCompare(b.closedAt ?? b.updatedAt)
      );

    let wins = 0;
    return closed.map((t, index) => {
      if (t.outcome === "win") wins += 1;
      const winRate = Math.round((wins / (index + 1)) * 100);
      return {
        label: t.symbol,
        winRate,
        date: (t.closedAt ?? t.updatedAt).slice(0, 10),
      };
    });
  }, [trades]);

  if (trendData.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
        Tutup minimal satu trade untuk melihat tren win rate.
      </div>
    );
  }

  return (
    <div className="h-44 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={trendData}
          margin={{ top: 10, right: 12, left: 4, bottom: 2 }}
        >
          <defs>
            <linearGradient id="winRateGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#34d399" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke={isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.06)"}
            vertical={false}
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            interval={0}
            padding={{ left: 20, right: 20 }}
            tick={{ fill: "#64748b", fontSize: 11 }}
          />
          <YAxis
            domain={[0, 100]}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#64748b", fontSize: 11 }}
            tickFormatter={(v) => `${v}%`}
            width={46}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as (typeof trendData)[number];
              return (
                <div className="rounded-xl border border-white/15 bg-[#0e1a22] px-3 py-2 text-xs shadow-xl">
                  <p className="text-slate-400">
                    {d.date} · {d.label}
                  </p>
                  <p className="mt-0.5 font-mono font-bold text-emerald-400">
                    Win Rate: {d.winRate}%
                  </p>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="winRate"
            stroke="#34d399"
            strokeWidth={2}
            fill="url(#winRateGrad)"
            dot={{ r: 3, fill: "#34d399", strokeWidth: 0 }}
            activeDot={{ r: 5, fill: "#ffffff", stroke: "#34d399", strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ========================================================================== */
/* 4. CALENDAR HEATMAP (Matriks 10 minggu bergaya referensi #1)               */
/* ========================================================================== */

/** Representasi satu sel tanggal di dalam heatmap kalender. */
interface HeatmapCell {
  dateKey: string;
  count: number;
  pnl: number;
}

/** Properti komponen `CalendarHeatmap`. */
interface CalendarHeatmapProps {
  trades: TradeItem[];
}

/**
 * Matriks aktivitas trading harian 10 minggu terakhir (70 hari).
 * Hari profit menyala cyan/teal terang, hari minus berwarna rose lembut.
 */
export function CalendarHeatmap({ trades }: CalendarHeatmapProps) {
  const [hovered, setHovered] = useState<HeatmapCell | null>(null);

  const cells = useMemo<HeatmapCell[]>(() => {
    const byDay = new Map<string, { count: number; pnl: number }>();
    for (const trade of trades) {
      const dateStr = (trade.closedAt ?? trade.executedAt ?? trade.plannedAt).slice(
        0,
        10
      );
      if (!dateStr) continue;
      const prev = byDay.get(dateStr) ?? { count: 0, pnl: 0 };
      byDay.set(dateStr, {
        count: prev.count + 1,
        pnl: prev.pnl + (trade.pnlAmount ?? 0),
      });
    }

    const totalDays = 70; // 10 minggu x 7 hari
    const today = new Date();
    const list: HeatmapCell[] = [];
    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const stat = byDay.get(key);
      list.push({
        dateKey: key,
        count: stat?.count ?? 0,
        pnl: stat?.pnl ?? 0,
      });
    }
    return list;
  }, [trades]);

  /** Menentukan warna kotak berdasarkan jumlah transaksi dan hasil PnL harian. */
  function getCellClass(cell: HeatmapCell): string {
    if (cell.count === 0) return "bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]";
    if (cell.pnl > 150_000) return "bg-cyan-300 shadow-[0_0_12px_rgba(103,232,249,0.55)]";
    if (cell.pnl > 0) return "bg-cyan-500/80";
    if (cell.pnl < 0) return "bg-rose-500/65";
    return "bg-teal-700/75";
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
        {cells.map((cell) => (
          <button
            key={cell.dateKey}
            type="button"
            onMouseEnter={() => setHovered(cell)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(cell)}
            title={`${cell.dateKey}: ${cell.count} trade (${formatSigned(cell.pnl)})`}
            className={`aspect-square w-full cursor-pointer rounded-md transition-transform hover:scale-110 ${getCellClass(cell)}`}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <span>
          {hovered ? (
            <span className="font-mono text-[var(--text-secondary)]">
              {hovered.dateKey}: {hovered.count} trade (
              <span
                className={
                  hovered.pnl > 0
                    ? "text-emerald-400"
                    : hovered.pnl < 0
                      ? "text-rose-400"
                      : ""
                }
              >
                {formatSigned(hovered.pnl)}
              </span>
              )
            </span>
          ) : (
            "Arahkan kursor ke kotak untuk detail harian"
          )}
        </span>

        <div className="flex items-center gap-1.5">
          <span>Kosong</span>
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]" />
          <span className="h-2.5 w-2.5 rounded-sm bg-teal-700/75" />
          <span className="h-2.5 w-2.5 rounded-sm bg-cyan-500/80" />
          <span className="h-2.5 w-2.5 rounded-sm bg-cyan-300" />
          <span>Profit</span>
        </div>
      </div>
    </div>
  );
}
