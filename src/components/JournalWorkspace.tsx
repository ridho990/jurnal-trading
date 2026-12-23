/**
 * Komponen utama ruang kerja Jurnal Trading Saham (`JournalWorkspace`).
 *
 * Fitur utama:
 * - Fokus 100% **Saham** (`IDX` / BEI Indonesia & `US` / NASDAQ-NYSE)
 * - Desain modern responsif untuk **Desktop, Tablet, dan Mobile**:
 *   - Desktop (`lg+`) : Sidebar kiri tetap + top bar + tabel lengkap
 *   - Tablet (`md`)   : Sidebar drawer + layout 2 kolom adaptif + tabel
 *   - Mobile (`< md`) : Header ringkas + bottom navigation bar + daftar kartu sentuh
 * - Integrasi **Chart Harga Saham Gratis TradingView** (`IDX:BBCA`, `NASDAQ:AAPL`, dll.)
 * - Ekspor jurnal ke CSV (`Export CSV`)
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PerformanceAreaChart } from "@/components/PerformanceAreaChart";
import { TradingViewChart } from "@/components/TradingViewChart";
import {
  POPULAR_CHART_PRESETS,
  toTradingViewSymbol,
} from "@/lib/symbol-mapper";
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

/** Jenis menu halaman di sidebar dan bottom navigation mobile. */
type ActiveSection = "dashboard" | "journal" | "chart" | "summary";

/** Metadata judul & breadcrumb untuk tiap bagian dashboard. */
const SECTION_META: Record<
  ActiveSection,
  { breadcrumb: string; title: string; subtitle: string; shortLabel: string }
> = {
  dashboard: {
    breadcrumb: "Ringkasan",
    title: "Ringkasan Trading Saham",
    subtitle: "Pantau performa, eksekusi rencana, dan pergerakan harga saham.",
    shortLabel: "Dashboard",
  },
  journal: {
    breadcrumb: "Rencana & Jurnal",
    title: "Rencana & Jurnal Saham",
    subtitle: "Catat area Support/Resistance, eksekusi, dan evaluasi hasil trade.",
    shortLabel: "Jurnal",
  },
  chart: {
    breadcrumb: "Chart Harga",
    title: "Chart Harga Saham Live",
    subtitle:
      "Analisis candlestick, indikator, dan area Support/Resistance via TradingView.",
    shortLabel: "Chart",
  },
  summary: {
    breadcrumb: "Rekapan Performa",
    title: "Rekapan & Analitik Performa",
    subtitle: "Statistik lengkap hasil trading saham yang sudah ditutup dari SQLite.",
    shortLabel: "Rekapan",
  },
};

/** Label bahasa Indonesia untuk tiap bursa saham. */
const MARKET_LABELS: Record<TradeMarket, string> = {
  idx: "Saham IDX",
  us: "Saham US",
};

/** Warna bar/dot indikator untuk masing-masing bursa saham. */
const MARKET_COLORS: Record<TradeMarket, string> = {
  idx: "bg-teal-600",
  us: "bg-indigo-600",
};

/** Label & gaya badge untuk tiap status rencana trading. */
const STATUS_META: Record<TradeStatus, { label: string; badgeClass: string }> = {
  planned: {
    label: "Rencana",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200/80",
  },
  executed: {
    label: "Berjalan",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200/80",
  },
  closed: {
    label: "Selesai",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  },
  cancelled: {
    label: "Batal",
    badgeClass: "bg-slate-100 text-slate-500 border-slate-200",
  },
};

