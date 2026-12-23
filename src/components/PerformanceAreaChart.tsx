/**
 * Komponen grafik kurva area modern (`PerformanceAreaChart`).
 *
 * Menampilkan perkembangan **PnL Kumulatif** (garis teal/emerald dengan gradasi lembut)
 * dan **PnL per Trade** (garis biru indigo tipis) menggunakan SVG murni tanpa
 * library chart berat — dilengkapi hover tooltip gelap bergaya modern.
 */
"use client";

import { useMemo, useState } from "react";
import type { EquityCurvePoint } from "@/types";

/** Properti komponen `PerformanceAreaChart`. */
interface PerformanceAreaChartProps {
  /** Titik-titik data kronologis hasil penutupan trade dari `/api/trades/summary`. */
  points: EquityCurvePoint[];
}

/**
 * Mengubah kumpulan koordinat `(x, y)` menjadi path kurva halus cubic Bezier SVG.
 *
 * @param coords Daftar koordinat titik data di dalam viewBox SVG.
 * @returns String atribut `d` untuk elemen SVG `<path>`.
 */
function buildSmoothPath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) {
    return `M ${coords[0].x} ${coords[0].y}`;
  }

  let path = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const midX = (p0.x + p1.x) / 2;
    path += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return path;
}

/**
 * Memformat angka PnL dengan tanda `+` untuk profit.
 */
function formatPnlLabel(value: number): string {
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(value)}`;
}

/**
 * Komponen SVG grafik analitik performa trading.
 *
 * @param props Berisi array `points` dari kurva ekuitas.
 * @returns Grafik garis halus dengan tooltip interaktif saat hover.
 */
export function PerformanceAreaChart({ points }: PerformanceAreaChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const width = 640;
  const height = 220;
  const padX = 36;
  const padTop = 26;
  const padBottom = 34;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const chartData = useMemo(() => {
    if (points.length === 0) return null;

    const allValues = points.flatMap((p) => [p.cumulativePnl, p.pnlAmount, 0]);
    const minVal = Math.min(...allValues);
    const maxVal = Math.max(...allValues);
    const range = maxVal - minVal || 1;

    const mapX = (idx: number) =>
      points.length === 1 ? width / 2 : padX + (idx / (points.length - 1)) * plotW;
    const mapY = (val: number) =>
      padTop + ((maxVal - val) / range) * plotH;

    const cumCoords = points.map((p, idx) => ({
      x: mapX(idx),
      y: mapY(p.cumulativePnl),
    }));
    const singleCoords = points.map((p, idx) => ({
      x: mapX(idx),
      y: mapY(p.pnlAmount),
    }));

    const cumLine = buildSmoothPath(cumCoords);
    const singleLine = buildSmoothPath(singleCoords);
    const zeroY = mapY(0);
    const areaPath =
      cumCoords.length > 1
        ? `${cumLine} L ${cumCoords[cumCoords.length - 1].x} ${height - padBottom} L ${cumCoords[0].x} ${height - padBottom} Z`
        : "";

    return { cumCoords, singleCoords, cumLine, singleLine, areaPath, zeroY };
  }, [plotH, plotW, points]);

  if (!chartData || points.length === 0) {
    return (
      <div className="flex h-56 flex-col items-center justify-center rounded-xl bg-slate-50/70 px-6 text-center">
        <p className="text-sm font-medium text-slate-600">
          Belum ada trade yang ditutup
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Catat hasil eksekusi (Profit / Minus) untuk melihat kurva analitik di sini.
        </p>
      </div>
    );
  }

  const activeIndex =
    hoveredIndex !== null ? hoveredIndex : chartData.cumCoords.length - 1;
  const activePoint = points[activeIndex];
  const activeCoord = chartData.cumCoords[activeIndex];

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-56 w-full overflow-visible"
        role="img"
        aria-label="Grafik performa PnL kumulatif dan per trade"
      >
        <defs>
          <linearGradient id="equityAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0d9488" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#0d9488" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Garis referensi nol */}
        <line
          x1={padX}
          y1={chartData.zeroY}
          x2={width - padX}
          y2={chartData.zeroY}
          stroke="#e2e8f0"
          strokeDasharray="4 4"
          strokeWidth="1"
        />

        {/* Area gradasi di bawah kurva PnL kumulatif */}
        {chartData.areaPath ? (
          <path d={chartData.areaPath} fill="url(#equityAreaGrad)" />
        ) : null}

        {/* Kurva PnL per trade (biru indigo tipis) */}
        <path
          d={chartData.singleLine}
          fill="none"
          stroke="#3b5ccc"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Kurva PnL kumulatif (teal/emerald utama) */}
        <path
          d={chartData.cumLine}
          fill="none"
          stroke="#0d9488"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Titik interaktif & label simbol pada sumbu X */}
        {chartData.cumCoords.map((coord, idx) => {
          const isActive = idx === activeIndex;
          const pt = points[idx];
          return (
            <g
              key={pt.tradeId}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIndex(idx)}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              {/* Hit area transparan yang lebih lebar agar mudah di-hover */}
              <rect
                x={coord.x - 24}
                y={0}
                width={48}
                height={height}
                fill="transparent"
              />
              {isActive ? (
                <>
                  <circle cx={coord.x} cy={coord.y} r="7" fill="#0d9488" opacity="0.2" />
                  <circle
                    cx={coord.x}
                    cy={coord.y}
                    r="4.5"
                    fill="#0d9488"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                </>
              ) : null}
              <text
                x={coord.x}
                y={height - 10}
                textAnchor="middle"
                className={`text-[11px] font-mono ${
                  isActive ? "fill-slate-900 font-semibold" : "fill-slate-400"
                }`}
              >
                {pt.symbol}
              </text>
            </g>
          );
        })}

        {/* Tooltip gelap melayang seperti pada referensi UI */}
        <g
          transform={`translate(${Math.min(
            Math.max(activeCoord.x - 62, 8),
            width - 134
          )}, ${Math.max(activeCoord.y - 54, 4)})`}
        >
          <rect
            width="124"
            height="42"
            rx="10"
            fill="#1f2937"
            className="drop-shadow-md"
          />
          <text
            x="12"
            y="18"
            className="fill-white text-[12px] font-semibold font-mono"
          >
            {formatPnlLabel(activePoint.cumulativePnl)}
          </text>
          <text x="12" y="33" className="fill-slate-300 text-[10px]">
            {activePoint.symbol} ({formatPnlLabel(activePoint.pnlAmount)})
          </text>
        </g>
      </svg>
    </div>
  );
}
