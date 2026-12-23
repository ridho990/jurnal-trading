/**
 * Fungsi pemetaan (mapper) untuk mengubah format baris database SQLite
 * (snake_case) menjadi format JSON frontend (camelCase).
 */
import type { DbTrade, TradeItem } from "@/types";

/**
 * Mengonversi satu baris `DbTrade` dari tabel `trades` menjadi objek `TradeItem`.
 *
 * @param row Baris mentah hasil query SQLite.
 * @returns Objek trade yang siap dikirim dalam response JSON.
 */
export function mapTradeRow(row: DbTrade): TradeItem {
  return {
    id: row.id,
    userId: row.user_id,
    symbol: row.symbol,
    market: row.market,
    direction: row.direction,
    status: row.status,
    supportLevel: row.support_level,
    resistanceLevel: row.resistance_level,
    entryPrice: row.entry_price,
    stopLoss: row.stop_loss,
    takeProfit: row.take_profit,
    riskAmount: row.risk_amount,
    positionSize: row.position_size,
    riskRewardRatio: row.risk_reward_ratio,
    setupNotes: row.setup_notes,
    outcome: row.outcome,
    exitPrice: row.exit_price,
    pnlAmount: row.pnl_amount,
    pnlPercent: row.pnl_percent,
    reviewNotes: row.review_notes,
    plannedAt: row.planned_at,
    executedAt: row.executed_at,
    closedAt: row.closed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