/** Label & gaya badge untuk hasil akhir (`win`/`loss`/`breakeven`). */
const OUTCOME_META: Record<TradeOutcome, { label: string; badgeClass: string }> = {
  win: {
    label: "Profit",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  },
  loss: {
    label: "Minus",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200/80",
  },
  breakeven: {
    label: "BEP",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

/** Ringkasan awal kosong sebelum respons API `/api/trades/summary` tiba. */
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

/** Mengambil maksimal 2 huruf inisial nama user untuk avatar. */
function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JT";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/** Mengubah string input angka menjadi `number | null`. */
function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

/** Memformat angka harga/PnL dalam format lokal Indonesia. */
function formatNumber(value: number | null, maxDecimals = 2): string {
  if (value === null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

/** Memformat nominal PnL dengan tanda `+` untuk profit. */
function formatSignedPnl(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${formatNumber(value, 2)}`;
}

/** Mengonversi daftar rencana & jurnal saham menjadi file CSV untuk diunduh. */
function downloadTradesCsv(trades: TradeItem[]): void {
  const headers = [
    "KodeSaham",
    "Bursa",
    "Arah",
    "Status",
    "Support",
    "Resistance",
    "Entry",
    "StopLoss",
    "TakeProfit",
    "RR_Ratio",
    "ExitPrice",
    "Outcome",
    "PnL_Amount",
    "PnL_Percent",
    "SetupNotes",
    "ReviewNotes",
  ];
  const escapeCsv = (val: string | number | null) => {
    const str = val === null ? "" : String(val);
    return `"${str.replaceAll('"', '""')}"`;
  };
  const rows = trades.map((t) =>
    [
      t.symbol,
      t.market.toUpperCase(),
      t.direction,
      t.status,
      t.supportLevel,
      t.resistanceLevel,
      t.entryPrice,
      t.stopLoss,
      t.takeProfit,
      t.riskRewardRatio,
      t.exitPrice,
      t.outcome,
      t.pnlAmount,
      t.pnlPercent,
      t.setupNotes,
      t.reviewNotes,
    ]
      .map(escapeCsv)
      .join(",")
  );
  const blob = new Blob([[headers.join(","), ...rows].join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `jurnal-saham-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Komponen utama ruang kerja Jurnal Trading Saham.
 */
export function JournalWorkspace({ initialUser }: JournalWorkspaceProps) {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser>(initialUser);
  const [trades, setTrades] = useState<TradeItem[]>([]);
  const [summary, setSummary] = useState<TradeSummary>(EMPTY_SUMMARY);
  const [activeSection, setActiveSection] = useState<ActiveSection>("dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // State loading & notifikasi
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // State verifikasi email (mode dev preview)
  const [isResending, setIsResending] = useState(false);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);

  // State filter daftar trade saham
  const [statusFilter, setStatusFilter] = useState<"all" | TradeStatus>("all");
  const [outcomeFilter, setOutcomeFilter] = useState<"all" | TradeOutcome>("all");
  const [marketFilter, setMarketFilter] = useState<"all" | TradeMarket>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // State chart TradingView gratis (default saham BBCA / IDX)
  const [chartInputSymbol, setChartInputSymbol] = useState("BBCA");
  const [chartInputMarket, setChartInputMarket] = useState<TradeMarket>("idx");
  const [activeTvSymbol, setActiveTvSymbol] = useState("IDX:BBCA");

  // State modal buat rencana trading saham baru
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [symbol, setSymbol] = useState("");
  const [market, setMarket] = useState<TradeMarket>("idx");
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

  // State modal "Catat Hasil" (closing trade)
  const [closingTradeId, setClosingTradeId] = useState<number | null>(null);
  const [exitPriceInput, setExitPriceInput] = useState("");
  const [manualPnlInput, setManualPnlInput] = useState("");
  const [reviewNotesInput, setReviewNotesInput] = useState("");
  const [isSavingClose, setIsSavingClose] = useState(false);

  /** Live preview rasio Risk:Reward saat user mengetik rencana. */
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

  /** Memuat ulang daftar trades dan rekapan summary dari API secara paralel. */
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
        setErrorMessage(tradesData.error ?? "Gagal memuat jurnal saham.");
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

  function showSuccess(text: string) {
    setSuccessMessage(text);
    window.setTimeout(() => {
      setSuccessMessage((curr) => (curr === text ? null : curr));
    }, 3500);
  }

  /** Membuka Chart Harga Saham TradingView untuk simbol tertentu. */
  function openSymbolInChart(rawSymbol: string, rawMarket: TradeMarket) {
    const tvSymbol = toTradingViewSymbol(rawSymbol, rawMarket);
    setChartInputSymbol(rawSymbol.toUpperCase());
    setChartInputMarket(rawMarket);
    setActiveTvSymbol(tvSymbol);
    setActiveSection("chart");
    setMobileNavOpen(false);
  }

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

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  function resetPlanForm() {
    setSymbol("");
    setMarket("idx");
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
        setErrorMessage(data.error ?? "Gagal menyimpan rencana trading saham.");
        return;
      }

      resetPlanForm();
      setShowPlanModal(false);
      showSuccess("Rencana trading saham berhasil disimpan.");
      await refreshData();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    } finally {
      setIsCreating(false);
    }
  }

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
          ? "Rencana ditandai sedang berjalan."
          : "Rencana dibatalkan."
      );
      await refreshData();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    }
  }

  function openClosePanel(trade: TradeItem) {
    setClosingTradeId(trade.id);
    setExitPriceInput(
      trade.exitPrice !== null ? String(trade.exitPrice) : String(trade.takeProfit)
    );
    setManualPnlInput(trade.pnlAmount !== null ? String(trade.pnlAmount) : "");
    setReviewNotesInput(trade.reviewNotes);
  }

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
      showSuccess("Hasil trading saham berhasil dicatat dan rekapan diperbarui.");
      await refreshData();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    } finally {
      setIsSavingClose(false);
    }
  }

  async function handleDeleteTrade(tradeId: number) {
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/trades/${tradeId}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMessage(data.error ?? "Gagal menghapus data trading.");
        return;
      }
      showSuccess("Data trading saham berhasil dihapus.");
      await refreshData();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    }
  }

  /** Segmen garis vertikal untuk kartu "Performa Bursa" bergaya modern. */
  const marketSegments = useMemo(() => {
    const total = summary.closedCount;
    const totalBars = 36;
    if (total === 0 || summary.marketBreakdown.length === 0) {
      return Array.from({ length: totalBars }, () => "bg-slate-200");
    }
    const colors: string[] = [];
    for (const item of summary.marketBreakdown) {
      const count = Math.max(
        1,
        Math.round((item.totalClosed / total) * totalBars)
      );
      for (let i = 0; i < count && colors.length < totalBars; i++) {
        colors.push(MARKET_COLORS[item.market] ?? "bg-teal-600");
      }
    }
    while (colors.length < totalBars) {
      colors.push("bg-teal-600");
    }
    return colors;
  }, [summary.closedCount, summary.marketBreakdown]);

  const currentMeta = SECTION_META[activeSection];

  /** Item navigasi utama (dipakai sidebar kiri desktop/tablet & bottom bar mobile). */
  const navItems: Array<{
    id: ActiveSection;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "dashboard",
      label: "Dashboard",
      shortLabel: "Dashboard",
      icon: (
        <svg className="h-4 w-4 sm:h-[18px] sm:w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </svg>
      ),
    },
    {
      id: "journal",
      label: "Rencana & Jurnal",
      shortLabel: "Jurnal",
      icon: (
        <svg className="h-4 w-4 sm:h-[18px] sm:w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
          <rect x="9" y="3" width="6" height="4" rx="1" />
          <path d="M9 12h6M9 16h4" />
        </svg>
      ),
    },
    {
      id: "chart",
      label: "Chart Harga",
      shortLabel: "Chart",
      icon: (
        <svg className="h-4 w-4 sm:h-[18px] sm:w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 3v18h18" />
          <path d="M7 15l4-4 3 3 6-6" />
        </svg>
      ),
    },
    {
      id: "summary",
      label: "Rekapan Performa",
      shortLabel: "Rekapan",
      icon: (
        <svg className="h-4 w-4 sm:h-[18px] sm:w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 20V10M12 20V4M6 20v-6" />
        </svg>
      ),
    },
  ];

  /** Merender daftar Rencana & Eksekusi: kartu di mobile, tabel rapi di tablet/desktop. */
  function renderTradesSection() {
    return (
      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Daftar Rencana & Eksekusi Saham
            </h2>
            <p className="text-xs text-slate-500">
              Ketuk kode saham untuk langsung membuka chart TradingView.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | TradeStatus)}
              aria-label="Filter status"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none sm:py-1.5"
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
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none sm:py-1.5"
            >
              <option value="all">Semua Hasil</option>
              <option value="win">Profit</option>
              <option value="loss">Minus</option>
              <option value="breakeven">BEP</option>
            </select>
            <select
              value={marketFilter}
              onChange={(e) => setMarketFilter(e.target.value as "all" | TradeMarket)}
              aria-label="Filter bursa"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none sm:py-1.5"
            >
              <option value="all">Semua Bursa</option>
              <option value="idx">Saham IDX</option>
              <option value="us">Saham US</option>
            </select>
            <button
              type="button"
              disabled={!user.emailVerified}
              onClick={() => setShowPlanModal(true)}
              className="cursor-pointer rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-teal-700 disabled:opacity-50 sm:py-1.5"
            >
              + Rencana Baru
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="p-10 text-center text-sm text-slate-400">
            Memuat data dari SQLite...
          </div>
        ) : trades.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Belum ada rencana trading saham.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Klik <strong>+ Rencana Baru</strong> untuk mencatat saham seperti
              BBCA, BBRI, atau AAPL.
            </p>
          </div>
        ) : (
          <>
            {/* TAMPILAN MOBILE (< md): Kartu sentuh bersih tanpa horizontal scroll */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {trades.map((trade) => {
                const statusMeta = STATUS_META[trade.status];
                const outcomeMeta = trade.outcome
                  ? OUTCOME_META[trade.outcome]
                  : null;

                return (
                  <li key={trade.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openSymbolInChart(trade.symbol, trade.market)}
                        className="cursor-pointer text-left"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-base font-bold text-slate-900">
                            {trade.symbol}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              trade.direction === "long"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-rose-200 bg-rose-50 text-rose-700"
                            }`}
                          >
                            {trade.direction === "long" ? "LONG" : "SHORT"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {MARKET_LABELS[trade.market]} · Ketuk lihat chart
                        </p>
                      </button>

                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 font-mono text-[11px]">
                      <div>
                        <p className="font-sans text-[10px] text-slate-400">
                          Support / Res
                        </p>
                        <p className="mt-0.5 font-semibold text-slate-700">
                          {formatNumber(trade.supportLevel, 2)} /{" "}
                          {formatNumber(trade.resistanceLevel, 2)}
                        </p>
                      </div>
                      <div>
                        <p className="font-sans text-[10px] text-slate-400">
                          Entry
                        </p>
                        <p className="mt-0.5 font-bold text-slate-900">
                          {formatNumber(trade.entryPrice, 2)}
                        </p>
                      </div>
                      <div>
                        <p className="font-sans text-[10px] text-slate-400">R:R</p>
                        <p className="mt-0.5 font-bold text-slate-900">
                          1:{trade.riskRewardRatio}
                        </p>
                      </div>
                      <div>
                        <p className="font-sans text-[10px] text-rose-500">SL</p>
                        <p className="font-semibold text-rose-600">
                          {formatNumber(trade.stopLoss, 2)}
                        </p>
                      </div>
                      <div>
                        <p className="font-sans text-[10px] text-emerald-600">
                          TP
                        </p>
                        <p className="font-semibold text-emerald-700">
                          {formatNumber(trade.takeProfit, 2)}
                        </p>
                      </div>
                      <div>
                        <p className="font-sans text-[10px] text-slate-400">PnL</p>
                        <p
                          className={`font-bold ${
                            trade.outcome === "win"
                              ? "text-emerald-600"
                              : trade.outcome === "loss"
                                ? "text-rose-600"
                                : "text-slate-600"
                          }`}
                        >
                          {trade.status === "closed"
                            ? `${formatSignedPnl(trade.pnlAmount)}${
                                outcomeMeta ? ` (${outcomeMeta.label})` : ""
                              }`
                            : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {trade.status === "planned" ? (
                        <button
                          type="button"
                          disabled={!user.emailVerified}
                          onClick={() => handleQuickStatus(trade.id, "executed")}
                          className="flex-1 cursor-pointer rounded-xl border border-sky-200 bg-sky-50 py-1.5 text-xs font-semibold text-sky-700 disabled:opacity-40"
                        >
                          Eksekusi
                        </button>
                      ) : null}
                      {trade.status !== "cancelled" ? (
                        <button
                          type="button"
                          disabled={!user.emailVerified}
                          onClick={() => openClosePanel(trade)}
                          className="flex-1 cursor-pointer rounded-xl border border-teal-200 bg-teal-50 py-1.5 text-xs font-semibold text-teal-700 disabled:opacity-40"
                        >
                          {trade.status === "closed" ? "Edit Hasil" : "Catat Hasil"}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={!user.emailVerified}
                        onClick={() => handleDeleteTrade(trade.id)}
                        className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                      >
                        Hapus
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* TAMPILAN TABLET & DESKTOP (md+): Tabel bersih */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Kode Saham</th>
                    <th className="px-3 py-3">Arah</th>
                    <th className="px-3 py-3">S / R</th>
                    <th className="px-3 py-3">Entry / SL / TP</th>
                    <th className="px-3 py-3">R:R</th>
                    <th className="px-3 py-3">PnL</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {trades.map((trade) => {
                    const statusMeta = STATUS_META[trade.status];
                    const outcomeMeta = trade.outcome
                      ? OUTCOME_META[trade.outcome]
                      : null;

                    return (
                      <tr
                        key={trade.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() =>
                              openSymbolInChart(trade.symbol, trade.market)
                            }
                            className="group cursor-pointer text-left"
                            title="Lihat chart TradingView"
                          >
                            <p className="font-mono text-sm font-bold text-slate-900 group-hover:text-teal-700">
                              {trade.symbol}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {MARKET_LABELS[trade.market]} · Lihat chart
                            </p>
                          </button>
                        </td>
                        <td className="px-3 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              trade.direction === "long"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-rose-200 bg-rose-50 text-rose-700"
                            }`}
                          >
                            {trade.direction === "long" ? "LONG" : "SHORT"}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 font-mono text-xs text-slate-600">
                          <div>S: {formatNumber(trade.supportLevel, 2)}</div>
                          <div>R: {formatNumber(trade.resistanceLevel, 2)}</div>
                        </td>
                        <td className="px-3 py-3.5 font-mono text-xs">
                          <div className="font-semibold text-slate-900">
                            {formatNumber(trade.entryPrice, 2)}
                          </div>
                          <div className="text-[11px]">
                            <span className="text-rose-600">
                              {formatNumber(trade.stopLoss, 2)}
                            </span>
                            <span className="mx-1 text-slate-300">/</span>
                            <span className="text-emerald-600">
                              {formatNumber(trade.takeProfit, 2)}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 font-mono text-xs font-bold text-slate-800">
                          1:{trade.riskRewardRatio}
                        </td>
                        <td className="px-3 py-3.5 font-mono text-xs font-semibold">
                          {trade.status === "closed" ? (
                            <div>
                              <span
                                className={
                                  trade.outcome === "win"
                                    ? "text-emerald-600"
                                    : trade.outcome === "loss"
                                      ? "text-rose-600"
                                      : "text-slate-600"
                                }
                              >
                                {formatSignedPnl(trade.pnlAmount)}
                              </span>
                              {outcomeMeta ? (
                                <span className="ml-1.5 text-[10px] font-medium text-slate-400">
                                  ({outcomeMeta.label})
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {trade.status === "planned" ? (
                              <button
                                type="button"
                                disabled={!user.emailVerified}
                                onClick={() =>
                                  handleQuickStatus(trade.id, "executed")
                                }
                                className="cursor-pointer rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-40"
                              >
                                Eksekusi
                              </button>
                            ) : null}
                            {trade.status !== "cancelled" ? (
                              <button
                                type="button"
                                disabled={!user.emailVerified}
                                onClick={() => openClosePanel(trade)}
                                className="cursor-pointer rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-100 disabled:opacity-40"
                              >
                                {trade.status === "closed" ? "Edit" : "Hasil"}
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={!user.emailVerified}
                              onClick={() => handleDeleteTrade(trade.id)}
                              className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#f6f9f9]">
      {/* Backdrop sidebar drawer untuk mobile & tablet */}
      {mobileNavOpen ? (
        <div
          className="fixed inset-0 z-20 bg-slate-900/30 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      ) : null}

      {/* ================================================================= */}
      {/* SIDEBAR KIRI (Desktop tetap, Tablet/Mobile sebagai drawer)        */}
      {/* ================================================================= */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-slate-200/80 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0 shadow-xl" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-teal-600 to-sky-600 text-white shadow-sm">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 3v18h18" />
                <path d="M7 15l4-4 3 3 6-6" />
              </svg>
            </span>
            <span className="text-base font-bold tracking-tight text-slate-900">
              Jurnal Saham
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Tutup menu"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden"
          >
            ✕
          </button>
        </div>

        <nav className="flex-1 space-y-6 px-3 py-5">
          <div>
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Menu Utama
            </p>
            <ul className="mt-2 space-y-1">
              {navItems.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                        isActive
                          ? "bg-[#eef2fb] font-semibold text-slate-900"
                          : "font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      }`}
                    >
                      <span
                        className={isActive ? "text-teal-700" : "text-slate-400"}
                      >
                        {item.icon}
                      </span>
                      {item.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Akun & Data
            </p>
            <div className="mt-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-slate-700">Status Email</p>
              <p
                className={`mt-0.5 ${
                  user.emailVerified ? "text-emerald-700" : "text-amber-700"
                }`}
              >
                {user.emailVerified ? "Sudah terverifikasi" : "Belum diverifikasi"}
              </p>
              {!user.emailVerified ? (
                <button
                  type="button"
                  disabled={isResending}
                  onClick={handleResendVerification}
                  className="mt-2 w-full cursor-pointer rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {isResending ? "Membuat..." : "Kirim Ulang Link"}
                </button>
              ) : null}
            </div>
          </div>
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-800 to-teal-700 text-xs font-bold text-white">
                {getUserInitials(user.name)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {user.name}
                </p>
                <p className="truncate text-xs text-slate-400">{user.email}</p>
              </div>
            </div>
            <button
              id="logout-btn"
              type="button"
              onClick={handleLogout}
              title="Keluar"
              className="cursor-pointer rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-rose-600"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </aside>

      {/* ================================================================= */}
      {/* KONTEN UTAMA                                                      */}
      {/* ================================================================= */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar responsif */}
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:h-16 sm:px-6 lg:px-7">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu"
              className="cursor-pointer rounded-lg border border-slate-200 p-2 text-slate-600 lg:hidden"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12h18M3 6h18M3 18h18" />
              </svg>
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span className="hidden sm:inline">Dashboard</span>
              <span className="hidden sm:inline">›</span>
              <span className="font-semibold text-slate-800">
                {currentMeta.breadcrumb}
              </span>
            </div>
          </div>

          <div className="hidden max-w-sm flex-1 md:block">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode saham atau catatan setup..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => downloadTradesCsv(trades)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-teal-700 sm:px-3.5 sm:py-2"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span className="hidden sm:inline">Export CSV</span>
            <span className="sm:hidden">CSV</span>
          </button>
        </header>

        {/* Isi halaman (dengan padding bawah ekstra di mobile agar tidak tertutup bottom nav) */}
        <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5 pb-24 sm:space-y-6 sm:px-6 sm:py-6 md:pb-8 lg:px-7">
          {/* Search input khusus mobile */}
          <div className="md:hidden">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode saham atau catatan setup..."
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          {/* Banner verifikasi email */}
          {!user.emailVerified ? (
            <section className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center">
              <div>
                <p className="font-semibold">
                  Email belum diverifikasi ({user.email})
                </p>
                <p className="text-xs text-amber-800/80">
                  Verifikasi email diperlukan agar backend mengizinkan tambah/edit/hapus rencana (HTTP 403).
                </p>
              </div>
              {devVerifyUrl ? (
                <Link
                  href={devVerifyUrl}
                  className="shrink-0 rounded-xl bg-emerald-600 px-4 py-2 text-center text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Verifikasi Sekarang
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={isResending}
                  onClick={handleResendVerification}
                  className="shrink-0 cursor-pointer rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {isResending ? "Membuat..." : "Kirim Ulang Link"}
                </button>
              )}
            </section>
          ) : null}

          {errorMessage ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {errorMessage}
            </div>
          ) : null}
          {successMessage ? (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {successMessage}
            </div>
          ) : null}

          {/* Header section */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {currentMeta.title}
              </h1>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                {currentMeta.subtitle}
              </p>
            </div>
            <button
              type="button"
              disabled={!user.emailVerified}
              onClick={() => setShowPlanModal(true)}
              className="w-full cursor-pointer rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-700 disabled:opacity-50 sm:w-auto"
            >
              + Buat Rencana
            </button>
          </div>

          {/* =============================================================== */}
          {/* VIEW 1: DASHBOARD UTAMA                                         */}
          {/* =============================================================== */}
          {activeSection === "dashboard" ? (
            <div className="space-y-5 sm:space-y-6">
              {/* 3 Kartu KPI Pastel (1 col mobile, 2/3 col tablet, 3 col desktop) */}
              <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
                <div className="rounded-2xl border border-indigo-100 bg-[#edf2fb] p-4 sm:p-5">
                  <div className="flex items-start justify-between">
                    <p className="text-sm font-medium text-slate-700">Total PnL</p>
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <line x1="12" y1="1" x2="12" y2="23" />
                        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                      </svg>
                    </span>
                  </div>
                  <p
                    className={`mt-3 font-mono text-2xl font-bold tracking-tight sm:mt-4 sm:text-3xl ${
                      summary.totalPnl < 0 ? "text-rose-600" : "text-slate-900"
                    }`}
                  >
                    {formatSignedPnl(summary.totalPnl)}
                  </p>
                  <p className="mt-1.5 text-xs font-medium text-teal-700">
                    Profit Factor:{" "}
                    {summary.profitFactor !== null ? summary.profitFactor : "—"} ·{" "}
                    {summary.closedCount} trade ditutup
                  </p>
                </div>

                <div className="rounded-2xl border border-teal-100 bg-[#e2f3ef] p-4 sm:p-5">
                  <div className="flex items-start justify-between">
                    <p className="text-sm font-medium text-slate-700">Win Rate</p>
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-teal-600 shadow-sm">
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                        <polyline points="22 4 12 14.01 9 11.01" />
                      </svg>
                    </span>
                  </div>
                  <p className="mt-3 font-mono text-2xl font-bold tracking-tight text-slate-900 sm:mt-4 sm:text-3xl">
                    {summary.winRate}%
                  </p>
                  <p className="mt-1.5 text-xs font-medium text-teal-700">
                    {summary.winCount} Profit · {summary.lossCount} Minus ·{" "}
                    {summary.breakevenCount} BEP
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-[#eceff8] p-4 sm:col-span-2 sm:p-5 lg:col-span-1">
                  <div className="flex items-start justify-between">
                    <p className="text-sm font-medium text-slate-700">
                      Rencana Aktif
                    </p>
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-indigo-700 shadow-sm">
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path d="M3 3v18h18" />
                        <path d="M7 15l4-4 3 3 6-6" />
                      </svg>
                    </span>
                  </div>
                  <p className="mt-3 font-mono text-2xl font-bold tracking-tight text-slate-900 sm:mt-4 sm:text-3xl">
                    {summary.plannedCount + summary.executedCount}
                  </p>
                  <p className="mt-1.5 text-xs font-medium text-indigo-700">
                    R:R Rata-rata 1:{summary.avgPlannedRR} · Total{" "}
                    {summary.totalPlans} rencana
                  </p>
                </div>
              </section>

              {/* Baris Analitik 2 Kolom */}
              <section className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-3">
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 lg:col-span-2">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Analitik Performa
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-teal-600" />
                          PnL Kumulatif
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-indigo-600" />
                          PnL per Trade
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection("chart")}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Buka Chart →
                    </button>
                  </div>

                  <PerformanceAreaChart points={summary.equityCurve} />
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900">
                      Performa Bursa
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveSection("summary")}
                      className="cursor-pointer rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
                    >
                      Detail
                    </button>
                  </div>

                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-bold text-slate-900">
                      {summary.closedCount}
                    </span>
                    <span className="text-xs font-medium text-teal-600">
                      trade saham selesai
                    </span>
                  </div>

                  <div className="mt-3 flex h-7 items-center gap-[2px] overflow-hidden rounded-lg">
                    {marketSegments.map((colorClass, index) => (
                      <span
                        key={index}
                        className={`h-full flex-1 rounded-[2px] ${colorClass}`}
                      />
                    ))}
                  </div>

                  <ul className="mt-5 divide-y divide-slate-100">
                    {summary.marketBreakdown.length === 0 ? (
                      <li className="py-3 text-xs text-slate-400">
                        Belum ada data bursa saham yang ditutup.
                      </li>
                    ) : (
                      summary.marketBreakdown.map((item) => (
                        <li
                          key={item.market}
                          className="flex items-center justify-between py-2.5 text-sm"
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`h-2.5 w-2.5 rounded-sm ${
                                MARKET_COLORS[item.market] ?? "bg-teal-600"
                              }`}
                            />
                            <div>
                              <p className="text-xs font-semibold text-slate-800">
                                {MARKET_LABELS[item.market] ?? item.market}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {item.totalClosed} trade ({item.winCount}W /{" "}
                                {item.lossCount}L)
                              </p>
                            </div>
                          </div>
                          <span
                            className={`font-mono text-xs font-bold ${
                              item.totalPnl > 0
                                ? "text-emerald-600"
                                : item.totalPnl < 0
                                  ? "text-rose-600"
                                  : "text-slate-600"
                            }`}
                          >
                            {formatSignedPnl(item.totalPnl)}
                          </span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </section>

              {renderTradesSection()}
            </div>
          ) : null}

          {/* VIEW 2: RENCANA & JURNAL */}
          {activeSection === "journal" ? renderTradesSection() : null}

          {/* VIEW 3: CHART HARGA SAHAM GRATIS (TRADINGVIEW) */}
          {activeSection === "chart" ? (
            <div className="space-y-4">
              <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setActiveTvSymbol(
                        toTradingViewSymbol(chartInputSymbol, chartInputMarket)
                      );
                    }}
                    className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center"
                  >
                    <input
                      type="text"
                      value={chartInputSymbol}
                      onChange={(e) => setChartInputSymbol(e.target.value)}
                      placeholder="Contoh: BBCA, BBRI, NASDAQ:AAPL"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-sm uppercase focus:border-teal-600 focus:bg-white focus:outline-none sm:w-52"
                    />
                    <select
                      value={chartInputMarket}
                      onChange={(e) =>
                        setChartInputMarket(e.target.value as TradeMarket)
                      }
                      aria-label="Pilih bursa saham"
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="idx">Saham Indonesia (IDX)</option>
                      <option value="us">Saham US (NASDAQ/NYSE)</option>
                    </select>
                    <button
                      type="submit"
                      className="cursor-pointer rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
                    >
                      Muat Chart
                    </button>
                  </form>

                  <button
                    type="button"
                    disabled={!user.emailVerified}
                    onClick={() => {
                      setSymbol(chartInputSymbol.toUpperCase());
                      setMarket(chartInputMarket);
                      setShowPlanModal(true);
                    }}
                    className="cursor-pointer rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                  >
                    + Buat Rencana untuk {chartInputSymbol.toUpperCase() || "Saham"}
                  </button>
                </div>

                {/* Preset saham populer (horizontal scroll di mobile) */}
                <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                  <span className="shrink-0 text-xs text-slate-400">Populer:</span>
                  {POPULAR_CHART_PRESETS.map((preset) => {
                    const isSelected =
                      activeTvSymbol === preset.tradingViewSymbol;
                    return (
                      <button
                        key={preset.tradingViewSymbol}
                        type="button"
                        onClick={() => {
                          setChartInputSymbol(preset.symbol);
                          setChartInputMarket(preset.market);
                          setActiveTvSymbol(preset.tradingViewSymbol);
                        }}
                        className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          isSelected
                            ? "border-teal-600 bg-teal-600 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              <TradingViewChart
                tradingViewSymbol={activeTvSymbol}
                heightClassName="h-[400px] sm:h-[480px] lg:h-[560px]"
              />
            </div>
          ) : null}

          {/* VIEW 4: REKAPAN PERFORMA DETAIL */}
          {activeSection === "summary" ? (
            <div className="space-y-5">
              <section className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
                <div className="rounded-2xl border border-emerald-100 bg-[#e2f3ef] p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-600">Profit (Win)</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-emerald-700">
                    {summary.winCount}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600 sm:text-xs">
                    Rata-rata: {formatSignedPnl(summary.avgProfit)}
                  </p>
                </div>
                <div className="rounded-2xl border border-rose-100 bg-rose-50/70 p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-600">Minus (Loss)</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-rose-600">
                    {summary.lossCount}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600 sm:text-xs">
                    Rata-rata: {formatSignedPnl(summary.avgLoss)}
                  </p>
                </div>
                <div className="rounded-2xl border border-indigo-100 bg-[#edf2fb] p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-600">Trade Terbaik</p>
                  <p className="mt-2 font-mono text-xl font-bold text-emerald-700 sm:text-2xl">
                    {formatSignedPnl(summary.bestTrade)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-[#eceff8] p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-600">Trade Terburuk</p>
                  <p className="mt-2 font-mono text-xl font-bold text-rose-600 sm:text-2xl">
                    {formatSignedPnl(summary.worstTrade)}
                  </p>
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                <h2 className="mb-3 text-base font-bold text-slate-900">
                  Kurva Ekuitas Kumulatif
                </h2>
                <PerformanceAreaChart points={summary.equityCurve} />
              </section>
            </div>
          ) : null}
        </main>
      </div>

      {/* ================================================================= */}
      {/* BOTTOM NAVIGATION BAR KHUSUS MOBILE (< md)                        */}
      {/* ================================================================= */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-4">
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`flex cursor-pointer flex-col items-center gap-1 py-2.5 text-[10px] font-semibold transition-colors ${
                  isActive ? "text-teal-700" : "text-slate-400"
                }`}
              >
                {item.icon}
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ================================================================= */}
      {/* MODAL BUAT RENCANA SAHAM (Bottom sheet di mobile)                 */}
      {/* ================================================================= */}
      {showPlanModal ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
          <section className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 pb-8 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Rencana Trading Saham
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Support, Resistance, Entry, SL, TP — rasio R:R dihitung otomatis.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreatePlan} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Kode Saham *
                  </label>
                  <input
                    type="text"
                    required
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                    placeholder="BBCA / BBRI / AAPL"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Bursa Saham
                  </label>
                  <select
                    value={market}
                    onChange={(e) => setMarket(e.target.value as TradeMarket)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  >
                    <option value="idx">Saham IDX (BEI)</option>
                    <option value="us">Saham US (NASDAQ/NYSE)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Arah
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-300 p-1">
                    <button
                      type="button"
                      onClick={() => setDirection("long")}
                      className={`cursor-pointer rounded-lg py-1 text-xs font-semibold ${
                        direction === "long"
                          ? "bg-teal-600 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      LONG
                    </button>
                    <button
                      type="button"
                      onClick={() => setDirection("short")}
                      className={`cursor-pointer rounded-lg py-1 text-xs font-semibold ${
                        direction === "short"
                          ? "bg-rose-600 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      SHORT
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Support (opsional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={supportLevel}
                    onChange={(e) => setSupportLevel(e.target.value)}
                    placeholder="9200"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Resistance (opsional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={resistanceLevel}
                    onChange={(e) => setResistanceLevel(e.target.value)}
                    placeholder="10500"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Entry *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={entryPrice}
                    onChange={(e) => setEntryPrice(e.target.value)}
                    placeholder="9500"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-rose-600">
                    Stop Loss *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={stopLoss}
                    onChange={(e) => setStopLoss(e.target.value)}
                    placeholder={direction === "long" ? "9200" : "9800"}
                    className="w-full rounded-xl border border-rose-200 px-3 py-2 font-mono text-sm focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-emerald-700">
                    Take Profit *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={takeProfit}
                    onChange={(e) => setTakeProfit(e.target.value)}
                    placeholder={direction === "long" ? "10400" : "8800"}
                    className="w-full rounded-xl border border-emerald-200 px-3 py-2 font-mono text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              {livePlanPreview.error ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
                  {livePlanPreview.error}
                </p>
              ) : livePlanPreview.ratio !== null ? (
                <div className="flex flex-wrap gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-xs text-teal-900">
                  <span>
                    R:R:{" "}
                    <strong className="font-mono">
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Nominal Risiko / 1R (opsional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={riskAmount}
                    onChange={(e) => setRiskAmount(e.target.value)}
                    placeholder="100000"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Jumlah Lembar / Lot (opsional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={positionSize}
                    onChange={(e) => setPositionSize(e.target.value)}
                    placeholder="1000"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Catatan Setup
                </label>
                <textarea
                  rows={2}
                  value={setupNotes}
                  onChange={(e) => setSetupNotes(e.target.value)}
                  placeholder="Alasan teknikal masuk saham ini..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPlanModal(false)}
                  className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isCreating || Boolean(livePlanPreview.error)}
                  className="cursor-pointer rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {isCreating ? "Menyimpan..." : "Simpan Rencana"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {/* ================================================================= */}
      {/* MODAL CATAT HASIL EKSEKUSI (Bottom sheet di mobile)               */}
      {/* ================================================================= */}
      {closingTrade ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
          <section className="w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-5 pb-8 shadow-xl sm:rounded-2xl sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">
              Catat Hasil — {closingTrade.symbol}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Entry {formatNumber(closingTrade.entryPrice, 4)} · SL{" "}
              {formatNumber(closingTrade.stopLoss, 4)} · TP{" "}
              {formatNumber(closingTrade.takeProfit, 4)}
            </p>

            <form
              onSubmit={(e) => handleSaveClose(e, closingTrade.id)}
              className="mt-4 space-y-3.5"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Harga Keluar (Exit) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={exitPriceInput}
                  onChange={(e) => setExitPriceInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  PnL Bersih Manual (opsional, setelah fee broker)
                </label>
                <input
                  type="number"
                  step="any"
                  value={manualPnlInput}
                  onChange={(e) => setManualPnlInput(e.target.value)}
                  placeholder="Kosongkan untuk hitung otomatis"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              {liveClosePreview ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
                  Hasil:{" "}
                  <strong
                    className={
                      liveClosePreview.outcome === "win"
                        ? "text-emerald-700"
                        : liveClosePreview.outcome === "loss"
                          ? "text-rose-600"
                          : "text-slate-700"
                    }
                  >
                    {OUTCOME_META[liveClosePreview.outcome].label} (
                    {liveClosePreview.pnlPercent > 0 ? "+" : ""}
                    {liveClosePreview.pnlPercent}%)
                  </strong>
                  {liveClosePreview.pnlAmount !== null
                    ? ` · ${formatSignedPnl(liveClosePreview.pnlAmount)}`
                    : ""}
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Catatan Evaluasi
                </label>
                <textarea
                  rows={2}
                  value={reviewNotesInput}
                  onChange={(e) => setReviewNotesInput(e.target.value)}
                  placeholder="Pelajaran dari eksekusi saham ini..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClosingTradeId(null)}
                  className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingClose}
                  className="cursor-pointer rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
                >
                  {isSavingClose ? "Menyimpan..." : "Simpan Hasil"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}
