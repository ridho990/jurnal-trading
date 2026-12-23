/**
 * Unit test untuk helper pemetaan ticker saham TradingView (`src/lib/symbol-mapper.ts`).
 */
import { describe, expect, it } from "vitest";
import { toTradingViewSymbol } from "@/lib/symbol-mapper";

describe("Helper toTradingViewSymbol (Saham)", () => {
  it("memetakan saham Indonesia ke prefix IDX secara default", () => {
    expect(toTradingViewSymbol("bbca", "idx")).toBe("IDX:BBCA");
  });

  it("memetakan saham Amerika ke prefix NASDAQ secara default", () => {
    expect(toTradingViewSymbol("aapl", "us")).toBe("NASDAQ:AAPL");
  });

  it("mempertahankan exchange jika user sudah menuliskannya manual", () => {
    expect(toTradingViewSymbol("NYSE:JPM", "us")).toBe("NYSE:JPM");
  });

  it("mengembalikan IDX:BBCA jika input simbol kosong", () => {
    expect(toTradingViewSymbol("   ", "idx")).toBe("IDX:BBCA");
  });
});
