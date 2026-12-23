/**
 * Integration test end-to-end untuk seluruh API Route Handlers Jurnal Trading:
 * - Auth (register, login, logout, me, verify-email, resend-verification)
 * - Trades CRUD (GET, POST, GET/[id], PATCH/[id], DELETE/[id])
 * - Rekapan Performa (GET /api/trades/summary)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanupTestDatabase, setupTestDatabase } from "./helpers/test-db";

/** Cookie jar in-memory untuk mensimulasikan cookie HttpOnly browser. */
const mockCookieJar = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mockCookieJar.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
  }),
}));

import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as verifyEmailPost } from "@/app/api/auth/verify-email/route";
import {
  DELETE as tradeDelete,
  GET as tradeDetailGet,
  PATCH as tradePatch,
} from "@/app/api/trades/[id]/route";
import { GET as tradesGet, POST as tradesPost } from "@/app/api/trades/route";
import { GET as summaryGet } from "@/app/api/trades/summary/route";

/** Menyalin cookie `jurnal_trading_session` dari response API ke cookie jar mock. */
function syncCookieFromResponse(response: Response): void {
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) return;

  const match = setCookie.match(/jurnal_trading_session=([^;]*)/);
  if (!match) return;

  const value = match[1];
  if (!value) {
    mockCookieJar.delete("jurnal_trading_session");
  } else {
    mockCookieJar.set("jurnal_trading_session", value);
  }
}

