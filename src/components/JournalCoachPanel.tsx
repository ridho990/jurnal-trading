/**
 * Panel Evaluasi & Insight Trading (`JournalCoachPanel`).
 *
 * Terinspirasi panel samping pada desain referensi modern:
 * menghitung **Kekuatan (Strengths)** dan **Hal yang Perlu Diperhatikan (Watch Outs)**
 * secara otomatis & transparan dari data nyata di SQLite (tanpa data fiktif).
 */
"use client";

import { AlertTriangle, CheckCircle2, Plus, Sparkles } from "lucide-react";
import type { TradeItem, TradeSummary } from "@/types";

/** Properti komponen `JournalCoachPanel`. */
interface JournalCoachPanelProps {
  /** Daftar seluruh rencana/jurnal saham user. */
  trades: TradeItem[];
  /** Ringkasan statistik performa dari `/api/trades/summary`. */
  summary: TradeSummary;
  /** Callback saat user menekan tombol cepat "+ Buat Rencana". */
  onCreatePlan: () => void;
  /** Callback saat user ingin memfilter jurnal langsung ke profit/minus. */
  onFilterOutcome: (outcome: "win" | "loss") => void;
  /** Status apakah email user sudah terverifikasi. */
  emailVerified: boolean;
}

/**
 * Menghasilkan ringkasan evaluasi objektif berbasis aturan sederhana dari
 * statistik trade yang tersimpan di database.
 *
 * @param trades Daftar trade user.
 * @param summary Ringkasan agregasi SQL.
 * @returns Quote utama, daftar kekuatan, dan daftar perhatian.
 */
function buildInsights(trades: TradeItem[], summary: TradeSummary) {
  const strengths: string[] = [];
  const watchOuts: string[] = [];

  if (summary.closedCount === 0) {
    return {
      headline:
        "Mulai catat rencana trading saham lengkap dengan Support, Resistance, dan SL/TP.",
      body: "Setelah kamu menutup beberapa posisi, panel ini akan merangkum disiplin Risk:Reward, win rate, serta area perbaikan secara otomatis.",
      strengths: [
        "Struktur jurnal siap memantau saham IDX & US",
        "Rasio Risk:Reward dihitung otomatis di server",
      ],
      watchOuts: ["Belum ada transaksi yang ditutup untuk dievaluasi"],
    };
  }

  if (summary.winRate >= 50) {
    strengths.push(`Win rate stabil di ${summary.winRate}% (${summary.winCount} profit)`);
  } else {
    watchOuts.push(
      `Win rate saat ini ${summary.winRate}% — perketat seleksi area Support/Resistance`
    );
  }

  if (summary.profitFactor !== null && summary.profitFactor >= 1.5) {
    strengths.push(
      `Profit factor sehat (${summary.profitFactor}x dibanding total loss)`
    );
  } else if (summary.lossCount > 0 && summary.profitFactor !== null) {
    watchOuts.push(
      `Profit factor ${summary.profitFactor}x — jaga agar target TP lebih besar dari SL`
    );
  }

  if (summary.avgPlannedRR >= 2) {
    strengths.push(`Disiplin rasio R:R rata-rata 1:${summary.avgPlannedRR}`);
  } else if (summary.avgPlannedRR > 0) {
    watchOuts.push(
      `Rata-rata R:R 1:${summary.avgPlannedRR} masih di bawah ideal 1:2`
    );
  }

  const tradesWithReview = trades.filter(
    (t) => t.status === "closed" && t.reviewNotes.trim().length > 0
  ).length;
  if (tradesWithReview < summary.closedCount) {
    watchOuts.push(
      `${summary.closedCount - tradesWithReview} trade selesai belum punya catatan evaluasi`
    );
  } else {
    strengths.push("Seluruh trade selesai sudah memiliki catatan evaluasi");
  }

  const bestTrade = trades
    .filter((t) => t.status === "closed" && (t.pnlAmount ?? 0) > 0)
    .sort((a, b) => (b.pnlAmount ?? 0) - (a.pnlAmount ?? 0))[0];

  if (bestTrade) {
    strengths.push(
      `Saham terbaik: ${bestTrade.symbol} (+${new Intl.NumberFormat("id-ID").format(bestTrade.pnlAmount ?? 0)})`
    );
  }

  const headline =
    summary.totalPnl >= 0
      ? "Kinerja bersih masih positif. Pertahankan disiplin ukuran posisi dan rencana awal."
      : "Total PnL sedang minus. Fokus kurangi ukuran risiko dan evaluasi entry terakhir.";

  const body = `Dari ${summary.closedCount} posisi yang ditutup, kamu mencatat ${summary.winCount} profit, ${summary.lossCount} minus, dan ${summary.breakevenCount} BEP.`;

  return { headline, body, strengths, watchOuts };
}

/**
 * Merender kartu panel evaluasi di sisi kanan dashboard.
 *
 * @param props Data trades, summary, serta callback aksi cepat.
 * @returns Panel evaluasi obsidian dengan gradasi orb lembut.
 */
export function JournalCoachPanel({
  trades,
  summary,
  onCreatePlan,
  onFilterOutcome,
  emailVerified,
}: JournalCoachPanelProps) {
  const insight = buildInsights(trades, summary);

  return (
    <section className="obsidian-card flex h-full flex-col justify-between rounded-2xl p-5">
      <div className="space-y-4">
        {/* Header dengan orb bercahaya */}
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-300 via-cyan-400 to-indigo-500 text-slate-950 shadow-[0_0_24px_-6px_rgba(34,211,238,0.85)]">
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Ringkasan Evaluasi
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Dihitung otomatis dari jurnalmu
            </p>
          </div>
        </div>

        {/* Quote highlight */}
        <blockquote className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3.5 text-xs leading-relaxed text-[var(--text-primary)]">
          &ldquo;{insight.headline}&rdquo;
        </blockquote>

        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          {insight.body}
        </p>

        {/* Kekuatan */}
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Kekuatan
          </p>
          <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)]">
            {insight.strengths.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Perlu Diperhatikan */}
        {insight.watchOuts.length > 0 ? (
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              Perlu Diperhatikan
            </p>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)]">
              {insight.watchOuts.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {/* Tombol aksi cepat */}
      <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-4">
        <button
          type="button"
          onClick={() => onFilterOutcome("win")}
          className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-emerald-400 transition-colors hover:border-emerald-500/40"
        >
          Lihat Profit
        </button>
        <button
          type="button"
          onClick={() => onFilterOutcome("loss")}
          className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-rose-400 transition-colors hover:border-rose-500/40"
        >
          Lihat Minus
        </button>
        <button
          type="button"
          disabled={!emailVerified}
          onClick={onCreatePlan}
          className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-full bg-gradient-to-r from-cyan-500 to-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-all hover:brightness-110 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Rencana
        </button>
      </div>
    </section>
  );
}
