/**
 * API Route: GET, PATCH, DELETE /api/trades/[id]
 *
 * File ini menangani operasi pada SATU rencana/jurnal trading berdasarkan ID:
 * - GET    : Mengambil detail satu trade milik user yang login
 * - PATCH  : Mengedit rencana, menandai status `executed`, menutup posisi (`closed`)
 *            dengan kalkulasi otomatis Profit/Minus (`outcome`, `pnl_amount`, `pnl_percent`),
 *            atau membatalkan rencana (`cancelled`)
 * - DELETE : Menghapus rencana/jurnal trading milik user yang login
 *
 * Keamanan:
 * Semua query SQL menyertakan `AND user_id = ?` untuk mencegah IDOR (akses silang antar user).
 */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { mapTradeRow } from "@/lib/mappers";
import {
  calculateOutcomeAndPnl,
  calculateRiskReward,
  validateTradeLevels,
} from "@/lib/trade-math";
import { getFirstZodErrorMessage, updateTradeSchema } from "@/lib/validation";
import type { DbTrade } from "@/types";

/** Konteks parameter dinamis dari Next.js App Router (`/api/trades/[id]`). */
interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * Mengubah parameter URL `id` menjadi angka bulat positif yang valid.
 *
 * @param rawId Nilai string `id` dari URL.
 * @returns Angka ID jika valid, atau `null` jika bukan integer positif.
 */
function parseTradeId(rawId: string): number | null {
  const numericId = Number(rawId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return null;
  }
  return numericId;
}

/**
 * Handler HTTP GET untuk mengambil detail satu trade milik user yang sedang login.
 */
