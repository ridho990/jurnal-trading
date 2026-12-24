/**
 * Komponen grafik kurva ekuitas utama (`PerformanceAreaChart`) berbasis **Recharts**.
 *
 * Menampilkan perkembangan **PnL Kumulatif** (garis emerald/teal dengan area gradasi
 * halus) dan **PnL per Trade** (garis cyan tipis) lengkap dengan tooltip gelap
 * interaktif saat kursor diarahkan ke tiap titik trade.
 */
"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EquityCurvePoint } from "@/types";

/** Properti komponen `PerformanceAreaChart`. */
interface PerformanceAreaChartProps {
  /** Titik-titik data kronologis hasil penutupan trade dari `/api/trades/summary`. */
  points: EquityCurvePoint[];
  /** Tema warna aktif (`dark` atau `light`) untuk menyesuaikan grid dan label. */
  isDark?: boolean;
}

/** Bentuk payload tooltip Recharts yang aman dipakai TypeScript. */
interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: EquityCurvePoint & { label: string };
  }>;
}

/**
 * Memformat angka PnL ringkas untuk sumbu Y grafik (contoh: 300000 -> 300K).
 *
 * @param value Nilai numerik PnL.
 * @returns String label pendek agar sumbu Y tetap rapi.
 */
function formatAxisValue(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}K`;
  return String(value);
}

/**
 * Memformat nominal PnL lengkap dengan tanda `+` untuk nilai profit.
 */
function formatSignedPnl(value: number): string {
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(value)}`;
}

/**
 * Tooltip gelap melayang bergaya referensi untuk kurva ekuitas.
 */
function EquityTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="rounded-xl border border-white/15 bg-[#0e1a22]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur">
      <p className="font-mono text-[11px] text-slate-400">
        {item.symbol} · {item.closedAt.slice(0, 10)}
      </p>
      <p className="mt-1 font-mono text-sm font-bold text-white tabular-nums">
        Equity: {formatSignedPnl(item.cumulativePnl)}
      </p>
      <p
        className={`mt-0.5 font-mono text-[11px] font-medium tabular-nums ${
          item.pnlAmount >= 0 ? "text-emerald-400" : "text-rose-400"
        }`}
      >
        Trade: {formatSignedPnl(item.pnlAmount)}
      </p>
    </div>
  );
}

/**
 * Merender grafik kurva ekuitas interaktif menggunakan Recharts.
 *
 * @param props Berisi array `points` dan flag tema `isDark`.
 * @returns Komponen grafik responsif atau state kosong jika belum ada trade tertutup.
 */
export function PerformanceAreaChart({
  points,
  isDark = true,
}: PerformanceAreaChartProps) {
  if (points.length === 0) {
    return (
      <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-input)]/50 px-6 text-center">
        <p className="text-sm font-medium text-[var(--text-secondary)]">
          Belum ada posisi yang ditutup
        </p>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Catat hasil eksekusi (Profit / Minus) untuk melihat kurva ekuitas di sini.
        </p>
      </div>
    );
  }

  // Tambahkan titik awal 0 jika baru ada 1-2 trade agar kurva mudah dibaca.
  const chartRows =
    points.length === 1
      ? [
          {
            tradeId: 0,
            symbol: "Awal",
            closedAt: points[0].closedAt,
            pnlAmount: 0,
            cumulativePnl: 0,
            label: "Awal",
          },
          { ...points[0], label: points[0].symbol },
        ]
      : points.map((p, idx) => ({
          ...p,
          label: `${p.symbol} #${idx + 1}`,
        }));

  const gridStroke = isDark
    ? "rgba(255, 255, 255, 0.06)"
    : "rgba(15, 23, 42, 0.08)";
  const tickColor = isDark ? "#64748b" : "#64748b";

  return (
    <div className="h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={chartRows}
          margin={{ top: 16, right: 18, left: 0, bottom: 4 }}
        >
          <defs>
            <linearGradient id="obsidianEquityGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2dd4bf" stopOpacity={0.32} />
              <stop offset="65%" stopColor="#0ea5e9" stopOpacity={0.08} />
              <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0} />
            </linearGradient>
          </defs>

          <CartesianGrid
            stroke={gridStroke}
            strokeDasharray="4 4"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            interval={0}
            padding={{ left: 20, right: 20 }}
            tick={{ fill: tickColor, fontSize: 11 }}
            dy={8}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: tickColor, fontSize: 11 }}
            tickFormatter={formatAxisValue}
            width={56}
          />
          <ReferenceLine
            y={0}
            stroke={isDark ? "rgba(148,163,184,0.28)" : "rgba(100,116,139,0.35)"}
            strokeDasharray="3 3"
          />
          <Tooltip
            content={<EquityTooltip />}
            cursor={{
              stroke: isDark
                ? "rgba(255,255,255,0.22)"
                : "rgba(15,23,42,0.18)",
              strokeWidth: 1,
            }}
          />
          <Area
            type="monotone"
            dataKey="pnlAmount"
            stroke="#38bdf8"
            strokeOpacity={0.55}
            strokeWidth={1.5}
            fill="none"
            isAnimationActive={false}
            dot={false}
            activeDot={{ r: 4, fill: "#38bdf8", strokeWidth: 0 }}
          />
          <Area
            type="monotone"
            dataKey="cumulativePnl"
            stroke="#34d399"
            strokeWidth={2.5}
            fill="url(#obsidianEquityGrad)"
            isAnimationActive={false}
            dot={{
              r: 4,
              fill: "#34d399",
              stroke: isDark ? "#081016" : "#ffffff",
              strokeWidth: 2,
            }}
            activeDot={{
              r: 6,
              fill: "#2dd4bf",
              stroke: "#ffffff",
              strokeWidth: 2,
            }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
