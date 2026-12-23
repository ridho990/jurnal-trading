/**
 * Modul perhitungan matematika & validasi logika trading (`src/lib/trade-math.ts`).
 *
 * File ini sengaja dipisahkan sebagai *pure functions* (tanpa akses database)
 * supaya:
 * 1. Logika bisnis penting selalu dihitung di backend (tidak bergantung pada client).
 * 2. Sangat mudah dipakai ulang oleh frontend untuk live preview R:R & PnL.
 * 3. Sangat mudah diuji dengan unit test di Vitest.
 */
import type { TradeDirection, TradeOutcome } from "@/types";

/** Nilai toleransi kecil untuk menghindari bug presisi angka desimal floating-point. */
const FLOAT_EPSILON = 1e-9;

/** Hasil perhitungan rasio Risk:Reward sebuah rencana trading. */
export interface RiskRewardResult {
  /** Jarak risiko per 1 unit aset (selalu positif). */
  riskPerUnit: number;
  /** Jarak potensi profit per 1 unit aset (selalu positif). */
  rewardPerUnit: number;
  /** Rasio reward dibanding risiko (contoh: `2.5` artinya 1 : 2.5). */
  riskRewardRatio: number;
}

/** Hasil perhitungan Profit/Loss (PnL) saat posisi trading ditutup. */
export interface TradeOutcomeResult {
  /** Kategori hasil akhir: `win` (profit), `loss` (minus), atau `breakeven` (impas). */
  outcome: TradeOutcome;
  /** Persentase perubahan harga searah posisi (positif = profit, negatif = minus). */
  pnlPercent: number;
  /** Nominal PnL (null jika user tidak mengisi `positionSize`, `riskAmount`, maupun override manual). */
  pnlAmount: number | null;
  /** Kelipatan risiko yang terealisasi (misal: `+2R` berarti profit 2x risiko, `-1R` kena SL). */
  rMultiple: number | null;
}

/**
 * Membulatkan angka desimal ke jumlah digit tertentu (default 2 angka di belakang koma).
 *
 * @param value Angka yang akan dibulatkan.
 * @param decimals Jumlah angka desimal yang diinginkan.
 * @returns Angka hasil pembulatan.
 */
export function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Memvalidasi apakah urutan harga Entry, Stop Loss (SL), dan Take Profit (TP)
 * masuk akal sesuai arah posisi (`long` atau `short`).
 *
 * Aturan logika:
 * - `long`  (beli naik)  : Stop Loss < Entry < Take Profit
 * - `short` (jual turun) : Take Profit < Entry < Stop Loss
 *
 * @param direction Arah posisi (`long` atau `short`).
 * @param entryPrice Harga rencana masuk posisi.
 * @param stopLoss Batas rugi (SL).
 * @param takeProfit Target profit (TP).
 * @returns Pesan error bahasa Indonesia jika tidak logis, atau `null` jika valid.
 */
export function validateTradeLevels(
  direction: TradeDirection,
  entryPrice: number,
  stopLoss: number,
  takeProfit: number
): string | null {
  if (entryPrice <= 0 || stopLoss <= 0 || takeProfit <= 0) {
    return "Harga Entry, Stop Loss, dan Take Profit harus lebih besar dari 0.";
  }

  if (direction === "long") {
    if (stopLoss >= entryPrice) {
      return "Untuk posisi LONG, Stop Loss (SL) harus lebih rendah dari harga Entry.";
    }
    if (takeProfit <= entryPrice) {
      return "Untuk posisi LONG, Take Profit (TP) harus lebih tinggi dari harga Entry.";
    }
  } else {
    if (stopLoss <= entryPrice) {
      return "Untuk posisi SHORT, Stop Loss (SL) harus lebih tinggi dari harga Entry.";
    }
    if (takeProfit >= entryPrice) {
      return "Untuk posisi SHORT, Take Profit (TP) harus lebih rendah dari harga Entry.";
    }
  }

  return null;
}

/**
 * Menghitung jarak risiko, jarak reward, dan rasio Risk:Reward (R:R).
 *
 * Contoh (LONG): Entry = 100, SL = 95 (risiko 5), TP = 115 (reward 15) -> R:R = 3.0 (1:3).
 *
 * @param direction Arah posisi (`long` atau `short`).
 * @param entryPrice Harga entry.
 * @param stopLoss Harga stop loss.
 * @param takeProfit Harga take profit.
 * @returns Objek `RiskRewardResult`, atau `null` jika urutan level tidak valid.
 */