export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Belum login. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const tradeId = parseTradeId(id);
    if (!tradeId) {
      return NextResponse.json({ error: "ID trade tidak valid." }, { status: 400 });
    }

    const db = getDb();
    const row = db
      .prepare("SELECT * FROM trades WHERE id = ? AND user_id = ?")
      .get(tradeId, user.id) as DbTrade | undefined;

    if (!row) {
      return NextResponse.json(
        { error: "Data trading tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({ trade: mapTradeRow(row) }, { status: 200 });
  } catch (error) {
    console.error("[GET /api/trades/[id]] Error:", error);
    return NextResponse.json(
      { error: "Gagal mengambil detail data trading." },
      { status: 500 }
    );
  }
}

/**
 * Handler HTTP PATCH untuk memperbarui rencana, mengeksekusi posisi,
 * atau mencatat hasil akhir (profit / minus / breakeven).
 */
export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Belum login. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    if (!user.emailVerified) {
      return NextResponse.json(
        { error: "Verifikasi email kamu terlebih dahulu sebelum mengubah jurnal trading." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const tradeId = parseTradeId(id);
    if (!tradeId) {
      return NextResponse.json({ error: "ID trade tidak valid." }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = updateTradeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: getFirstZodErrorMessage(parsed.error) },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare("SELECT * FROM trades WHERE id = ? AND user_id = ?")
      .get(tradeId, user.id) as DbTrade | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: "Data trading tidak ditemukan." },
        { status: 404 }
      );
    }

    const data = parsed.data;

    // Gabungkan nilai baru dengan nilai lama untuk validasi konsistensi & hitung ulang R:R.
    const nextDirection = data.direction ?? existing.direction;
    const nextEntry = data.entryPrice ?? existing.entry_price;
    const nextStopLoss = data.stopLoss ?? existing.stop_loss;
    const nextTakeProfit = data.takeProfit ?? existing.take_profit;
    const nextRiskAmount =
      data.riskAmount !== undefined ? data.riskAmount : existing.risk_amount;
    const nextPositionSize =
      data.positionSize !== undefined ? data.positionSize : existing.position_size;
    const nextStatus = data.status ?? existing.status;

    const levelError = validateTradeLevels(
      nextDirection,
      nextEntry,
      nextStopLoss,
      nextTakeProfit
    );
    if (levelError) {
      return NextResponse.json({ error: levelError }, { status: 400 });
    }

    const rrResult = calculateRiskReward(
      nextDirection,
      nextEntry,
      nextStopLoss,
      nextTakeProfit
    );
    if (!rrResult) {
      return NextResponse.json(
        { error: "Rasio Risk:Reward tidak valid." },
        { status: 400 }
      );
    }

    // Jika status menjadi 'closed' (atau sudah closed dan exitPrice diperbarui),
    // hitung otomatis hasil profit/minus dan persentase PnL di backend.
    const nextExitPrice =
      data.exitPrice !== undefined ? data.exitPrice : existing.exit_price;
    let nextOutcome = existing.outcome;
    let nextPnlAmount =
      data.pnlAmount !== undefined ? data.pnlAmount : existing.pnl_amount;
    let nextPnlPercent = existing.pnl_percent;
    let nextExecutedAt = existing.executed_at;
    let nextClosedAt = existing.closed_at;

    const nowSql = new Date().toISOString().replace("T", " ").slice(0, 19);

    if (nextStatus === "executed" && !nextExecutedAt) {
      nextExecutedAt = nowSql;
    }

    if (nextStatus === "closed") {
      if (nextExitPrice === null) {
        return NextResponse.json(
          { error: "Harga keluar (exitPrice) wajib diisi saat menutup posisi." },
          { status: 400 }
        );
      }

      const calc = calculateOutcomeAndPnl({
        direction: nextDirection,
        entryPrice: nextEntry,
        stopLoss: nextStopLoss,
        exitPrice: nextExitPrice,
        riskAmount: nextRiskAmount,
        positionSize: nextPositionSize,
        manualPnlAmount: data.pnlAmount,
      });

      nextOutcome = calc.outcome;
      nextPnlAmount = calc.pnlAmount;
      nextPnlPercent = calc.pnlPercent;

      if (!nextExecutedAt) nextExecutedAt = nowSql;
      if (!nextClosedAt) nextClosedAt = nowSql;
    } else if (nextStatus === "planned" || nextStatus === "cancelled") {
      // Jika dikembalikan ke rencana / dibatalkan, bersihkan hasil penutupan.
      nextOutcome = null;
      nextPnlAmount = null;
      nextPnlPercent = null;
      nextClosedAt = null;
    }

    db.prepare(
      `UPDATE trades
       SET symbol = ?,
           market = ?,
           direction = ?,
           status = ?,
           support_level = ?,
           resistance_level = ?,
           entry_price = ?,
           stop_loss = ?,
           take_profit = ?,
           risk_amount = ?,
           position_size = ?,
           risk_reward_ratio = ?,
           setup_notes = ?,
           outcome = ?,
           exit_price = ?,
           pnl_amount = ?,
           pnl_percent = ?,
           review_notes = ?,
           executed_at = ?,
           closed_at = ?,
           updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    ).run(
      data.symbol ?? existing.symbol,
      data.market ?? existing.market,
      nextDirection,
      nextStatus,
      data.supportLevel !== undefined ? data.supportLevel : existing.support_level,
      data.resistanceLevel !== undefined
        ? data.resistanceLevel
        : existing.resistance_level,
      nextEntry,
      nextStopLoss,
      nextTakeProfit,
      nextRiskAmount,
      nextPositionSize,
      rrResult.riskRewardRatio,
      data.setupNotes !== undefined ? data.setupNotes : existing.setup_notes,
      nextOutcome,
      nextExitPrice,
      nextPnlAmount,
      nextPnlPercent,
      data.reviewNotes !== undefined ? data.reviewNotes : existing.review_notes,
      nextExecutedAt,
      nextClosedAt,
      tradeId,
      user.id
    );

    const updatedRow = db
      .prepare("SELECT * FROM trades WHERE id = ? AND user_id = ?")
      .get(tradeId, user.id) as DbTrade;

    return NextResponse.json(
      {
        message: "Data trading berhasil diperbarui.",
        trade: mapTradeRow(updatedRow),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[PATCH /api/trades/[id]] Error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui data trading." },
      { status: 500 }
    );
  }
}

/**
 * Handler HTTP DELETE untuk menghapus satu rencana/jurnal trading milik user.
 */
export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Belum login. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    if (!user.emailVerified) {
      return NextResponse.json(
        { error: "Verifikasi email kamu terlebih dahulu sebelum menghapus jurnal trading." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const tradeId = parseTradeId(id);
    if (!tradeId) {
      return NextResponse.json({ error: "ID trade tidak valid." }, { status: 400 });
    }

    const db = getDb();
    const deleteResult = db
      .prepare("DELETE FROM trades WHERE id = ? AND user_id = ?")
      .run(tradeId, user.id);

    if (deleteResult.changes === 0) {
      return NextResponse.json(
        { error: "Data trading tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { message: "Data trading berhasil dihapus.", deletedId: tradeId },
      { status: 200 }
    );
  } catch (error) {
    console.error("[DELETE /api/trades/[id]] Error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus data trading." },
      { status: 500 }
    );
  }
}
