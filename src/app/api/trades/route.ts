/**
 * API Route: GET & POST /api/trades
 *
 * File ini menangani:
 * - GET  /api/trades : Mengambil daftar rencana & jurnal trading milik user
 *                      (mendukung filter `status`, `outcome`, `market`, `direction`, dan `q`).
 * - POST /api/trades : Membuat rencana trading baru dengan validasi urutan harga
 *                      (SL / Entry / TP) dan perhitungan rasio Risk:Reward otomatis di backend.
 */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { mapTradeRow } from "@/lib/mappers";
import { calculateRiskReward, validateTradeLevels } from "@/lib/trade-math";
import { createTradeSchema, getFirstZodErrorMessage } from "@/lib/validation";
import type {
  DbTrade,
  TradeDirection,
  TradeMarket,
  TradeOutcome,
  TradeStatus,
} from "@/types";

/** Himpunan nilai valid untuk validasi query parameter filter GET. */
const VALID_STATUSES: ReadonlySet<string> = new Set<TradeStatus>([
  "planned",
  "executed",
  "closed",
  "cancelled",
]);
const VALID_OUTCOMES: ReadonlySet<string> = new Set<TradeOutcome>([
  "win",
  "loss",
  "breakeven",
]);
const VALID_MARKETS: ReadonlySet<string> = new Set<TradeMarket>([
  "stock",
  "crypto",
  "forex",
  "commodity",
]);
const VALID_DIRECTIONS: ReadonlySet<string> = new Set<TradeDirection>([
  "long",
  "short",
]);

/**
 * Handler HTTP GET untuk mengambil daftar rencana & hasil jurnal trading user.
 *
 * Contoh query string:
 * `/api/trades?status=closed&outcome=win&market=crypto&q=BTC`
 *
 * @param request Objek Request HTTP berisi query parameter filter opsional.
 * @returns JSON berisi array `trades` (status `200`).
 */
export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Belum login. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status") ?? "all";
    const outcomeParam = searchParams.get("outcome") ?? "all";
    const marketParam = searchParams.get("market") ?? "all";
    const directionParam = searchParams.get("direction") ?? "all";
    const searchQuery = (searchParams.get("q") ?? "").trim();

    // Menyusun filter WHERE secara dinamis, selalu memakai placeholder `?` (anti SQL Injection).
    const conditions: string[] = ["user_id = ?"];
    const values: Array<string | number> = [user.id];

    if (statusParam !== "all" && VALID_STATUSES.has(statusParam)) {
      conditions.push("status = ?");
      values.push(statusParam);
    }
    if (outcomeParam !== "all" && VALID_OUTCOMES.has(outcomeParam)) {
      conditions.push("outcome = ?");
      values.push(outcomeParam);
    }
    if (marketParam !== "all" && VALID_MARKETS.has(marketParam)) {
      conditions.push("market = ?");
      values.push(marketParam);
    }
    if (directionParam !== "all" && VALID_DIRECTIONS.has(directionParam)) {
      conditions.push("direction = ?");
      values.push(directionParam);
    }
    if (searchQuery.length > 0) {
      conditions.push("(symbol LIKE ? OR setup_notes LIKE ? OR review_notes LIKE ?)");
      const likePattern = `%${searchQuery}%`;
      values.push(likePattern, likePattern, likePattern);
    }

    const db = getDb();
    const sql = `
      SELECT *
      FROM trades
      WHERE ${conditions.join(" AND ")}
      ORDER BY
        CASE status
          WHEN 'executed' THEN 1
          WHEN 'planned' THEN 2
          WHEN 'closed' THEN 3
          ELSE 4
        END ASC,
        id DESC
    `;

    const rows = db.prepare(sql).all(...values) as DbTrade[];
    return NextResponse.json({ trades: rows.map(mapTradeRow) }, { status: 200 });
  } catch (error) {
    console.error("[GET /api/trades] Error:", error);
    return NextResponse.json(
      { error: "Gagal memuat daftar jurnal trading." },
      { status: 500 }
    );
  }
}

/**
 * Handler HTTP POST untuk membuat rencana trading baru.
 * Rasio Risk:Reward selalu dihitung ulang di backend agar tidak bisa dimanipulasi client.
 *
 * @param request Objek Request HTTP berisi JSON detail rencana trading.
 * @returns JSON berisi `trade` baru beserta status `201 Created`.
 */
export async function POST(request: Request) {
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
        { error: "Verifikasi email kamu terlebih dahulu sebelum membuat rencana trading." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = createTradeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: getFirstZodErrorMessage(parsed.error) },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Validasi logika urutan harga SL / Entry / TP sesuai arah LONG atau SHORT.
    const levelError = validateTradeLevels(
      data.direction,
      data.entryPrice,
      data.stopLoss,
      data.takeProfit
    );
    if (levelError) {
      return NextResponse.json({ error: levelError }, { status: 400 });
    }

    const rrResult = calculateRiskReward(
      data.direction,
      data.entryPrice,
      data.stopLoss,
      data.takeProfit
    );
    if (!rrResult) {
      return NextResponse.json(
        { error: "Gagal menghitung rasio Risk:Reward dari harga yang diberikan." },
        { status: 400 }
      );
    }

    const db = getDb();
    const insertResult = db
      .prepare(
        `INSERT INTO trades (
          user_id, symbol, market, direction, status,
          support_level, resistance_level, entry_price, stop_loss, take_profit,
          risk_amount, position_size, risk_reward_ratio, setup_notes
        ) VALUES (?, ?, ?, ?, 'planned', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        user.id,
        data.symbol,
        data.market,
        data.direction,
        data.supportLevel,
        data.resistanceLevel,
        data.entryPrice,
        data.stopLoss,
        data.takeProfit,
        data.riskAmount,
        data.positionSize,
        rrResult.riskRewardRatio,
        data.setupNotes
      );

    const insertedId = Number(insertResult.lastInsertRowid);
    const createdRow = db
      .prepare("SELECT * FROM trades WHERE id = ? AND user_id = ?")
      .get(insertedId, user.id) as DbTrade;

    return NextResponse.json(
      {
        message: "Rencana trading berhasil disimpan.",
        trade: mapTradeRow(createdRow),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/trades] Error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan rencana trading baru." },
      { status: 500 }
    );
  }
}
