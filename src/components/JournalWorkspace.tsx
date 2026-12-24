/**
 * Komponen utama ruang kerja Jurnal Trading Saham (`JournalWorkspace`).
 *
 * Mengusung desain **Midnight Obsidian** modern dengan:
 * - Toggle **Dark Mode / Light Mode** di bagian bawah sidebar (default Dark Mode)
 * - Sidebar kiri dengan kartu profil trader & pill navigasi aktif bercahaya cyan
 * - **Dashboard**: 4 kartu KPI ambient glow, Recharts Equity Curve, panel Ringkasan
 *   Evaluasi (Coach), dan tabel Recent Trades
 * - **Performa**: Equity Bar Chart, PnL Kumulatif Line Chart, Tren Win Rate, & Calendar Heatmap
 * - **Trades**: Filter lengkap, tabel responsif (desktop/tablet) & kartu sentuh (mobile)
 * - **Chart Harga**: Widget gratis TradingView khusus saham (IDX & US) tersinkron tema
 * - **Pengaturan**: Status verifikasi email, tema, ekspor CSV, dan logout
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  CandlestickChart,
  ChevronRight,
  Download,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { JournalCoachPanel } from "@/components/JournalCoachPanel";
import { PerformanceAreaChart } from "@/components/PerformanceAreaChart";
import {
  CalendarHeatmap,
  EquityBarChart,
  TradePnlLineChart,
  WinRateTrendChart,
} from "@/components/PerformanceCharts";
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

/** Daftar bagian halaman yang dapat diakses dari sidebar & navigasi mobile. */
type ActiveSection = "dashboard" | "performance" | "trades" | "chart" | "settings";

/** Label bursa saham dalam bahasa Indonesia. */
const MARKET_LABELS: Record<TradeMarket, string> = {
  idx: "Saham IDX",
  us: "Saham US",
};

/** Metadata tampilan untuk tiap status rencana trading. */
const STATUS_META: Record<TradeStatus, { label: string; className: string }> = {
  planned: {
    label: "Rencana",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  },
  executed: {
    label: "Berjalan",
    className: "border-sky-500/30 bg-sky-500/10 text-sky-400",
  },
  closed: {
    label: "Selesai",
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
  },
  cancelled: {
    label: "Batal",
    className: "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]",
  },
};

/** Metadata tampilan untuk tiap hasil akhir trade (`win`/`loss`/`breakeven`). */
const OUTCOME_META: Record<TradeOutcome, { label: string; className: string }> = {
  win: { label: "Profit", className: "text-emerald-400" },
  loss: { label: "Minus", className: "text-rose-400" },
  breakeven: { label: "BEP", className: "text-[var(--text-secondary)]" },
};

/** Nilai awal kosong sebelum respons API `/api/trades/summary` selesai dimuat. */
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
  if (parts.length === 0) return "TR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/** Mengubah string angka form menjadi `number | null`. */
function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

