/**
 * Komponen widget chart harga saham real-time GRATIS menggunakan TradingView
 * Advanced Chart Embed (`embed-widget-advanced-chart.js`).
 *
 * Keunggulan integrasi ini:
 * - 100% gratis tanpa API key backend
 * - Mendukung saham Indonesia (`IDX:BBCA`, `IDX:BBRI`, dll.) dan saham US (`NASDAQ:NVDA`, `NASDAQ:AAPL`)
 * - Dilengkapi candlestick, indikator teknikal, dan drawing tools untuk garis Support/Resistance
 */
"use client";

import { useEffect, useRef } from "react";

/** Properti komponen `TradingViewChart`. */
interface TradingViewChartProps {
  /** Simbol saham dalam format TradingView, contoh: `IDX:BBCA` atau `NASDAQ:AAPL`. */
  tradingViewSymbol: string;
  /** Kelas tinggi responsif Tailwind (default: mobile `h-[400px]`, tablet `sm:h-[480px]`, desktop `lg:h-[560px]`). */
  heightClassName?: string;
}

/**
 * Merender chart candlestick interaktif TradingView secara dinamis setiap kali
 * `tradingViewSymbol` berubah.
 *
 * @param props Berisi `tradingViewSymbol` dan opsional `heightClassName`.
 * @returns Elemen wrapper widget TradingView.
 */
export function TradingViewChart({
  tradingViewSymbol,
  heightClassName = "h-[400px] sm:h-[480px] lg:h-[560px]",
}: TradingViewChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Bersihkan widget lama sebelum merender simbol baru.
    container.innerHTML = "";

    const widgetTarget = document.createElement("div");
    widgetTarget.className = "tradingview-widget-container__widget";
    widgetTarget.style.height = "100%";
    widgetTarget.style.width = "100%";
    container.appendChild(widgetTarget);

    const script = document.createElement("script");
    script.src =
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.type = "text/javascript";
    script.async = true;

    // Konfigurasi resmi widget TradingView dalam bentuk JSON string.
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: tradingViewSymbol,
      interval: "D",
      timezone: "Asia/Jakarta",
      theme: "light",
      style: "1", // 1 = Candlestick
      locale: "id",
      allow_symbol_change: true,
      hide_side_toolbar: false,
      calendar: false,
      support_host: "https://www.tradingview.com",
    });

    container.appendChild(script);

    return () => {
      container.innerHTML = "";
    };
  }, [tradingViewSymbol]);

  return (
    <div
      className={`tradingview-widget-container w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white ${heightClassName}`}
      ref={containerRef}
    />
  );
}
