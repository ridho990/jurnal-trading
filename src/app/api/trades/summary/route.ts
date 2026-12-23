/**
 * API Route: GET /api/trades/summary
 *
 * Menghitung rekapan performa trading milik user yang sedang login
 * menggunakan query agregasi SQL mentah (`COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `GROUP BY`).
 *
 * Data yang dikembalikan:
 * - Jumlah rencana per status (`planned`, `executed`, `closed`, `cancelled`)
 * - Jumlah hasil (`win`, `loss`, `breakeven`) & Win Rate (%)
 * - Total PnL, rata-rata profit, rata-rata loss, trade terbaik/terburuk, Profit Factor
 * - Rata-rata rasio Risk:Reward yang direncanakan
 * - Breakdown performa per pasar (`marketBreakdown`)
 * - Data kurva ekuitas kumulatif (`equityCurve`)
 */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { roundTo } from "@/lib/trade-math";
import type {
  EquityCurvePoint,
  MarketBreakdownItem,
  TradeMarket,
  TradeSummary,
} from "@/types";

/** Bentuk baris hasil query agregasi utama SQLite. */
interface AggregateRow {
  totalPlans: number;
  plannedCount: number;
  executedCount: number;
  closedCount: number;
  cancelledCount: number;
  winCount: number;
  lossCount: number;
  breakevenCount: number;
  totalPnl: number;
  grossProfit: number;
  grossLoss: number;
  avgProfit: number | null;
  avgLoss: number | null;
  bestTrade: number | null;
  worstTrade: number | null;
  avgPlannedRR: number | null;
}

/** Bentuk baris hasil query breakdown per jenis pasar (`GROUP BY market`). */
interface MarketAggregateRow {
  market: TradeMarket;
  totalClosed: number;
  winCount: number;
  lossCount: number;
  totalPnl: number;
}

/** Bentuk baris hasil query daftar trade tertutup untuk kurva ekuitas. */
interface ClosedEquityRow {
  id: number;
  symbol: string;
  closed_at: string;
  pnl_amount: number | null;
}