export function calculateRiskReward(
  direction: TradeDirection,
  entryPrice: number,
  stopLoss: number,
  takeProfit: number
): RiskRewardResult | null {
  const error = validateTradeLevels(direction, entryPrice, stopLoss, takeProfit);
  if (error) {
    return null;
  }

  const riskPerUnit =
    direction === "long" ? entryPrice - stopLoss : stopLoss - entryPrice;
  const rewardPerUnit =
    direction === "long" ? takeProfit - entryPrice : entryPrice - takeProfit;

  if (riskPerUnit <= 0 || rewardPerUnit <= 0) {
    return null;
  }

  return {
    riskPerUnit: roundTo(riskPerUnit, 6),
    rewardPerUnit: roundTo(rewardPerUnit, 6),
    riskRewardRatio: roundTo(rewardPerUnit / riskPerUnit, 2),
  };
}

/** Parameter masukan untuk menghitung hasil eksekusi & PnL sebuah trade. */
export interface CalculateOutcomeParams {
  direction: TradeDirection;
  entryPrice: number;
  stopLoss: number;
  exitPrice: number;
  /** Nominal risiko per trade (opsional), dipakai untuk menghitung PnL berbasis R-multiple. */
  riskAmount?: number | null;
  /** Jumlah unit/lot/qty posisi (opsional), dipakai jika ingin PnL = selisih harga * qty. */
  positionSize?: number | null;
  /** Override manual nominal PnL bersih (misal setelah dikurangi fee broker/slippage). */
  manualPnlAmount?: number | null;
}

/**
 * Menghitung hasil akhir (`win` / `loss` / `breakeven`), persentase PnL,
 * nominal PnL, dan R-multiple saat sebuah rencana trading ditutup (`closed`).
 *
 * Prioritas perhitungan `pnlAmount`:
 * 1. Jika `manualPnlAmount` diisi user -> pakai nilai manual tersebut.
 * 2. Else jika `positionSize` diisi -> `selisihHarga * positionSize`.
 * 3. Else jika `riskAmount` diisi -> `rMultiple * riskAmount`.
 * 4. Else -> `null` (tetap mencatat `outcome` dan `pnlPercent`!).
 *
 * @param params Data harga dan ukuran posisi trade.
 * @returns Objek `TradeOutcomeResult`.
 */
export function calculateOutcomeAndPnl(
  params: CalculateOutcomeParams
): TradeOutcomeResult {
  const {
    direction,
    entryPrice,
    stopLoss,
    exitPrice,
    riskAmount,
    positionSize,
    manualPnlAmount,
  } = params;

  // Selisih harga searah posisi: positif berarti profit, negatif berarti minus.
  const priceDiff =
    direction === "long" ? exitPrice - entryPrice : entryPrice - exitPrice;

  const pnlPercent = roundTo((priceDiff / entryPrice) * 100, 2);

  const riskPerUnit =
    direction === "long" ? entryPrice - stopLoss : stopLoss - entryPrice;
  const rMultiple =
    riskPerUnit > FLOAT_EPSILON ? roundTo(priceDiff / riskPerUnit, 2) : null;

  let pnlAmount: number | null = null;
  if (manualPnlAmount !== undefined && manualPnlAmount !== null) {
    pnlAmount = roundTo(manualPnlAmount, 2);
  } else if (positionSize !== undefined && positionSize !== null && positionSize > 0) {
    pnlAmount = roundTo(priceDiff * positionSize, 2);
  } else if (
    riskAmount !== undefined &&
    riskAmount !== null &&
    riskAmount > 0 &&
    riskPerUnit > FLOAT_EPSILON
  ) {
    pnlAmount = roundTo((priceDiff / riskPerUnit) * riskAmount, 2);
  }

  // Penentuan kategori hasil memakai nilai PnL nominal (jika ada) atau selisih harga.
  const referenceValue = pnlAmount !== null ? pnlAmount : priceDiff;
  let outcome: TradeOutcome = "breakeven";
  if (referenceValue > FLOAT_EPSILON) {
    outcome = "win";
  } else if (referenceValue < -FLOAT_EPSILON) {
    outcome = "loss";
  }

  return {
    outcome,
    pnlPercent,
    pnlAmount,
    rMultiple,
  };
}
