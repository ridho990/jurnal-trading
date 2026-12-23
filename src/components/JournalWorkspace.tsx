/**
 * Komponen utama ruang kerja Jurnal Trading (`JournalWorkspace`).
 *
 * Menghubungkan antarmuka Tailwind CSS dengan seluruh endpoint backend:
 * - GET    /api/trades                    (daftar rencana & jurnal + filter)
 * - POST   /api/trades                    (buat rencana trading baru)
 * - PATCH  /api/trades/[id]               (edit / eksekusi / catat hasil profit-minus / batal)
 * - DELETE /api/trades/[id]               (hapus rencana trading)
 * - GET    /api/trades/summary            (rekapan performa, Win Rate, PnL, kurva ekuitas)
 * - POST   /api/auth/resend-verification  (kirim ulang link verifikasi email)
 * - POST   /api/auth/logout               (keluar sesi JWT)
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  calculateOutcomeAndPnl,
  calculateRiskReward,
  validateTradeLevels,
} from "@/lib/trade-math";
import type {
  PublicUser,
  TradeDirection,
  TradeItem,
  TradeMarket,
  TradeOutcome,
  TradeStatus,
  TradeSummary,
} from "@/types";

/** Properti komponen `JournalWorkspace` dari Server Component `/journal`. */
interface JournalWorkspaceProps {
  initialUser: PublicUser;
}

/** Label bahasa Indonesia untuk tiap jenis pasar. */
const MARKET_LABELS: Record<TradeMarket, string> = {
  stock: "Saham",
  crypto: "Crypto",
  forex: "Forex",
  commodity: "Komoditas",
};