/**
 * Handler HTTP GET untuk mengambil rekapan performa trading user.
 *
 * @returns JSON berisi objek `summary` (`TradeSummary`).
 */
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Belum login. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    const db = getDb();

    // Query 1: Agregasi keseluruhan performa user menggunakan SQL mentah.
    const agg = db
      .prepare(
        `SELECT
           COUNT(*) AS totalPlans,
           COALESCE(SUM(CASE WHEN status = 'planned' THEN 1 ELSE 0 END), 0) AS plannedCount,
           COALESCE(SUM(CASE WHEN status = 'executed' THEN 1 ELSE 0 END), 0) AS executedCount,
           COALESCE(SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END), 0) AS closedCount,
           COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelledCount,
           COALESCE(SUM(CASE WHEN status = 'closed' AND outcome = 'win' THEN 1 ELSE 0 END), 0) AS winCount,
           COALESCE(SUM(CASE WHEN status = 'closed' AND outcome = 'loss' THEN 1 ELSE 0 END), 0) AS lossCount,
           COALESCE(SUM(CASE WHEN status = 'closed' AND outcome = 'breakeven' THEN 1 ELSE 0 END), 0) AS breakevenCount,
           COALESCE(SUM(CASE WHEN status = 'closed' THEN COALESCE(pnl_amount, 0) ELSE 0 END), 0) AS totalPnl,
           COALESCE(SUM(CASE WHEN status = 'closed' AND pnl_amount > 0 THEN pnl_amount ELSE 0 END), 0) AS grossProfit,
           COALESCE(SUM(CASE WHEN status = 'closed' AND pnl_amount < 0 THEN ABS(pnl_amount) ELSE 0 END), 0) AS grossLoss,
           AVG(CASE WHEN status = 'closed' AND outcome = 'win' AND pnl_amount IS NOT NULL THEN pnl_amount END) AS avgProfit,
           AVG(CASE WHEN status = 'closed' AND outcome = 'loss' AND pnl_amount IS NOT NULL THEN pnl_amount END) AS avgLoss,
           MAX(CASE WHEN status = 'closed' AND pnl_amount IS NOT NULL THEN pnl_amount END) AS bestTrade,
           MIN(CASE WHEN status = 'closed' AND pnl_amount IS NOT NULL THEN pnl_amount END) AS worstTrade,
           AVG(risk_reward_ratio) AS avgPlannedRR
         FROM trades
         WHERE user_id = ?`
      )
      .get(user.id) as AggregateRow;

    // Query 2: Breakdown performa berdasarkan jenis pasar (`GROUP BY market`).
    const marketRows = db
      .prepare(
        `SELECT
           market,
           COUNT(*) AS totalClosed,
           COALESCE(SUM(CASE WHEN outcome = 'win' THEN 1 ELSE 0 END), 0) AS winCount,
           COALESCE(SUM(CASE WHEN outcome = 'loss' THEN 1 ELSE 0 END), 0) AS lossCount,
           COALESCE(SUM(COALESCE(pnl_amount, 0)), 0) AS totalPnl
         FROM trades
         WHERE user_id = ? AND status = 'closed'
         GROUP BY market
         ORDER BY totalPnl DESC`
      )
      .all(user.id) as MarketAggregateRow[];

    const marketBreakdown: MarketBreakdownItem[] = marketRows.map((row) => ({
      market: row.market,
      totalClosed: row.totalClosed,
      winCount: row.winCount,
      lossCount: row.lossCount,
      totalPnl: roundTo(row.totalPnl, 2),
    }));

    // Query 3: Urutan kronologis trade yang sudah ditutup untuk membentuk kurva ekuitas.
    const equityRows = db
      .prepare(
        `SELECT id, symbol, COALESCE(closed_at, updated_at) AS closed_at, pnl_amount
         FROM trades
         WHERE user_id = ? AND status = 'closed'
         ORDER BY COALESCE(closed_at, updated_at) ASC, id ASC`
      )
      .all(user.id) as ClosedEquityRow[];

    let runningTotal = 0;
    const equityCurve: EquityCurvePoint[] = equityRows.map((row) => {
      const tradePnl = row.pnl_amount ?? 0;
      runningTotal = roundTo(runningTotal + tradePnl, 2);
      return {
        tradeId: row.id,
        symbol: row.symbol,
        closedAt: row.closed_at,
        pnlAmount: roundTo(tradePnl, 2),
        cumulativePnl: runningTotal,
      };
    });

    const totalDecided = agg.winCount + agg.lossCount + agg.breakevenCount;
    const winRate =
      totalDecided > 0 ? roundTo((agg.winCount / totalDecided) * 100, 1) : 0;

    // Profit factor: total profit dibagi total loss absolut (null jika belum pernah loss).
    const profitFactor =
      agg.grossLoss > 0 ? roundTo(agg.grossProfit / agg.grossLoss, 2) : null;

    const summary: TradeSummary = {
      totalPlans: agg.totalPlans,
      plannedCount: agg.plannedCount,
      executedCount: agg.executedCount,
      closedCount: agg.closedCount,
      cancelledCount: agg.cancelledCount,
      winCount: agg.winCount,
      lossCount: agg.lossCount,
      breakevenCount: agg.breakevenCount,
      winRate,
      totalPnl: roundTo(agg.totalPnl, 2),
      avgProfit: agg.avgProfit !== null ? roundTo(agg.avgProfit, 2) : null,
      avgLoss: agg.avgLoss !== null ? roundTo(agg.avgLoss, 2) : null,
      bestTrade: agg.bestTrade !== null ? roundTo(agg.bestTrade, 2) : null,
      worstTrade: agg.worstTrade !== null ? roundTo(agg.worstTrade, 2) : null,
      avgPlannedRR:
        agg.avgPlannedRR !== null ? roundTo(agg.avgPlannedRR, 2) : 0,
      profitFactor,
      marketBreakdown,
      equityCurve,
    };

    return NextResponse.json({ summary }, { status: 200 });
  } catch (error) {
    console.error("[GET /api/trades/summary] Error:", error);
    return NextResponse.json(
      { error: "Gagal menghitung rekapan performa trading." },
      { status: 500 }
    );
  }
}
