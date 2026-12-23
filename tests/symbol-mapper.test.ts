/**
 * Unit test untuk helper pemetaan ticker TradingView (`src/lib/symbol-mapper.ts`).
 */
import { describe, expect, it } from "vitest";
import { toTradingViewSymbol } from "@/lib/symbol-mapper";

describe("Helper toTradingViewSymbol", () => {
  it("memetakan saham Indonesia ke prefix IDX secara default", () => {
    expect(toTradingViewSymbol("bbca", "stock")).toBe("IDX:BBCA");
  });

  it("memetakan crypto ke BINANCE dan menghapus tanda slash", () => {
    expect(toTradingViewSymbol("btc/usdt", "crypto")).toBe("BINANCE:BTCUSDT");
  });

  it("memetakan forex ke FX dan komoditas ke OANDA", () => {
    expect(toTradingViewSymbol("eurusd", "forex")).toBe("FX:EURUSD");
    expect(toTradingViewSymbol("xauusd", "commodity")).toBe("OANDA:XAUUSD");
  });

  it("mempertahankan exchange jika user sudah menuliskannya manual", () => {
    expect(toTradingViewSymbol("NASDAQ:AAPL", "stock")).toBe("NASDAQ:AAPL");
  });

  it("mengembalikan IDX:BBCA jika input simbol kosong", () => {
    expect(toTradingViewSymbol("   ", "stock")).toBe("IDX:BBCA");
  });
});
