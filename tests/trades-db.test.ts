/**
 * Integration test untuk skema database SQLite (`src/lib/db.ts`)
 * dan mapper baris trade (`src/lib/mappers.ts`).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mapTradeRow } from "@/lib/mappers";
import type { DbTrade } from "@/types";
import { cleanupTestDatabase, setupTestDatabase } from "./helpers/test-db";

describe("Skema SQLite Trades & Relasi Foreign Key", () => {
  beforeEach(() => {
    setupTestDatabase();
  });

  afterEach(() => {
    cleanupTestDatabase();
  });

  it("memastikan penghapusan user ikut menghapus data trades dan token verifikasi (ON DELETE CASCADE)", () => {
    const db = setupTestDatabase();

    const userRes = db
      .prepare("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)")
      .run("Trader Cascade", "cascade@contoh.com", "hash");
    const userId = Number(userRes.lastInsertRowid);

    db.prepare(
      `INSERT INTO trades (user_id, symbol, market, direction, entry_price, stop_loss, take_profit, risk_reward_ratio)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(userId, "BBCA", "stock", "long", 9500, 9200, 10400, 3);

    db.prepare(
      "INSERT INTO email_verification_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)"
    ).run(userId, "hash-unik-123", "2030-01-01T00:00:00.000Z");

    db.prepare("DELETE FROM users WHERE id = ?").run(userId);

    const tradeCount = (
      db.prepare("SELECT COUNT(*) AS count FROM trades WHERE user_id = ?").get(userId) as {
        count: number;
      }
    ).count;
    const tokenCount = (
      db
        .prepare(
          "SELECT COUNT(*) AS count FROM email_verification_tokens WHERE user_id = ?"
        )
        .get(userId) as { count: number }
    ).count;

    expect(tradeCount).toBe(0);
    expect(tokenCount).toBe(0);
  });

  it("menolak nilai direction atau status yang tidak valid lewat CHECK constraint", () => {
    const db = setupTestDatabase();

    const userRes = db
      .prepare("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)")
      .run("Trader Check", "check@contoh.com", "hash");
    const userId = Number(userRes.lastInsertRowid);

    expect(() => {
      db.prepare(
        `INSERT INTO trades (user_id, symbol, direction, entry_price, stop_loss, take_profit, risk_reward_ratio)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(userId, "BTCUSDT", "sideways", 90000, 88000, 95000, 2.5);
    }).toThrow();
  });
});

describe("Mapper mapTradeRow", () => {
  it("mengonversi kolom snake_case SQLite ke objek camelCase TradeItem", () => {
    const dbRow: DbTrade = {
      id: 1,
      user_id: 3,
      symbol: "BBCA",
      market: "stock",
      direction: "long",
      status: "closed",
      support_level: 9200,
      resistance_level: 10200,
      entry_price: 9500,
      stop_loss: 9200,
      take_profit: 10400,
      risk_amount: 300000,
      position_size: null,
      risk_reward_ratio: 3,
      setup_notes: "Breakout volume tinggi",
      outcome: "win",
      exit_price: 10400,
      pnl_amount: 900000,
      pnl_percent: 9.47,
      review_notes: "Sesuai rencana",
      planned_at: "2026-12-23 06:00:00",
      executed_at: "2026-12-23 06:10:00",
      closed_at: "2026-12-23 08:00:00",
      created_at: "2026-12-23 06:00:00",
      updated_at: "2026-12-23 08:00:00",
    };

    const mapped = mapTradeRow(dbRow);

    expect(mapped.symbol).toBe("BBCA");
    expect(mapped.userId).toBe(3);
    expect(mapped.riskRewardRatio).toBe(3);
    expect(mapped.outcome).toBe("win");
    expect(mapped.pnlAmount).toBe(900000);
  });
});
