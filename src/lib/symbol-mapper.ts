/**
 * Helper pemetaan simbol trading ke format ticker TradingView.
 *
 * Contoh hasil konversi:
 * - ("BBCA", "stock")     -> "IDX:BBCA"       (saham Bursa Efek Indonesia)
 * - ("BTCUSDT", "crypto") -> "BINANCE:BTCUSDT"
 * - ("EURUSD", "forex")   -> "FX:EURUSD"
 * - ("XAUUSD", "commodity") -> "OANDA:XAUUSD"
 * - ("NASDAQ:AAPL", ...)  -> "NASDAQ:AAPL"    (jika user sudah menulis exchange)
 */
import type { TradeMarket } from "@/types";

/** Daftar prefix exchange default berdasarkan jenis pasar. */
const DEFAULT_EXCHANGE_BY_MARKET: Record<TradeMarket, string> = {
  stock: "IDX",
  crypto: "BINANCE",
  forex: "FX",
  commodity: "OANDA",
};

/** Preset instrumen populer untuk tombol cepat di halaman Chart Harga. */
export interface ChartPreset {
  label: string;
  symbol: string;
  market: TradeMarket;
  tradingViewSymbol: string;
}

/** Kumpulan preset instrumen yang umum dipantau trader Indonesia. */
export const POPULAR_CHART_PRESETS: ChartPreset[] = [
  { label: "BBCA", symbol: "BBCA", market: "stock", tradingViewSymbol: "IDX:BBCA" },
  { label: "BBRI", symbol: "BBRI", market: "stock", tradingViewSymbol: "IDX:BBRI" },
  { label: "BMRI", symbol: "BMRI", market: "stock", tradingViewSymbol: "IDX:BMRI" },
  { label: "TLKM", symbol: "TLKM", market: "stock", tradingViewSymbol: "IDX:TLKM" },
  { label: "NVDA", symbol: "NVDA", market: "stock", tradingViewSymbol: "NASDAQ:NVDA" },
  { label: "BTC/USDT", symbol: "BTCUSDT", market: "crypto", tradingViewSymbol: "BINANCE:BTCUSDT" },
  { label: "ETH/USDT", symbol: "ETHUSDT", market: "crypto", tradingViewSymbol: "BINANCE:ETHUSDT" },
  { label: "XAU/USD", symbol: "XAUUSD", market: "commodity", tradingViewSymbol: "OANDA:XAUUSD" },
  { label: "EUR/USD", symbol: "EURUSD", market: "forex", tradingViewSymbol: "FX:EURUSD" },
];

/**
 * Mengubah simbol & jenis pasar dari database menjadi format ticker TradingView.
 *
 * @param rawSymbol Simbol yang diketik user (misalnya `bbca`, `BTCUSDT`, atau `NASDAQ:AAPL`).
 * @param market Jenis pasar (`stock`, `crypto`, `forex`, `commodity`).
 * @returns Ticker TradingView valid dalam huruf besar (misalnya `IDX:BBCA`).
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