/** Memformat angka harga/PnL sesuai format Indonesia. */
function formatNumber(value: number | null, maxDecimals = 2): string {
  if (value === null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

/** Memformat nominal PnL dengan tanda `+` untuk angka positif. */
function formatSignedPnl(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${formatNumber(value, 2)}`;
}

/** Mengambil tanggal hari ini dalam format lokal Indonesia. */
function formatTodayLabel(): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date());
  } catch {
    return "";
  }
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

  // Tema Dark/Light (default Dark Mode sesuai referensi)
  const [isDark, setIsDark] = useState(true);

  // State loading & notifikasi
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // State verifikasi email (mode dev preview)
  const [isResending, setIsResending] = useState(false);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);

  // State filter daftar trades
  const [statusFilter, setStatusFilter] = useState<"all" | TradeStatus>("all");
  const [outcomeFilter, setOutcomeFilter] = useState<"all" | TradeOutcome>("all");
  const [marketFilter, setMarketFilter] = useState<"all" | TradeMarket>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // State Chart Harga TradingView (khusus saham IDX & US)
  const [chartInputSymbol, setChartInputSymbol] = useState("BBCA");
  const [chartInputMarket, setChartInputMarket] = useState<TradeMarket>("idx");
  const [activeTvSymbol, setActiveTvSymbol] = useState("IDX:BBCA");

  // State modal buat rencana saham baru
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

  /** Sinkronkan state tema awal dari `localStorage` / class HTML saat mount. */
  useEffect(() => {
    const isLightActive = document.documentElement.classList.contains("light");
    setIsDark(!isLightActive);
  }, []);

  /**
   * Mengganti tema antara Dark Mode dan Light Mode sekaligus menyimpannya
   * di `localStorage`.
   */
  function toggleTheme() {
    const nextIsDark = !isDark;
    setIsDark(nextIsDark);
    document.documentElement.classList.toggle("light", !nextIsDark);
    try {
      localStorage.setItem("jurnal_saham_theme", nextIsDark ? "dark" : "light");
    } catch {
      // Abaikan jika browser memblokir localStorage.
    }
  }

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

  /** Nilai ekspektasi rata-rata per trade tertutup (totalPnL / closedCount). */
  const expectancy = useMemo(() => {
    if (summary.closedCount === 0) return null;
    return Math.round((summary.totalPnl / summary.closedCount) * 100) / 100;
  }, [summary.closedCount, summary.totalPnl]);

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
        // Biarkan initialUser tetap dipakai jika sync gagal.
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

  const firstName = user.name.trim().split(/\s+/)[0] || "Trader";
  const todayLabel = formatTodayLabel();

  /** Daftar menu sidebar dan bottom navigation bar mobile. */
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
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: "performance",
      label: "Performa",
      shortLabel: "Performa",
      icon: <BarChart3 className="h-4 w-4" />,
    },
    {
      id: "trades",
      label: "Trades",
      shortLabel: "Trades",
      icon: <ArrowLeftRight className="h-4 w-4" />,
    },
    {
      id: "chart",
      label: "Chart Harga",
      shortLabel: "Chart",
      icon: <CandlestickChart className="h-4 w-4" />,
    },
    {
      id: "settings",
      label: "Pengaturan",
      shortLabel: "Akun",
      icon: <Settings className="h-4 w-4" />,
    },
  ];

  /** Komponen tabel & kartu responsif untuk daftar trades. */
  function renderTradesTable(options?: { compact?: boolean }) {
    const isCompact = options?.compact ?? false;
    const rows = isCompact ? trades.slice(0, 5) : trades;

    return (
      <section className="obsidian-card overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)] sm:text-base">
              {isCompact ? "Recent Trades" : "Daftar Rencana & Eksekusi"}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {isCompact
                ? "Aktivitas trading saham terbaru"
                : "Klik kode saham untuk langsung membuka chart TradingView."}
            </p>
          </div>

          {isCompact ? (
            <button
              type="button"
              onClick={() => setActiveSection("trades")}
              className="inline-flex cursor-pointer items-center gap-1 self-start text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-cyan-400 sm:self-auto"
            >
              Lihat semua
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <div className="relative col-span-2 sm:w-48">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kode..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-cyan-500/60 focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "all" | TradeStatus)
                }
                aria-label="Filter status"
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-secondary)] focus:border-cyan-500/60 focus:outline-none"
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
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-secondary)] focus:border-cyan-500/60 focus:outline-none"
              >
                <option value="all">Semua Hasil</option>
                <option value="win">Profit</option>
                <option value="loss">Minus</option>
                <option value="breakeven">BEP</option>
              </select>
              <select
                value={marketFilter}
                onChange={(e) =>
                  setMarketFilter(e.target.value as "all" | TradeMarket)
                }
                aria-label="Filter bursa"
                className="col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-secondary)] focus:border-cyan-500/60 focus:outline-none sm:col-span-1"
              >
                <option value="all">Semua Bursa</option>
                <option value="idx">Saham IDX</option>
                <option value="us">Saham US</option>
              </select>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="p-10 text-center text-sm text-[var(--text-muted)]">
            Memuat data trading...
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Belum ada rencana trading saham.
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Klik <strong>+ Rencana</strong> untuk mencatat setup seperti BBCA,
              BMRI, atau AAPL.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile (< md): daftar kartu bersih */}
            <ul className="divide-y divide-[var(--border-subtle)] md:hidden">
              {rows.map((trade) => {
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
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-base font-bold text-[var(--text-primary)]">
                            {trade.symbol}
                          </span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              trade.direction === "long"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : "bg-rose-500/15 text-rose-400"
                            }`}
                          >
                            {trade.direction === "long" ? "LONG" : "SHORT"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {MARKET_LABELS[trade.market]} · Lihat chart
                        </p>
                      </button>

                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 font-mono text-[11px] tabular-nums">
                      <div>
                        <p className="font-sans text-[10px] text-[var(--text-muted)]">
                          Entry
                        </p>
                        <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                          {formatNumber(trade.entryPrice, 2)}
                        </p>
                      </div>
                      <div>
                        <p className="font-sans text-[10px] text-[var(--text-muted)]">
                          R:R
                        </p>
                        <p className="mt-0.5 font-semibold text-cyan-400">
                          1:{trade.riskRewardRatio}
                        </p>
                      </div>
                      <div>
                        <p className="font-sans text-[10px] text-[var(--text-muted)]">
                          PnL
                        </p>
                        <p
                          className={`mt-0.5 font-bold ${
                            outcomeMeta
                              ? outcomeMeta.className
                              : "text-[var(--text-muted)]"
                          }`}
                        >
                          {trade.status === "closed"
                            ? formatSignedPnl(trade.pnlAmount)
                            : "—"}
                        </p>
                      </div>
                      <div>
                        <p className="font-sans text-[10px] text-[var(--text-muted)]">
                          Support / Res
                        </p>
                        <p className="mt-0.5 text-[var(--text-secondary)]">
                          {formatNumber(trade.supportLevel, 0)} /{" "}
                          {formatNumber(trade.resistanceLevel, 0)}
                        </p>
                      </div>
                      <div>
                        <p className="font-sans text-[10px] text-rose-400">SL</p>
                        <p className="mt-0.5 text-rose-400">
                          {formatNumber(trade.stopLoss, 2)}
                        </p>
                      </div>
                      <div>
                        <p className="font-sans text-[10px] text-emerald-400">
                          TP
                        </p>
                        <p className="mt-0.5 text-emerald-400">
                          {formatNumber(trade.takeProfit, 2)}
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      {trade.status === "planned" ? (
                        <button
                          type="button"
                          disabled={!user.emailVerified}
                          onClick={() => handleQuickStatus(trade.id, "executed")}
                          className="flex-1 cursor-pointer rounded-xl border border-sky-500/30 bg-sky-500/10 py-1.5 text-xs font-semibold text-sky-400 disabled:opacity-40"
                        >
                          Eksekusi
                        </button>
                      ) : null}
                      {trade.status !== "cancelled" ? (
                        <button
                          type="button"
                          disabled={!user.emailVerified}
                          onClick={() => openClosePanel(trade)}
                          className="flex-1 cursor-pointer rounded-xl border border-cyan-500/30 bg-cyan-500/10 py-1.5 text-xs font-semibold text-cyan-400 disabled:opacity-40"
                        >
                          {trade.status === "closed" ? "Edit Hasil" : "Catat Hasil"}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={!user.emailVerified}
                        onClick={() => handleDeleteTrade(trade.id)}
                        className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/10 disabled:opacity-40"
                      >
                        Hapus
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Tablet & Desktop (md+): tabel sleek */}
            <div className="hidden overflow-x-auto md:block">
              <table
                className={`w-full text-left text-xs ${
                  isCompact ? "min-w-0" : "min-w-[660px]"
                }`}
              >
                <thead className="border-b border-[var(--border-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="px-5 py-3">Simbol</th>
                    {!isCompact ? <th className="px-3 py-3">Arah</th> : null}
                    <th className="px-3 py-3">Entry → Exit</th>
                    {!isCompact ? <th className="px-3 py-3">SL / TP</th> : null}
                    <th className="px-3 py-3">R:R</th>
                    <th className="px-3 py-3">PnL</th>
                    <th className={isCompact ? "px-5 py-3 text-right" : "px-3 py-3"}>
                      Status
                    </th>
                    {!isCompact ? (
                      <th className="px-5 py-3 text-right">Aksi</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {rows.map((trade) => {
                    const statusMeta = STATUS_META[trade.status];
                    const outcomeMeta = trade.outcome
                      ? OUTCOME_META[trade.outcome]
                      : null;

                    return (
                      <tr
                        key={trade.id}
                        className="transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() =>
                              openSymbolInChart(trade.symbol, trade.market)
                            }
                            className="group cursor-pointer text-left"
                          >
                            <p className="font-mono text-sm font-bold text-[var(--text-primary)] group-hover:text-cyan-400">
                              {trade.symbol}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {MARKET_LABELS[trade.market]}
                            </p>
                          </button>
                        </td>
                        {!isCompact ? (
                          <td className="px-3 py-3.5">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                trade.direction === "long"
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : "bg-rose-500/15 text-rose-400"
                              }`}
                            >
                              {trade.direction === "long" ? "Long" : "Short"}
                            </span>
                          </td>
                        ) : null}
                        <td className="px-3 py-3.5 font-mono tabular-nums text-[var(--text-secondary)]">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {formatNumber(trade.entryPrice, 2)}
                          </span>
                          {trade.exitPrice !== null ? (
                            <>
                              <span className="mx-1.5 text-[var(--text-muted)]">
                                →
                              </span>
                              <span>{formatNumber(trade.exitPrice, 2)}</span>
                            </>
                          ) : null}
                        </td>
                        {!isCompact ? (
                          <td className="px-3 py-3.5 font-mono tabular-nums">
                            <span className="text-rose-400">
                              {formatNumber(trade.stopLoss, 0)}
                            </span>
                            <span className="mx-1 text-[var(--text-muted)]">/</span>
                            <span className="text-emerald-400">
                              {formatNumber(trade.takeProfit, 0)}
                            </span>
                          </td>
                        ) : null}
                        <td className="px-3 py-3.5 font-mono font-semibold text-cyan-400 tabular-nums">
                          1:{trade.riskRewardRatio}
                        </td>
                        <td
                          className={`px-3 py-3.5 font-mono font-bold tabular-nums ${
                            outcomeMeta
                              ? outcomeMeta.className
                              : "text-[var(--text-muted)]"
                          }`}
                        >
                          {trade.status === "closed" ? (
                            <span>
                              {formatSignedPnl(trade.pnlAmount)}
                              {!isCompact && outcomeMeta ? (
                                <span className="ml-1.5 font-sans text-[11px] font-medium opacity-80">
                                  {outcomeMeta.label}
                                </span>
                              ) : null}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td
                          className={
                            isCompact ? "px-5 py-3.5 text-right" : "px-3 py-3.5"
                          }
                        >
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.className}`}
                          >
                            {statusMeta.label}
                          </span>
                        </td>
                        {!isCompact ? (
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            {trade.status === "planned" ? (
                              <button
                                type="button"
                                disabled={!user.emailVerified}
                                onClick={() =>
                                  handleQuickStatus(trade.id, "executed")
                                }
                                className="mr-1 cursor-pointer rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-400 hover:bg-sky-500/20 disabled:opacity-40"
                              >
                                Eksekusi
                              </button>
                            ) : null}
                            {trade.status !== "cancelled" ? (
                              <button
                                type="button"
                                disabled={!user.emailVerified}
                                onClick={() => openClosePanel(trade)}
                                className="mr-1 cursor-pointer rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-400 hover:bg-cyan-500/20 disabled:opacity-40"
                              >
                                {trade.status === "closed" ? "Edit" : "Hasil"}
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={!user.emailVerified}
                              onClick={() => handleDeleteTrade(trade.id)}
                              className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium text-rose-400 hover:bg-rose-500/10 disabled:opacity-40"
                            >
                              Hapus
                            </button>
                          </td>
                        ) : null}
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
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Backdrop drawer sidebar untuk mobile & tablet */}
      {mobileNavOpen ? (
        <div
          className="fixed inset-0 z-20 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      ) : null}

      {/* ================================================================= */}
      {/* SIDEBAR KIRI OBSIDIAN (Profil di atas, nav pill glow, Dark toggle)*/}
      {/* ================================================================= */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-4 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        }`}
      >
        <div className="space-y-6">
          {/* Close button khusus mobile */}
          <div className="flex items-center justify-between lg:hidden">
            <span className="text-sm font-bold tracking-tight">Jurnal Saham</span>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              aria-label="Tutup menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Kartu Profil Trader (mengikuti posisi atas di referensi) */}
          <div className="obsidian-card flex items-center gap-3 rounded-2xl p-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-indigo-500 text-xs font-bold text-slate-950">
              {getUserInitials(user.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {user.name}
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span className="truncate text-[11px] text-[var(--text-muted)]">
                  {user.email.split("@")[0]}
                </span>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    user.emailVerified
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-amber-500/15 text-amber-400"
                  }`}
                >
                  {user.emailVerified ? "Verified" : "Unverified"}
                </span>
              </div>
            </div>
          </div>

          {/* Daftar Navigasi Utama */}
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? "nav-active-pill font-semibold"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer Sidebar: Dark Mode Switch + Logout */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <span className="inline-flex items-center gap-2.5">
              {isDark ? (
                <Moon className="h-4 w-4 text-cyan-400" />
              ) : (
                <Sun className="h-4 w-4 text-amber-500" />
              )}
              {isDark ? "Dark Mode" : "Light Mode"}
            </span>
            <span
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                isDark ? "bg-cyan-500/30 border border-cyan-400/50" : "bg-slate-300"
              }`}
            >
              <span
                className={`h-3.5 w-3.5 transform rounded-full transition-transform ${
                  isDark
                    ? "translate-x-4 bg-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.8)]"
                    : "translate-x-1 bg-white"
                }`}
              />
            </span>
          </button>

          <button
            id="logout-btn"
            type="button"
            onClick={handleLogout}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-rose-500/10 hover:text-rose-400"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </aside>

      {/* ================================================================= */}
      {/* AREA KONTEN UTAMA                                                 */}
      {/* ================================================================= */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Glow halus di pojok kanan atas seperti di referensi */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed right-0 top-0 h-[360px] w-[520px] rounded-full bg-cyan-500/10 blur-[130px]"
        />

        {/* Header mobile/tablet compact */}
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/85 px-4 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu"
              className="cursor-pointer rounded-lg border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm font-bold tracking-tight">
              Jurnal Saham
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Ganti tema"
            className="cursor-pointer rounded-lg border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)]"
          >
            {isDark ? <Moon className="h-4 w-4 text-cyan-400" /> : <Sun className="h-4 w-4 text-amber-500" />}
          </button>
        </header>

        <main className="relative mx-auto w-full max-w-[1280px] space-y-6 px-4 py-5 pb-24 sm:px-6 sm:py-7 md:pb-8 lg:px-8">
          {/* Banner verifikasi email bila belum verified */}
          {!user.emailVerified ? (
            <section className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">
                    Email belum diverifikasi ({user.email})
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Verifikasi email untuk mengaktifkan tambah, edit, dan hapus rencana trading.
                  </p>
                </div>
              </div>
              {devVerifyUrl ? (
                <Link
                  href={devVerifyUrl}
                  className="shrink-0 rounded-xl bg-cyan-500 px-4 py-2 text-center text-xs font-semibold text-slate-950 hover:brightness-110"
                >
                  Verifikasi Email
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={isResending}
                  onClick={handleResendVerification}
                  className="shrink-0 cursor-pointer rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:brightness-110 disabled:opacity-60"
                >
                  {isResending ? "Membuat..." : "Kirim Link Verifikasi"}
                </button>
              )}
            </section>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-400"
            >
              {errorMessage}
            </div>
          ) : null}
          {successMessage ? (
            <div
              role="status"
              className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400"
            >
              {successMessage}
            </div>
          ) : null}

          {/* =============================================================== */}
          {/* VIEW 1: DASHBOARD (Executive Overview bergaya referensi #2)     */}
          {/* =============================================================== */}
          {activeSection === "dashboard" ? (
            <div className="space-y-6">
              {/* Top Heading Bar */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-widest text-cyan-400">
                    Executive Overview
                  </p>
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    {todayLabel}
                  </p>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                    Selamat Datang, {firstName}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => downloadTradesCsv(trades)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export
                  </button>
                  <button
                    type="button"
                    disabled={!user.emailVerified}
                    onClick={() => setShowPlanModal(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 shadow-[0_8px_28px_-10px_rgba(34,211,238,0.85)] transition-all hover:brightness-110 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    Rencana Baru
                  </button>
                </div>
              </div>

              {/* 4 Kartu KPI Ambient Glow */}
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="kpi-glow-cyan rounded-2xl p-5">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-500/15 text-cyan-400">
                    <Wallet className="h-4 w-4" />
                  </span>
                  <p className="mt-4 text-xs font-medium text-[var(--text-secondary)]">
                    Total PnL
                  </p>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <p
                      className={`font-mono text-2xl font-bold tabular-nums ${
                        summary.totalPnl < 0
                          ? "text-rose-400"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {formatSignedPnl(summary.totalPnl)}
                    </p>
                    <span className="text-[11px] font-medium text-emerald-400">
                      {summary.closedCount} closed
                    </span>
                  </div>
                </div>

                <div className="kpi-glow-indigo rounded-2xl p-5">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15 text-indigo-400">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                  <p className="mt-4 text-xs font-medium text-[var(--text-secondary)]">
                    Win Rate
                  </p>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <p className="font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                      {summary.winRate}%
                    </p>
                    <span className="text-[11px] font-medium text-emerald-400">
                      {summary.winCount}W / {summary.lossCount}L
                    </span>
                  </div>
                </div>

                <div className="kpi-glow-emerald rounded-2xl p-5">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/15 text-emerald-400">
                    <BarChart3 className="h-4 w-4" />
                  </span>
                  <p className="mt-4 text-xs font-medium text-[var(--text-secondary)]">
                    Rencana Aktif
                  </p>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <p className="font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                      {summary.plannedCount + summary.executedCount}
                    </p>
                    <span className="text-[11px] font-medium text-cyan-400">
                      {summary.totalPlans} total
                    </span>
                  </div>
                </div>

                <div className="kpi-glow-sky rounded-2xl p-5">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/15 text-sky-400">
                    <Gauge className="h-4 w-4" />
                  </span>
                  <p className="mt-4 text-xs font-medium text-[var(--text-secondary)]">
                    Profit Factor
                  </p>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <p className="font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                      {summary.profitFactor !== null ? summary.profitFactor : "—"}
                    </p>
                    <span className="font-mono text-[11px] font-medium text-sky-400">
                      R:R 1:{summary.avgPlannedRR}
                    </span>
                  </div>
                </div>
              </section>

              {/* Main 2 Kolom: Equity Curve + Recent Trades (kiri), Coach Panel (kanan) */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                <div className="space-y-5 xl:col-span-2">
                  {/* Equity Curve Card */}
                  <section className="obsidian-card rounded-2xl p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-[var(--text-primary)]">
                          Equity Curve
                        </h2>
                        <p className="text-xs text-[var(--text-muted)]">
                          Progres akumulasi PnL dari saham yang sudah ditutup
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection("performance")}
                        className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-cyan-400"
                      >
                        Analitik Detail →
                      </button>
                    </div>
                    <PerformanceAreaChart
                      points={summary.equityCurve}
                      isDark={isDark}
                    />
                  </section>

                  {/* Recent Trades Table */}
                  {renderTradesTable({ compact: true })}
                </div>

                {/* Right Panel: Ringkasan Evaluasi */}
                <div className="xl:col-span-1">
                  <JournalCoachPanel
                    trades={trades}
                    summary={summary}
                    emailVerified={user.emailVerified}
                    onCreatePlan={() => setShowPlanModal(true)}
                    onFilterOutcome={(outcome) => {
                      setOutcomeFilter(outcome);
                      setStatusFilter("closed");
                      setActiveSection("trades");
                    }}
                  />
                </div>
              </div>
            </div>
          ) : null}

          {/* =============================================================== */}
          {/* VIEW 2: PERFORMA (ANALYZE — bergaya referensi #1)               */}
          {/* =============================================================== */}
          {activeSection === "performance" ? (
            <div className="space-y-6">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-widest text-cyan-400">
                  Analyze
                </p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                  Performa Trading
                </h1>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Statistik menyeluruh dari rencana trading saham yang sudah ditutup.
                </p>
              </div>

              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="kpi-glow-cyan rounded-2xl p-5">
                  <p className="text-xs text-[var(--text-secondary)]">Win Rate</p>
                  <p className="mt-2 font-mono text-3xl font-bold tabular-nums">
                    {summary.winRate}%
                  </p>
                </div>
                <div className="kpi-glow-indigo rounded-2xl p-5">
                  <p className="text-xs text-[var(--text-secondary)]">
                    Profit Factor
                  </p>
                  <p className="mt-2 font-mono text-3xl font-bold tabular-nums">
                    {summary.profitFactor !== null ? summary.profitFactor : "—"}
                  </p>
                </div>
                <div className="kpi-glow-emerald rounded-2xl p-5">
                  <p className="text-xs text-[var(--text-secondary)]">
                    Expectancy / Trade
                  </p>
                  <p className="mt-2 font-mono text-3xl font-bold tabular-nums">
                    {formatSignedPnl(expectancy)}
                  </p>
                </div>
                <div className="kpi-glow-sky rounded-2xl p-5">
                  <p className="text-xs text-[var(--text-secondary)]">
                    Avg Planned R:R
                  </p>
                  <p className="mt-2 font-mono text-3xl font-bold tabular-nums">
                    1:{summary.avgPlannedRR}
                  </p>
                </div>
              </section>

              <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="obsidian-card rounded-2xl p-5">
                  <h2 className="mb-3 text-sm font-bold">
                    Perbandingan PnL per Trade
                  </h2>
                  <EquityBarChart points={summary.equityCurve} isDark={isDark} />
                </div>
                <div className="obsidian-card rounded-2xl p-5">
                  <h2 className="mb-3 text-sm font-bold">Kurva PnL Kumulatif</h2>
                  <TradePnlLineChart points={summary.equityCurve} isDark={isDark} />
                </div>
              </section>

              <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="obsidian-card rounded-2xl p-5">
                  <h2 className="mb-3 text-sm font-bold">Tren Win Rate (%)</h2>
                  <WinRateTrendChart trades={trades} isDark={isDark} />
                </div>
                <div className="obsidian-card rounded-2xl p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold">Calendar Heat-map</h2>
                      <p className="text-xs text-[var(--text-muted)]">
                        10 minggu terakhir
                      </p>
                    </div>
                  </div>
                  <CalendarHeatmap trades={trades} />
                </div>
              </section>
            </div>
          ) : null}

          {/* =============================================================== */}
          {/* VIEW 3: TRADES (Daftar lengkap + filter)                        */}
          {/* =============================================================== */}
          {activeSection === "trades" ? (
            <div className="space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-widest text-cyan-400">
                    Journal
                  </p>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight">
                    Rencana & Jurnal Saham
                  </h1>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadTradesCsv(trades)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    disabled={!user.emailVerified}
                    onClick={() => setShowPlanModal(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:brightness-110 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    Rencana Baru
                  </button>
                </div>
              </div>

              {renderTradesTable()}
            </div>
          ) : null}

          {/* =============================================================== */}
          {/* VIEW 4: CHART HARGA SAHAM GRATIS (TRADINGVIEW)                  */}
          {/* =============================================================== */}
          {activeSection === "chart" ? (
            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-widest text-cyan-400">
                  Market Chart
                </p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight">
                  Chart Harga Saham
                </h1>
              </div>

              <section className="obsidian-card rounded-2xl p-4 sm:p-5">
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
                      placeholder="BBCA, BBRI, NASDAQ:AAPL"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2 font-mono text-sm uppercase text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-cyan-500/60 focus:outline-none sm:w-52"
                    />
                    <select
                      value={chartInputMarket}
                      onChange={(e) =>
                        setChartInputMarket(e.target.value as TradeMarket)
                      }
                      aria-label="Pilih bursa saham"
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-secondary)] focus:border-cyan-500/60 focus:outline-none"
                    >
                      <option value="idx">Saham Indonesia (IDX)</option>
                      <option value="us">Saham US (NASDAQ/NYSE)</option>
                    </select>
                    <button
                      type="submit"
                      className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:brightness-110"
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
                    className="cursor-pointer rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-400 hover:bg-cyan-500/20 disabled:opacity-50"
                  >
                    + Buat Rencana {chartInputSymbol.toUpperCase() || "Saham"}
                  </button>
                </div>

                <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                  <span className="shrink-0 text-xs text-[var(--text-muted)]">
                    Populer:
                  </span>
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
                            ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-300"
                            : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
                theme={isDark ? "dark" : "light"}
              />
            </div>
          ) : null}

          {/* =============================================================== */}
          {/* VIEW 5: PENGATURAN AKUN                                         */}
          {/* =============================================================== */}
          {activeSection === "settings" ? (
            <div className="max-w-xl space-y-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-widest text-cyan-400">
                  Account
                </p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight">
                  Pengaturan
                </h1>
              </div>

              <section className="obsidian-card space-y-4 rounded-2xl p-5">
                <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
                  <div>
                    <p className="text-sm font-semibold">{user.name}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {user.email}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      user.emailVerified
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-amber-500/15 text-amber-400"
                    }`}
                  >
                    {user.emailVerified ? "Terverifikasi" : "Belum Verifikasi"}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">Tampilan Tema</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Pilih Dark Mode obsidian atau Light Mode bersih
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2 text-xs font-semibold hover:border-cyan-500/40"
                  >
                    {isDark ? "Ganti ke Light" : "Ganti ke Dark"}
                  </button>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
                  <div>
                    <p className="text-sm font-medium">Ekspor Data</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Unduh seluruh jurnal trading saham dalam format CSV
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadTradesCsv(trades)}
                    className="cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2 text-xs font-semibold hover:border-cyan-500/40"
                  >
                    Download CSV
                  </button>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
                  <p className="text-sm font-medium text-rose-400">
                    Akhiri Sesi
                  </p>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="cursor-pointer rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
                  >
                    Keluar
                  </button>
                </div>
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
        className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5">
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`flex cursor-pointer flex-col items-center gap-1 py-2.5 text-[10px] font-semibold transition-colors ${
                  isActive ? "text-cyan-400" : "text-[var(--text-muted)]"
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
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <section className="obsidian-card max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl p-5 pb-8 sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">Rencana Trading Saham</h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Support, Resistance, Entry, SL, TP — rasio R:R dihitung otomatis.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePlan} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Kode Saham *
                  </label>
                  <input
                    type="text"
                    required
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                    placeholder="BBCA / AAPL"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm uppercase focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Bursa Saham
                  </label>
                  <select
                    value={market}
                    onChange={(e) => setMarket(e.target.value as TradeMarket)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm focus:border-cyan-500/60 focus:outline-none"
                  >
                    <option value="idx">Saham IDX (BEI)</option>
                    <option value="us">Saham US (NASDAQ/NYSE)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Arah
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-1">
                    <button
                      type="button"
                      onClick={() => setDirection("long")}
                      className={`cursor-pointer rounded-lg py-1 text-xs font-semibold ${
                        direction === "long"
                          ? "bg-emerald-500 text-slate-950"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      LONG
                    </button>
                    <button
                      type="button"
                      onClick={() => setDirection("short")}
                      className={`cursor-pointer rounded-lg py-1 text-xs font-semibold ${
                        direction === "short"
                          ? "bg-rose-500 text-white"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      SHORT
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Support (opsional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={supportLevel}
                    onChange={(e) => setSupportLevel(e.target.value)}
                    placeholder="9200"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Resistance (opsional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={resistanceLevel}
                    onChange={(e) => setResistanceLevel(e.target.value)}
                    placeholder="10500"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Entry *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={entryPrice}
                    onChange={(e) => setEntryPrice(e.target.value)}
                    placeholder="9500"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-rose-400">
                    Stop Loss *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={stopLoss}
                    onChange={(e) => setStopLoss(e.target.value)}
                    placeholder={direction === "long" ? "9200" : "9800"}
                    className="w-full rounded-xl border border-rose-500/35 bg-[var(--bg-input)] px-3 py-2 font-mono text-sm focus:border-rose-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-emerald-400">
                    Take Profit *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={takeProfit}
                    onChange={(e) => setTakeProfit(e.target.value)}
                    placeholder={direction === "long" ? "10400" : "8800"}
                    className="w-full rounded-xl border border-emerald-500/35 bg-[var(--bg-input)] px-3 py-2 font-mono text-sm focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>

              {livePlanPreview.error ? (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-400">
                  {livePlanPreview.error}
                </p>
              ) : livePlanPreview.ratio !== null ? (
                <div className="flex flex-wrap gap-3 rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-4 py-2 text-xs text-cyan-300">
                  <span>
                    R:R:{" "}
                    <strong className="font-mono text-white">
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
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Nominal Risiko / 1R (opsional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={riskAmount}
                    onChange={(e) => setRiskAmount(e.target.value)}
                    placeholder="100000"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Jumlah Lembar / Lot (opsional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={positionSize}
                    onChange={(e) => setPositionSize(e.target.value)}
                    placeholder="1000"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Catatan Setup
                </label>
                <textarea
                  rows={2}
                  value={setupNotes}
                  onChange={(e) => setSetupNotes(e.target.value)}
                  placeholder="Alasan teknikal masuk saham ini..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm focus:border-cyan-500/60 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPlanModal(false)}
                  className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isCreating || Boolean(livePlanPreview.error)}
                  className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:brightness-110 disabled:opacity-50"
                >
                  {isCreating ? "Menyimpan..." : "Simpan Rencana"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {/* ================================================================= */}
      {/* MODAL CATAT HASIL EKSEKUSI                                        */}
      {/* ================================================================= */}
      {closingTrade ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <section className="obsidian-card w-full max-w-md rounded-t-3xl p-5 pb-8 sm:rounded-2xl sm:p-6">
            <h2 className="text-lg font-bold">
              Catat Hasil — {closingTrade.symbol}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Entry {formatNumber(closingTrade.entryPrice, 4)} · SL{" "}
              {formatNumber(closingTrade.stopLoss, 4)} · TP{" "}
              {formatNumber(closingTrade.takeProfit, 4)}
            </p>

            <form
              onSubmit={(e) => handleSaveClose(e, closingTrade.id)}
              className="mt-4 space-y-3.5"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Harga Keluar (Exit) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={exitPriceInput}
                  onChange={(e) => setExitPriceInput(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm focus:border-cyan-500/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  PnL Bersih Manual (opsional, setelah fee)
                </label>
                <input
                  type="number"
                  step="any"
                  value={manualPnlInput}
                  onChange={(e) => setManualPnlInput(e.target.value)}
                  placeholder="Kosongkan untuk hitung otomatis"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm focus:border-cyan-500/60 focus:outline-none"
                />
              </div>

              {liveClosePreview ? (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2 text-xs text-[var(--text-secondary)]">
                  Hasil:{" "}
                  <strong className={OUTCOME_META[liveClosePreview.outcome].className}>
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
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Catatan Evaluasi
                </label>
                <textarea
                  rows={2}
                  value={reviewNotesInput}
                  onChange={(e) => setReviewNotesInput(e.target.value)}
                  placeholder="Pelajaran dari eksekusi saham ini..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm focus:border-cyan-500/60 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClosingTradeId(null)}
                  className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingClose}
                  className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:brightness-110 disabled:opacity-60"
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
