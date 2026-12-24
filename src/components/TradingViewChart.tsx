/**
 * Komponen widget chart harga saham real-time GRATIS menggunakan TradingView
 * Advanced Chart Embed (`embed-widget-advanced-chart.js`).
 *
 * Keunggulan integrasi ini:
 * - 100% gratis tanpa API key backend
 * - Mendukung saham Indonesia (`IDX:BBCA`, `IDX:BBRI`, dll.) dan saham US (`NASDAQ:NVDA`, `NASDAQ:AAPL`)
 * - Otomatis mengikuti tema **Dark Mode / Light Mode** aplikasi
 */
"use client";

import { useEffect, useRef } from "react";

/** Properti komponen `TradingViewChart`. */
interface TradingViewChartProps {
  /** Simbol saham dalam format TradingView, contoh: `IDX:BBCA` atau `NASDAQ:AAPL`. */
  tradingViewSymbol: string;
  /** Tema warna widget agar selaras dengan toggle Dark/Light aplikasi. */
  theme?: "dark" | "light";
  /** Kelas tinggi responsif Tailwind. */
  heightClassName?: string;
}

/**
 * Merender chart candlestick interaktif TradingView secara dinamis setiap kali
 * `tradingViewSymbol` atau `theme` berubah.
 *
 * @param props Konfigurasi simbol, tema warna, dan tinggi container.
 * @returns Elemen wrapper widget TradingView.
 */
export function TradingViewChart({
  tradingViewSymbol,
  theme = "dark",
  heightClassName = "h-[420px] sm:h-[500px] lg:h-[580px]",
}: TradingViewChartProps) {
  const containerRef = useEffectContainer(tradingViewSymbol, theme);

  return (
    <div
      className={`tradingview-widget-container obsidian-card w-full overflow-hidden rounded-2xl ${heightClassName}`}
      ref={containerRef}
    />
  );
}

/**
 * Hook internal untuk menyuntikkan ulang script resmi TradingView setiap kali
 * simbol saham atau tema warna berubah.
 *
 * @param tradingViewSymbol Simbol TradingView aktif.
 * @param theme Tema aktif (`dark` atau `light`).
 * @returns Ref elemen DOM container widget.
 */
function useEffectContainer(
  tradingViewSymbol: string,
  theme: "dark" | "light"
) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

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

    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: tradingViewSymbol,
      interval: "D",
      timezone: "Asia/Jakarta",
      theme,
      backgroundColor: theme === "dark" ? "#081016" : "#ffffff",
      gridColor:
        theme === "dark" ? "rgba(255, 255, 255, 0.05)" : "rgba(15, 23, 42, 0.06)",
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
  }, [tradingViewSymbol, theme]);

  return containerRef;
}
