/**
 * Unit test untuk modul kalkulasi trading (`src/lib/trade-math.ts`).
 * Menguji validasi urutan harga, rasio Risk:Reward (LONG & SHORT),
 * serta kalkulasi hasil Profit/Minus/BEP dan R-multiple.
 */
import { describe, expect, it } from "vitest";
import {
  calculateOutcomeAndPnl,
  calculateRiskReward,
  validateTradeLevels,
} from "@/lib/trade-math";

describe("Validasi Level & Risk:Reward", () => {
  it("menghitung rasio Risk:Reward dengan benar untuk posisi LONG", () => {
    expect(validateTradeLevels("long", 100, 95, 115)).toBeNull();
    expect(calculateRiskReward("long", 100, 95, 115)).toEqual({
      riskPerUnit: 5,
      rewardPerUnit: 15,
      riskRewardRatio: 3,
    });
  });

  it("menghitung rasio Risk:Reward dengan benar untuk posisi SHORT", () => {
    expect(validateTradeLevels("short", 100, 105, 90)).toBeNull();
    expect(calculateRiskReward("short", 100, 105, 90)).toEqual({
      riskPerUnit: 5,
      rewardPerUnit: 10,
      riskRewardRatio: 2,
    });
  });

  it("menolak urutan level yang terbalik untuk LONG (SL >= Entry atau TP <= Entry)", () => {
    expect(validateTradeLevels("long", 100, 102, 110)).toContain("lebih rendah");
    expect(validateTradeLevels("long", 100, 95, 98)).toContain("lebih tinggi");
    expect(calculateRiskReward("long", 100, 102, 110)).toBeNull();
  });

  it("menolak urutan level yang terbalik untuk SHORT (SL <= Entry atau TP >= Entry)", () => {
    expect(validateTradeLevels("short", 100, 98, 90)).toContain("lebih tinggi");
    expect(validateTradeLevels("short", 100, 105, 102)).toContain("lebih rendah");
    expect(calculateRiskReward("short", 100, 98, 90)).toBeNull();
  });
});

describe("Perhitungan Outcome & PnL", () => {
  it("menghitung Profit berbasis riskAmount (R-multiple) untuk LONG yang menyentuh TP", () => {
    const result = calculateOutcomeAndPnl({
      direction: "long",
      entryPrice: 100,
      stopLoss: 95,
      exitPrice: 115,
      riskAmount: 50000,
    });

    expect(result).toEqual({
      outcome: "win",
      pnlPercent: 15,
      pnlAmount: 150000, // 3R x 50.000
      rMultiple: 3,
    });
  });

  it("menghitung Minus berbasis positionSize untuk SHORT yang menyentuh SL", () => {
    const result = calculateOutcomeAndPnl({
      direction: "short",
      entryPrice: 200,
      stopLoss: 210,
      exitPrice: 210,
      positionSize: 5,
    });

    expect(result).toEqual({
      outcome: "loss",
      pnlPercent: -5,
      pnlAmount: -50,
      rMultiple: -1,
    });
  });

  it("menghormati override manual PnL bersih (misal setelah fee broker)", () => {
    const result = calculateOutcomeAndPnl({
      direction: "long",
      entryPrice: 100,
      stopLoss: 95,
      exitPrice: 101,
      manualPnlAmount: -5, // Harga naik sedikit tapi rugi karena fee
    });

    expect(result.outcome).toBe("loss");
    expect(result.pnlAmount).toBe(-5);
  });

  it("mengembalikan outcome breakeven ketika harga keluar sama dengan entry", () => {
    const result = calculateOutcomeAndPnl({
      direction: "long",
      entryPrice: 100,
      stopLoss: 95,
      exitPrice: 100,
    });

    expect(result).toEqual({
      outcome: "breakeven",
      pnlPercent: 0,
      pnlAmount: null,
      rMultiple: 0,
    });
  });
});