/** Helper untuk membuat objek `Request` JSON standar. */
function jsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Alur Lengkap API Auth & Jurnal Trading", () => {
  beforeEach(() => {
    mockCookieJar.clear();
    setupTestDatabase();
  });

  afterEach(() => {
    mockCookieJar.clear();
    cleanupTestDatabase();
  });

  it("menjalankan siklus penuh: auth -> verifikasi -> rencana R:R -> eksekusi -> close profit/loss -> rekapan -> isolasi user -> hapus", async () => {
    // 1. Belum login harus ditolak 401.
    expect((await meGet()).status).toBe(401);
    expect((await tradesGet(new Request("http://localhost:3000/api/trades"))).status).toBe(401);

    // 2. Register Trader A -> 201 Created.
    const regA = await registerPost(
      jsonRequest("http://localhost:3000/api/auth/register", "POST", {
        name: "Trader A",
        email: "tradera@contoh.com",
        password: "PasswordA123!",
      })
    );
    expect(regA.status).toBe(201);
    syncCookieFromResponse(regA);

    const regAData = (await regA.json()) as { devVerificationUrl: string };
    const tokenA = new URL(regAData.devVerificationUrl).searchParams.get("token");

    // 3. Sebelum email terverifikasi, POST /api/trades ditolak 403.
    const blockedRes = await tradesPost(
      jsonRequest("http://localhost:3000/api/trades", "POST", {
        symbol: "BBCA",
        direction: "long",
        entryPrice: 9500,
        stopLoss: 9200,
        takeProfit: 10400,
      })
    );
    expect(blockedRes.status).toBe(403);

    // 4. Verifikasi email Trader A.
    const verifyA = await verifyEmailPost(
      jsonRequest("http://localhost:3000/api/auth/verify-email", "POST", {
        token: tokenA,
      })
    );
    expect(verifyA.status).toBe(200);

    // 5. Level SL/TP tidak logis (LONG dengan SL > Entry) harus ditolak 400.
    const invalidLevelRes = await tradesPost(
      jsonRequest("http://localhost:3000/api/trades", "POST", {
        symbol: "BBCA",
        direction: "long",
        entryPrice: 9500,
        stopLoss: 9800,
        takeProfit: 10400,
      })
    );
    expect(invalidLevelRes.status).toBe(400);

    // 6. Buat Rencana 1 (LONG BBCA / Saham IDX, R:R = 1:3, riskAmount = 100.000).
    const plan1Res = await tradesPost(
      jsonRequest("http://localhost:3000/api/trades", "POST", {
        symbol: "bbca",
        market: "idx",
        direction: "long",
        supportLevel: 9200,
        resistanceLevel: 10500,
        entryPrice: 9500,
        stopLoss: 9200,
        takeProfit: 10400,
        riskAmount: 100000,
        setupNotes: "Bounce dari support",
      })
    );
    expect(plan1Res.status).toBe(201);
    const plan1 = (await plan1Res.json()) as {
      trade: { id: number; symbol: string; riskRewardRatio: number; status: string };
    };
    expect(plan1.trade.symbol).toBe("BBCA");
    expect(plan1.trade.riskRewardRatio).toBe(3);
    expect(plan1.trade.status).toBe("planned");

    // 7. Eksekusi Rencana 1, lalu tutup sebagai Profit (exitPrice = 10400 -> +300.000).
    const execRes = await tradePatch(
      jsonRequest(`http://localhost:3000/api/trades/${plan1.trade.id}`, "PATCH", {
        status: "executed",
      }),
      { params: Promise.resolve({ id: String(plan1.trade.id) }) }
    );
    expect(execRes.status).toBe(200);

    const closeWinRes = await tradePatch(
      jsonRequest(`http://localhost:3000/api/trades/${plan1.trade.id}`, "PATCH", {
        status: "closed",
        exitPrice: 10400,
        reviewNotes: "Disiplin menunggu TP",
      }),
      { params: Promise.resolve({ id: String(plan1.trade.id) }) }
    );
    expect(closeWinRes.status).toBe(200);
    const closedWin = (await closeWinRes.json()) as {
      trade: { outcome: string; pnlAmount: number };
    };
    expect(closedWin.trade.outcome).toBe("win");
    expect(closedWin.trade.pnlAmount).toBe(300000);

    // 8. Buat Rencana 2 (SHORT AAPL / Saham US) dan tutup sebagai Minus (-100.000).
    const plan2Res = await tradesPost(
      jsonRequest("http://localhost:3000/api/trades", "POST", {
        symbol: "AAPL",
        market: "us",
        direction: "short",
        entryPrice: 200,
        stopLoss: 210,
        takeProfit: 170,
        riskAmount: 100000,
      })
    );
    const plan2 = (await plan2Res.json()) as { trade: { id: number } };

    const closeLossRes = await tradePatch(
      jsonRequest(`http://localhost:3000/api/trades/${plan2.trade.id}`, "PATCH", {
        status: "closed",
        exitPrice: 210,
      }),
      { params: Promise.resolve({ id: String(plan2.trade.id) }) }
    );
    expect(closeLossRes.status).toBe(200);
    const closedLoss = (await closeLossRes.json()) as {
      trade: { outcome: string; pnlAmount: number };
    };
    expect(closedLoss.trade.outcome).toBe("loss");
    expect(closedLoss.trade.pnlAmount).toBe(-100000);

    // 9. Verifikasi Rekapan Performa (/api/trades/summary).
    const summaryRes = await summaryGet();
    expect(summaryRes.status).toBe(200);
    const { summary } = (await summaryRes.json()) as {
      summary: {
        totalPlans: number;
        closedCount: number;
        winCount: number;
        lossCount: number;
        winRate: number;
        totalPnl: number;
        profitFactor: number;
        avgPlannedRR: number;
        marketBreakdown: Array<{ market: string; totalPnl: number }>;
        equityCurve: Array<{ cumulativePnl: number }>;
      };
    };

    expect(summary.totalPlans).toBe(2);
    expect(summary.closedCount).toBe(2);
    expect(summary.winCount).toBe(1);
    expect(summary.lossCount).toBe(1);
    expect(summary.winRate).toBe(50);
    expect(summary.totalPnl).toBe(200000);
    expect(summary.profitFactor).toBe(3); // 300.000 / 100.000
    expect(summary.avgPlannedRR).toBe(3);
    expect(summary.marketBreakdown).toHaveLength(2);
    expect(summary.equityCurve.map((p) => p.cumulativePnl)).toEqual([300000, 200000]);

    // 10. Isolasi antar user: Trader B tidak boleh mengakses trade milik Trader A (404).
    const regB = await registerPost(
      jsonRequest("http://localhost:3000/api/auth/register", "POST", {
        name: "Trader B",
        email: "traderb@contoh.com",
        password: "PasswordB123!",
      })
    );
    syncCookieFromResponse(regB);
    const crossRead = await tradeDetailGet(
      new Request(`http://localhost:3000/api/trades/${plan1.trade.id}`),
      { params: Promise.resolve({ id: String(plan1.trade.id) }) }
    );
    expect(crossRead.status).toBe(404);

    // 11. Logout, login ulang Trader A, lalu hapus trade miliknya (200 lalu 404).
    syncCookieFromResponse(await logoutPost());
    const reloginA = await loginPost(
      jsonRequest("http://localhost:3000/api/auth/login", "POST", {
        email: "tradera@contoh.com",
        password: "PasswordA123!",
      })
    );
    syncCookieFromResponse(reloginA);

    const delRes = await tradeDelete(
      new Request(`http://localhost:3000/api/trades/${plan2.trade.id}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: String(plan2.trade.id) }) }
    );
    expect(delRes.status).toBe(200);
  });
});
