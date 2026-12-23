/**
 * Helper pemetaan kode saham ke format ticker TradingView.
 *
 * Contoh hasil konversi:
 * - ("BBCA", "idx")        -> "IDX:BBCA"      (saham Bursa Efek Indonesia)
 * - ("AAPL", "us")         -> "NASDAQ:AAPL"   (saham Amerika Serikat)
 * - ("NYSE:JPM", "us")     -> "NYSE:JPM"      (jika user sudah menulis exchange)
 */
import type { TradeMarket } from "@/types";

/** Daftar prefix exchange default berdasarkan bursa saham. */
const DEFAULT_EXCHANGE_BY_MARKET: Record<TradeMarket, string> = {
  idx: "IDX",
  us: "NASDAQ",
};

/** Preset saham populer untuk tombol cepat di halaman Chart Harga. */
export interface ChartPreset {
  label: string;
  symbol: string;
  market: TradeMarket;
  tradingViewSymbol: string;
}

/** Kumpulan preset saham populer (BEI / IDX dan US). */
export const POPULAR_CHART_PRESETS: ChartPreset[] = [
  { label: "BBCA", symbol: "BBCA", market: "idx", tradingViewSymbol: "IDX:BBCA" },
  { label: "BBRI", symbol: "BBRI", market: "idx", tradingViewSymbol: "IDX:BBRI" },
  { label: "BMRI", symbol: "BMRI", market: "idx", tradingViewSymbol: "IDX:BMRI" },
  { label: "TLKM", symbol: "TLKM", market: "idx", tradingViewSymbol: "IDX:TLKM" },
  { label: "ASII", symbol: "ASII", market: "idx", tradingViewSymbol: "IDX:ASII" },
  { label: "BRIS", symbol: "BRIS", market: "idx", tradingViewSymbol: "IDX:BRIS" },
  { label: "NVDA", symbol: "NVDA", market: "us", tradingViewSymbol: "NASDAQ:NVDA" },
  { label: "AAPL", symbol: "AAPL", market: "us", tradingViewSymbol: "NASDAQ:AAPL" },
  { label: "MSFT", symbol: "MSFT", market: "us", tradingViewSymbol: "NASDAQ:MSFT" },
];

/**
 * Mengubah kode saham & jenis bursa menjadi format ticker TradingView.
 *
 * @param rawSymbol Kode saham yang diketik user (contoh: `bbca`, `AAPL`, atau `NYSE:JPM`).
 * @param market Bursa saham (`idx` atau `us`).
 * @returns Ticker TradingView valid dalam huruf besar (contoh: `IDX:BBCA`).
 */
export function toTradingViewSymbol(
  rawSymbol: string,
  market: TradeMarket
): string {
  const cleaned = rawSymbol.trim().toUpperCase().replaceAll("/", "");
  if (!cleaned) {
    return "IDX:BBCA";
  }

  // Jika user sudah menyertakan nama exchange (mengandung ':'), pakai langsung.
  if (cleaned.includes(":")) {
    return cleaned;
  }

  const exchange = DEFAULT_EXCHANGE_BY_MARKET[market];
  return `${exchange}:${cleaned}`;
}