/** Label & gaya badge untuk tiap status siklus hidup rencana trading. */
const STATUS_META: Record<TradeStatus, { label: string; badgeClass: string }> = {
  planned: {
    label: "Rencana",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  executed: {
    label: "Berjalan",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  closed: {
    label: "Selesai",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
  },
  cancelled: {
    label: "Batal",
    badgeClass: "bg-stone-50 text-stone-500 border-stone-200",
  },
};

/** Label & gaya badge untuk hasil akhir posisi (`win`/`loss`/`breakeven`). */
const OUTCOME_META: Record<TradeOutcome, { label: string; badgeClass: string }> = {
  win: {
    label: "Profit",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  loss: {
    label: "Minus",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
  breakeven: {
    label: "BEP",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
  },
};

/** Ringkasan awal kosong sebelum API `/api/trades/summary` selesai dimuat. */
const EMPTY_SUMMARY: TradeSummary = {
  totalPlans: 0,
  plannedCount: 0,
  executedCount: 0,
  closedCount: 0,
  cancelledCount: 0,
  winCount: 0,
  lossCount: 0,
  breakevenCount: 0,
  winRate: 0,
  totalPnl: 0,
  avgProfit: null,
  avgLoss: null,
  bestTrade: null,
  worstTrade: null,
  avgPlannedRR: 0,
  profitFactor: null,
  marketBreakdown: [],
  equityCurve: [],
};

/**
 * Mengambil maksimal 2 huruf inisial nama user untuk avatar.
 */
function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "T";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/**
 * Mengubah string angka dari input form menjadi `number | null`.
 */
function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

/**
 * Memformat angka harga atau PnL agar rapi dan mudah dibaca trader.
 */
function formatNumber(value: number | null, maxDecimals = 2): string {
  if (value === null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

/**
 * Memformat nominal PnL dengan tanda `+` untuk profit.
 */
function formatSignedPnl(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${formatNumber(value, 2)}`;
}

/**
 * Komponen utama ruang kerja Jurnal Trading.
 */
export function JournalWorkspace({ initialUser }: JournalWorkspaceProps) {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser>(initialUser);
  const [trades, setTrades] = useState<TradeItem[]>([]);
  const [summary, setSummary] = useState<TradeSummary>(EMPTY_SUMMARY);
  const [activeTab, setActiveTab] = useState<"journal" | "summary">("journal");

  // State loading & notifikasi
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // State verifikasi email (mode dev preview)
  const [isResending, setIsResending] = useState(false);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);

  // State filter daftar trade
  const [statusFilter, setStatusFilter] = useState<"all" | TradeStatus>("all");
  const [outcomeFilter, setOutcomeFilter] = useState<"all" | TradeOutcome>("all");
  const [marketFilter, setMarketFilter] = useState<"all" | TradeMarket>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // State form buat rencana trading baru
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [symbol, setSymbol] = useState("");
  const [market, setMarket] = useState<TradeMarket>("stock");
  const [direction, setDirection] = useState<TradeDirection>("long");
  const [supportLevel, setSupportLevel] = useState("");
  const [resistanceLevel, setResistanceLevel] = useState("");
  const [entryPrice, setEntryPrice] = useState("");
  const [stopLoss, setStopLoss] = useState("");
  const [takeProfit, setTakeProfit] = useState("");
  const [riskAmount, setRiskAmount] = useState("");
  const [positionSize, setPositionSize] = useState("");
  const [setupNotes, setSetupNotes] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  // State panel "Catat Hasil" (closing trade)
  const [closingTradeId, setClosingTradeId] = useState<number | null>(null);
  const [exitPriceInput, setExitPriceInput] = useState("");
  const [manualPnlInput, setManualPnlInput] = useState("");
  const [reviewNotesInput, setReviewNotesInput] = useState("");
  const [isSavingClose, setIsSavingClose] = useState(false);

  /** Live preview rasio Risk:Reward & validasi level saat user mengetik rencana. */
  const livePlanPreview = useMemo(() => {
    const entry = parseOptionalNumber(entryPrice);
    const sl = parseOptionalNumber(stopLoss);
    const tp = parseOptionalNumber(takeProfit);
    if (entry === null || sl === null || tp === null) {
      return { error: null, ratio: null, riskPerUnit: null, rewardPerUnit: null };
    }
    const err = validateTradeLevels(direction, entry, sl, tp);
    if (err) {
      return { error: err, ratio: null, riskPerUnit: null, rewardPerUnit: null };
    }
    const calc = calculateRiskReward(direction, entry, sl, tp);
    return {
      error: null,
      ratio: calc?.riskRewardRatio ?? null,
      riskPerUnit: calc?.riskPerUnit ?? null,
      rewardPerUnit: calc?.rewardPerUnit ?? null,
    };
  }, [direction, entryPrice, stopLoss, takeProfit]);

  /** Live preview hasil profit/minus saat user mengisi form "Catat Hasil". */
  const closingTrade = useMemo(
    () => trades.find((item) => item.id === closingTradeId) ?? null,
    [closingTradeId, trades]
  );

  const liveClosePreview = useMemo(() => {
    if (!closingTrade) return null;
    const exit = parseOptionalNumber(exitPriceInput);
    if (!exit || exit <= 0) return null;
    return calculateOutcomeAndPnl({
      direction: closingTrade.direction,
      entryPrice: closingTrade.entryPrice,
      stopLoss: closingTrade.stopLoss,
      exitPrice: exit,
      riskAmount: closingTrade.riskAmount,
      positionSize: closingTrade.positionSize,
      manualPnlAmount: parseOptionalNumber(manualPnlInput),
    });
  }, [closingTrade, exitPriceInput, manualPnlInput]);

  /** Memuat ulang daftar trades dan rekapan summary secara paralel dari API. */
  const refreshData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (outcomeFilter !== "all") params.set("outcome", outcomeFilter);
      if (marketFilter !== "all") params.set("market", marketFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());

      const [tradesRes, summaryRes] = await Promise.all([
        fetch(`/api/trades?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/trades/summary", { cache: "no-store" }),
      ]);

      if (tradesRes.status === 401 || summaryRes.status === 401) {
        router.push("/login");
        router.refresh();
        return;
      }

      const tradesData = (await tradesRes.json()) as {
        trades?: TradeItem[];
        error?: string;
      };
      const summaryData = (await summaryRes.json()) as {
        summary?: TradeSummary;
        error?: string;
      };

      if (!tradesRes.ok) {
        setErrorMessage(tradesData.error ?? "Gagal memuat jurnal trading.");
        return;
      }

      setTrades(tradesData.trades ?? []);
      if (summaryRes.ok && summaryData.summary) {
        setSummary(summaryData.summary);
      }
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    } finally {
      setIsLoading(false);
    }
  }, [marketFilter, outcomeFilter, router, searchQuery, statusFilter]);

  /** Sinkronkan profil terbaru dari `/api/auth/me` saat pertama kali dibuka. */
  useEffect(() => {
    async function syncProfile() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { user?: PublicUser };
        if (data.user) setUser(data.user);
      } catch {
        // Tetap gunakan initialUser jika sinkronisasi ringan gagal.
      }
    }
    syncProfile();
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  /** Menampilkan pesan sukses singkat yang otomatis menghilang. */
  function showSuccess(text: string) {
    setSuccessMessage(text);
    window.setTimeout(() => {
      setSuccessMessage((curr) => (curr === text ? null : curr));
    }, 3500);
  }

  /** Meminta ulang link verifikasi email dari backend. */
  async function handleResendVerification() {
    setIsResending(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/auth/resend-verification", { method: "POST" });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
        devVerificationUrl?: string;
      };
      if (!res.ok) {
        setErrorMessage(data.error ?? "Gagal membuat link verifikasi.");
        return;
      }
      if (data.devVerificationUrl) setDevVerifyUrl(data.devVerificationUrl);
      showSuccess(data.message ?? "Link verifikasi baru berhasil dibuat.");
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    } finally {
      setIsResending(false);
    }
  }

  /** Logout dari sesi JWT saat ini. */
  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  /** Mengosongkan form rencana trading baru. */
  function resetPlanForm() {
    setSymbol("");
    setMarket("stock");
    setDirection("long");
    setSupportLevel("");
    setResistanceLevel("");
    setEntryPrice("");
    setStopLoss("");
    setTakeProfit("");
    setRiskAmount("");
    setPositionSize("");
    setSetupNotes("");
  }

  /** Mengirim rencana trading baru ke `POST /api/trades`. */
  async function handleCreatePlan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (livePlanPreview.error) {
      setErrorMessage(livePlanPreview.error);
      return;
    }

    setIsCreating(true);
    try {
      const res = await fetch("/api/trades", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol,
          market,
          direction,
          supportLevel: parseOptionalNumber(supportLevel),
          resistanceLevel: parseOptionalNumber(resistanceLevel),
          entryPrice: Number(entryPrice),
          stopLoss: Number(stopLoss),
          takeProfit: Number(takeProfit),
          riskAmount: parseOptionalNumber(riskAmount),
          positionSize: parseOptionalNumber(positionSize),
          setupNotes,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMessage(data.error ?? "Gagal menyimpan rencana trading.");
        return;
      }

      resetPlanForm();
      setShowPlanForm(false);
      showSuccess("Rencana trading berhasil disimpan.");
      await refreshData();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    } finally {
      setIsCreating(false);
    }
  }

  /** Memperbarui status trade secara cepat (`executed` atau `cancelled`). */
  async function handleQuickStatus(tradeId: number, status: TradeStatus) {
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/trades/${tradeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMessage(data.error ?? "Gagal memperbarui status trading.");
        return;
      }
      showSuccess(
        status === "executed"
          ? "Rencana ditandai sudah dieksekusi (berjalan)."
          : "Rencana dibatalkan."
      );
      await refreshData();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    }
  }

  /** Membuka panel inline "Catat Hasil" untuk satu trade. */
  function openClosePanel(trade: TradeItem) {
    setClosingTradeId(trade.id);
    setExitPriceInput(
      trade.exitPrice !== null ? String(trade.exitPrice) : String(trade.takeProfit)
    );
    setManualPnlInput(trade.pnlAmount !== null ? String(trade.pnlAmount) : "");
    setReviewNotesInput(trade.reviewNotes);
  }

  /** Menyimpan hasil penutupan posisi (profit/minus/BEP + evaluasi). */
  async function handleSaveClose(
    event: React.FormEvent<HTMLFormElement>,
    tradeId: number
  ) {
    event.preventDefault();
    setErrorMessage(null);
    const exitNum = parseOptionalNumber(exitPriceInput);
    if (!exitNum || exitNum <= 0) {
      setErrorMessage("Harga keluar (exit) harus lebih besar dari 0.");
      return;
    }

    setIsSavingClose(true);
    try {
      const manualPnl = parseOptionalNumber(manualPnlInput);
      const res = await fetch(`/api/trades/${tradeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "closed",
          exitPrice: exitNum,
          ...(manualPnl !== null ? { pnlAmount: manualPnl } : {}),
          reviewNotes: reviewNotesInput,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMessage(data.error ?? "Gagal menyimpan hasil trading.");
        return;
      }

      setClosingTradeId(null);
      showSuccess("Hasil trading berhasil dicatat dan rekapan diperbarui.");
      await refreshData();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    } finally {
      setIsSavingClose(false);
    }
  }

  /** Menghapus satu data trading dari SQLite. */
  async function handleDeleteTrade(tradeId: number) {
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/trades/${tradeId}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMessage(data.error ?? "Gagal menghapus data trading.");
        return;
      }
      showSuccess("Data trading berhasil dihapus.");
      await refreshData();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    }
  }

  // Hitung nilai maksimum absolut untuk skala tinggi bar kurva ekuitas.
  const maxAbsCumulativePnl = useMemo(() => {
    const vals = summary.equityCurve.map((p) => Math.abs(p.cumulativePnl));
    return Math.max(...vals, 1);
  }, [summary.equityCurve]);

  return (
    <div className="min-h-screen bg-stone-50">
      {/* Header navigasi */}
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 3v18h18" />
                <path d="M7 15l4-4 3 3 6-6" />
              </svg>
            </span>
            <span className="text-base font-bold tracking-tight text-stone-900">
              Jurnal Trading
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2.5 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-200 text-xs font-semibold text-stone-700">
                {getUserInitials(user.name)}
              </span>
              <div className="text-right leading-tight">
                <p className="text-sm font-medium text-stone-900">{user.name}</p>
                <p className="text-xs">
                  {user.emailVerified ? (
                    <span className="text-emerald-700">Email terverifikasi</span>
                  ) : (
                    <span className="text-amber-700">Belum verifikasi</span>
                  )}
                </p>
              </div>
            </div>

            <button
              id="logout-btn"
              type="button"
              onClick={handleLogout}
              className="cursor-pointer rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-100"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-6">
        {/* Banner peringatan email belum diverifikasi */}
        {!user.emailVerified ? (
          <section
            role="status"
            className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950"
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-sm font-semibold">
                  Email kamu belum diverifikasi ({user.email})
                </h2>
                <p className="mt-1 text-sm text-amber-900/80">
                  Verifikasi email dulu supaya bisa membuat, mengeksekusi, dan
                  menutup rencana trading (backend menolak dengan HTTP 403).
                </p>
              </div>
              <button
                type="button"
                disabled={isResending}
                onClick={handleResendVerification}
                className="shrink-0 cursor-pointer rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-amber-700 disabled:opacity-60"
              >
                {isResending ? "Membuat..." : "Kirim Ulang Link"}
              </button>
            </div>
            {devVerifyUrl ? (
              <div className="mt-3 rounded-xl border border-amber-200 bg-white p-3 text-sm">
                <span className="text-stone-600">Preview dev: </span>
                <Link
                  href={devVerifyUrl}
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  Klik untuk verifikasi email sekarang
                </Link>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Notifikasi */}
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            {errorMessage}
          </div>
        ) : null}
        {successMessage ? (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {successMessage}
          </div>
        ) : null}

        {/* Bar KPI ringkas yang selalu terlihat */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-stone-500">Win Rate</p>
            <p className="mt-1 font-mono text-xl font-bold text-stone-900">
              {summary.winRate}%
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-stone-500">Total PnL</p>
            <p
              className={`mt-1 font-mono text-xl font-bold ${
                summary.totalPnl > 0
                  ? "text-emerald-600"
                  : summary.totalPnl < 0
                    ? "text-rose-600"
                    : "text-stone-900"
              }`}
            >
              {formatSignedPnl(summary.totalPnl)}
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-stone-500">Profit Factor</p>
            <p className="mt-1 font-mono text-xl font-bold text-stone-900">
              {summary.profitFactor !== null ? summary.profitFactor : "—"}
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-stone-500">R:R Rata-rata</p>
            <p className="mt-1 font-mono text-xl font-bold text-stone-900">
              1:{summary.avgPlannedRR}
            </p>
          </div>
          <div className="col-span-2 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:col-span-1">
            <p className="text-xs font-medium text-stone-500">Aktif / Selesai</p>
            <p className="mt-1 font-mono text-xl font-bold text-stone-900">
              {summary.plannedCount + summary.executedCount} / {summary.closedCount}
            </p>
          </div>
        </section>

        {/* Tab navigasi utama + tombol buat rencana */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab("journal")}
              className={`cursor-pointer rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
                activeTab === "journal"
                  ? "bg-stone-900 text-white"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Rencana & Jurnal
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("summary")}
              className={`cursor-pointer rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
                activeTab === "summary"
                  ? "bg-stone-900 text-white"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Rekapan Performa
            </button>
          </div>

          <button
            id="toggle-plan-form-btn"
            type="button"
            disabled={!user.emailVerified}
            onClick={() => {
              setActiveTab("journal");
              setShowPlanForm((prev) => !prev);
            }}
            className="cursor-pointer rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {showPlanForm ? "Tutup Form" : "+ Buat Rencana Trading"}
          </button>
        </div>

        {/* ================================================================= */}
        {/* TAB 1: RENCANA & JURNAL                                           */}
        {/* ================================================================= */}
        {activeTab === "journal" ? (
          <div className="space-y-5">
            {/* Form buat rencana trading */}
            {showPlanForm ? (
              <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                <h1 className="text-lg font-bold text-stone-900">
                  Rencana Trading Baru
                </h1>
                <p className="mt-1 text-sm text-stone-500">
                  Tentukan area Support, Resistance, Entry, Stop Loss, dan Take
                  Profit. Rasio R:R dihitung otomatis.
                </p>

                <form onSubmit={handleCreatePlan} className="mt-5 space-y-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Simbol / Ticker *
                      </label>
                      <input
                        type="text"
                        required
                        value={symbol}
                        onChange={(e) => setSymbol(e.target.value)}
                        placeholder="BTCUSDT / BBCA / XAUUSD"
                        className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm uppercase focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Pasar
                      </label>
                      <select
                        value={market}
                        onChange={(e) => setMarket(e.target.value as TradeMarket)}
                        className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                      >
                        <option value="stock">Saham</option>
                        <option value="crypto">Crypto</option>
                        <option value="forex">Forex</option>
                        <option value="commodity">Komoditas</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Arah Posisi
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-stone-300 p-1">
                        <button
                          type="button"
                          onClick={() => setDirection("long")}
                          className={`cursor-pointer rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                            direction === "long"
                              ? "bg-emerald-600 text-white"
                              : "text-stone-600 hover:bg-stone-100"
                          }`}
                        >
                          LONG (Buy)
                        </button>
                        <button
                          type="button"
                          onClick={() => setDirection("short")}
                          className={`cursor-pointer rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                            direction === "short"
                              ? "bg-rose-600 text-white"
                              : "text-stone-600 hover:bg-stone-100"
                          }`}
                        >
                          SHORT (Sell)
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Level Support / Resistance */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Area Support (opsional)
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={supportLevel}
                        onChange={(e) => setSupportLevel(e.target.value)}
                        placeholder="Misal: 9200"
                        className="w-full rounded-xl border border-stone-300 px-3.5 py-2 font-mono text-sm focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Area Resistance (opsional)
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={resistanceLevel}
                        onChange={(e) => setResistanceLevel(e.target.value)}
                        placeholder="Misal: 10500"
                        className="w-full rounded-xl border border-stone-300 px-3.5 py-2 font-mono text-sm focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Entry, Stop Loss, Take Profit */}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Harga Entry *
                      </label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={entryPrice}
                        onChange={(e) => setEntryPrice(e.target.value)}
                        placeholder="9500"
                        className="w-full rounded-xl border border-stone-300 px-3.5 py-2 font-mono text-sm focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-rose-700">
                        Stop Loss (SL) *
                      </label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={stopLoss}
                        onChange={(e) => setStopLoss(e.target.value)}
                        placeholder={direction === "long" ? "9200" : "9800"}
                        className="w-full rounded-xl border border-rose-200 px-3.5 py-2 font-mono text-sm focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-emerald-700">
                        Take Profit (TP) *
                      </label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={takeProfit}
                        onChange={(e) => setTakeProfit(e.target.value)}
                        placeholder={direction === "long" ? "10400" : "8800"}
                        className="w-full rounded-xl border border-emerald-200 px-3.5 py-2 font-mono text-sm focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Live Preview Risk:Reward */}
                  {livePlanPreview.error ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                      {livePlanPreview.error}
                    </div>
                  ) : livePlanPreview.ratio !== null ? (
                    <div className="flex flex-wrap items-center gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
                      <span>
                        Rasio R:R:{" "}
                        <strong className="font-mono text-sm">
                          1 : {livePlanPreview.ratio}
                        </strong>
                      </span>
                      <span>
                        Risiko/unit:{" "}
                        <strong className="font-mono">
                          {formatNumber(livePlanPreview.riskPerUnit, 4)}
                        </strong>
                      </span>
                      <span>
                        Target/unit:{" "}
                        <strong className="font-mono">
                          {formatNumber(livePlanPreview.rewardPerUnit, 4)}
                        </strong>
                      </span>
                    </div>
                  ) : null}

                  {/* Nominal risiko & ukuran posisi opsional */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Nominal Risiko / 1R (opsional)
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={riskAmount}
                        onChange={(e) => setRiskAmount(e.target.value)}
                        placeholder="Misal: 100000 atau 50"
                        className="w-full rounded-xl border border-stone-300 px-3.5 py-2 font-mono text-sm focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Ukuran Posisi / Qty (opsional)
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={positionSize}
                        onChange={(e) => setPositionSize(e.target.value)}
                        placeholder="Misal: 100 lembar / 0.5 coin"
                        className="w-full rounded-xl border border-stone-300 px-3.5 py-2 font-mono text-sm focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-stone-600">
                      Alasan Entry / Catatan Setup
                    </label>
                    <textarea
                      rows={2}
                      value={setupNotes}
                      onChange={(e) => setSetupNotes(e.target.value)}
                      placeholder="Contoh: Breakout resistance dengan volume tinggi, retest area support..."
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        resetPlanForm();
                        setShowPlanForm(false);
                      }}
                      className="cursor-pointer rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={isCreating || Boolean(livePlanPreview.error)}
                      className="cursor-pointer rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {isCreating ? "Menyimpan..." : "Simpan Rencana"}
                    </button>
                  </div>
                </form>
              </section>
            ) : null}

            {/* Bar filter */}
            <div className="grid gap-2.5 sm:grid-cols-4">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari simbol atau catatan..."
                className="rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm shadow-sm focus:border-emerald-600 focus:outline-none"
              />
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "all" | TradeStatus)
                }
                aria-label="Filter status"
                className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-emerald-600 focus:outline-none"
              >
                <option value="all">Semua Status</option>
                <option value="planned">Rencana</option>
                <option value="executed">Berjalan</option>
                <option value="closed">Selesai</option>
                <option value="cancelled">Batal</option>
              </select>
              <select
                value={outcomeFilter}
                onChange={(e) =>
                  setOutcomeFilter(e.target.value as "all" | TradeOutcome)
                }
                aria-label="Filter hasil"
                className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-emerald-600 focus:outline-none"
              >
                <option value="all">Semua Hasil</option>
                <option value="win">Profit (Win)</option>
                <option value="loss">Minus (Loss)</option>
                <option value="breakeven">BEP</option>
              </select>
              <select
                value={marketFilter}
                onChange={(e) =>
                  setMarketFilter(e.target.value as "all" | TradeMarket)
                }
                aria-label="Filter pasar"
                className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-emerald-600 focus:outline-none"
              >
                <option value="all">Semua Pasar</option>
                <option value="stock">Saham</option>
                <option value="crypto">Crypto</option>
                <option value="forex">Forex</option>
                <option value="commodity">Komoditas</option>
              </select>
            </div>

            {/* Daftar kartu trade */}
            {isLoading ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
                Memuat jurnal trading dari SQLite...
              </div>
            ) : trades.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
                <p className="text-sm font-semibold text-stone-800">
                  Belum ada rencana trading.
                </p>
                <p className="mt-1 text-sm text-stone-500">
                  Klik <strong>+ Buat Rencana Trading</strong> untuk mencatat
                  setup pertamamu lengkap dengan Support, Resistance, dan R:R.
                </p>
              </div>
            ) : (
              <ul className="space-y-3.5">
                {trades.map((trade) => {
                  const statusMeta = STATUS_META[trade.status];
                  const outcomeMeta = trade.outcome
                    ? OUTCOME_META[trade.outcome]
                    : null;
                  const isClosing = closingTradeId === trade.id;

                  return (
                    <li
                      key={trade.id}
                      className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
                    >
                      {/* Baris atas: simbol, badge, tombol aksi */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-base font-bold text-stone-900">
                            {trade.symbol}
                          </span>
                          <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-xs font-medium text-stone-600">
                            {MARKET_LABELS[trade.market]}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                              trade.direction === "long"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-rose-200 bg-rose-50 text-rose-700"
                            }`}
                          >
                            {trade.direction === "long" ? "LONG" : "SHORT"}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          {outcomeMeta ? (
                            <span
                              className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${outcomeMeta.badgeClass}`}
                            >
                              {outcomeMeta.label}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {trade.status === "planned" ? (
                            <button
                              type="button"
                              disabled={!user.emailVerified}
                              onClick={() =>
                                handleQuickStatus(trade.id, "executed")
                              }
                              className="cursor-pointer rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-40"
                            >
                              Eksekusi
                            </button>
                          ) : null}
                          {trade.status !== "cancelled" ? (
                            <button
                              type="button"
                              disabled={!user.emailVerified}
                              onClick={() =>
                                isClosing
                                  ? setClosingTradeId(null)
                                  : openClosePanel(trade)
                              }
                              className="cursor-pointer rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40"
                            >
                              {trade.status === "closed"
                                ? "Edit Hasil"
                                : "Catat Hasil"}
                            </button>
                          ) : null}
                          {trade.status === "planned" ? (
                            <button
                              type="button"
                              disabled={!user.emailVerified}
                              onClick={() =>
                                handleQuickStatus(trade.id, "cancelled")
                              }
                              className="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-stone-500 hover:bg-stone-100 disabled:opacity-40"
                            >
                              Batal
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={!user.emailVerified}
                            onClick={() => handleDeleteTrade(trade.id)}
                            className="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>

                      {/* Grid level teknikal */}
                      <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-stone-50 p-3 text-xs sm:grid-cols-6">
                        <div>
                          <p className="text-stone-500">Support</p>
                          <p className="mt-0.5 font-mono font-semibold text-stone-800">
                            {formatNumber(trade.supportLevel, 4)}
                          </p>
                        </div>
                        <div>
                          <p className="text-stone-500">Resistance</p>
                          <p className="mt-0.5 font-mono font-semibold text-stone-800">
                            {formatNumber(trade.resistanceLevel, 4)}
                          </p>
                        </div>
                        <div>
                          <p className="text-stone-500">Entry</p>
                          <p className="mt-0.5 font-mono font-semibold text-stone-900">
                            {formatNumber(trade.entryPrice, 4)}
                          </p>
                        </div>
                        <div>
                          <p className="text-rose-600">Stop Loss</p>
                          <p className="mt-0.5 font-mono font-semibold text-rose-700">
                            {formatNumber(trade.stopLoss, 4)}
                          </p>
                        </div>
                        <div>
                          <p className="text-emerald-700">Take Profit</p>
                          <p className="mt-0.5 font-mono font-semibold text-emerald-700">
                            {formatNumber(trade.takeProfit, 4)}
                          </p>
                        </div>
                        <div>
                          <p className="text-stone-500">R:R</p>
                          <p className="mt-0.5 font-mono font-bold text-stone-900">
                            1:{trade.riskRewardRatio}
                          </p>
                        </div>
                      </div>

                      {/* Catatan setup */}
                      {trade.setupNotes ? (
                        <p className="mt-3 text-sm text-stone-600">
                          <span className="font-medium text-stone-800">Setup: </span>
                          {trade.setupNotes}
                        </p>
                      ) : null}

                      {/* Ringkasan hasil bila sudah closed */}
                      {trade.status === "closed" ? (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm">
                          <div className="flex flex-wrap items-center gap-4">
                            <span>
                              Exit:{" "}
                              <strong className="font-mono">
                                {formatNumber(trade.exitPrice, 4)}
                              </strong>
                            </span>
                            <span
                              className={`font-mono font-bold ${
                                trade.outcome === "win"
                                  ? "text-emerald-600"
                                  : trade.outcome === "loss"
                                    ? "text-rose-600"
                                    : "text-stone-700"
                              }`}
                            >
                              PnL: {formatSignedPnl(trade.pnlAmount)} (
                              {trade.pnlPercent !== null
                                ? `${trade.pnlPercent > 0 ? "+" : ""}${trade.pnlPercent}%`
                                : "—"}
                              )
                            </span>
                          </div>
                          {trade.reviewNotes ? (
                            <p className="text-xs text-stone-500">
                              Evaluasi: {trade.reviewNotes}
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      {/* Panel inline "Catat Hasil" */}
                      {isClosing ? (
                        <form
                          onSubmit={(e) => handleSaveClose(e, trade.id)}
                          className="mt-4 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4"
                        >
                          <p className="text-xs font-semibold text-stone-800">
                            Catat Hasil Eksekusi ({trade.symbol})
                          </p>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-xs font-medium text-stone-600">
                                Harga Keluar (Exit) *
                              </label>
                              <input
                                type="number"
                                step="any"
                                required
                                value={exitPriceInput}
                                onChange={(e) => setExitPriceInput(e.target.value)}
                                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-mono text-sm focus:border-emerald-600 focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-medium text-stone-600">
                                PnL Bersih Manual (opsional, setelah fee)
                              </label>
                              <input
                                type="number"
                                step="any"
                                value={manualPnlInput}
                                onChange={(e) => setManualPnlInput(e.target.value)}
                                placeholder="Kosongkan untuk hitung otomatis"
                                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-mono text-sm focus:border-emerald-600 focus:outline-none"
                              />
                            </div>
                          </div>

                          {liveClosePreview ? (
                            <p className="text-xs text-stone-700">
                              Preview hasil:{" "}
                              <strong
                                className={
                                  liveClosePreview.outcome === "win"
                                    ? "text-emerald-700"
                                    : liveClosePreview.outcome === "loss"
                                      ? "text-rose-700"
                                      : "text-stone-700"
                                }
                              >
                                {OUTCOME_META[liveClosePreview.outcome].label} (
                                {liveClosePreview.pnlPercent > 0 ? "+" : ""}
                                {liveClosePreview.pnlPercent}%)
                              </strong>
                              {liveClosePreview.pnlAmount !== null
                                ? ` · PnL: ${formatSignedPnl(liveClosePreview.pnlAmount)}`
                                : ""}
                              {liveClosePreview.rMultiple !== null
                                ? ` · ${liveClosePreview.rMultiple > 0 ? "+" : ""}${liveClosePreview.rMultiple}R`
                                : ""}
                            </p>
                          ) : null}

                          <textarea
                            rows={2}
                            value={reviewNotesInput}
                            onChange={(e) => setReviewNotesInput(e.target.value)}
                            placeholder="Evaluasi: apakah disiplin sesuai rencana? Apa pelajaran untuk trade berikutnya?"
                            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm focus:border-emerald-600 focus:outline-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setClosingTradeId(null)}
                              className="cursor-pointer rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
                            >
                              Batal
                            </button>
                            <button
                              type="submit"
                              disabled={isSavingClose}
                              className="cursor-pointer rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                            >
                              {isSavingClose ? "Menyimpan..." : "Simpan Hasil"}
                            </button>
                          </div>
                        </form>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          /* ================================================================= */
          /* TAB 2: REKAPAN PERFORMA                                           */
          /* ================================================================= */
          <div className="space-y-5">
            {/* Statistik detail Win / Loss / Eksekusi */}
            <section className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-stone-500">Profit (Win)</p>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-600">
                  {summary.winCount}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Rata-rata: {formatSignedPnl(summary.avgProfit)}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-stone-500">Minus (Loss)</p>
                <p className="mt-1 font-mono text-2xl font-bold text-rose-600">
                  {summary.lossCount}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Rata-rata: {formatSignedPnl(summary.avgLoss)}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-stone-500">Trade Terbaik</p>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-600">
                  {formatSignedPnl(summary.bestTrade)}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-stone-500">Trade Terburuk</p>
                <p className="mt-1 font-mono text-2xl font-bold text-rose-600">
                  {formatSignedPnl(summary.worstTrade)}
                </p>
              </div>
            </section>

            {/* Kurva ekuitas kumulatif sederhana */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-stone-900">
                Kurva Ekuitas (PnL Kumulatif)
              </h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Perkembangan total PnL dari rencana trading yang sudah ditutup.
              </p>

              {summary.equityCurve.length === 0 ? (
                <p className="mt-6 text-center text-sm text-stone-500">
                  Belum ada posisi yang ditutup untuk membentuk grafik ekuitas.
                </p>
              ) : (
                <div className="mt-5 flex h-44 items-end gap-2 overflow-x-auto pb-2">
                  {summary.equityCurve.map((point) => {
                    const heightPct = Math.max(
                      12,
                      Math.round(
                        (Math.abs(point.cumulativePnl) / maxAbsCumulativePnl) * 100
                      )
                    );
                    const isPositive = point.cumulativePnl >= 0;

                    return (
                      <div
                        key={point.tradeId}
                        className="flex min-w-14 flex-1 flex-col items-center gap-1.5"
                      >
                        <span className="font-mono text-[11px] font-medium text-stone-600">
                          {formatSignedPnl(point.cumulativePnl)}
                        </span>
                        <div className="flex h-28 w-full items-end justify-center">
                          <div
                            title={`${point.symbol}: ${formatSignedPnl(point.pnlAmount)}`}
                            style={{ height: `${heightPct}%` }}
                            className={`w-full max-w-10 rounded-t-lg transition-all ${
                              isPositive ? "bg-emerald-500" : "bg-rose-500"
                            }`}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-stone-500">
                          {point.symbol}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Breakdown per pasar */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-stone-900">
                Rekapan per Jenis Pasar
              </h2>
              {summary.marketBreakdown.length === 0 ? (
                <p className="mt-4 text-sm text-stone-500">
                  Belum ada data breakdown pasar.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-stone-200 text-xs text-stone-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Pasar</th>
                        <th className="py-2 pr-4 font-medium">Ditutup</th>
                        <th className="py-2 pr-4 font-medium">Profit</th>
                        <th className="py-2 pr-4 font-medium">Minus</th>
                        <th className="py-2 font-medium text-right">Total PnL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {summary.marketBreakdown.map((item) => (
                        <tr key={item.market}>
                          <td className="py-2.5 pr-4 font-medium text-stone-900">
                            {MARKET_LABELS[item.market]}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-stone-700">
                            {item.totalClosed}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-emerald-700">
                            {item.winCount}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-rose-700">
                            {item.lossCount}
                          </td>
                          <td
                            className={`py-2.5 text-right font-mono font-semibold ${
                              item.totalPnl > 0
                                ? "text-emerald-600"
                                : item.totalPnl < 0
                                  ? "text-rose-600"
                                  : "text-stone-700"
                            }`}
                          >
                            {formatSignedPnl(item.totalPnl)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
