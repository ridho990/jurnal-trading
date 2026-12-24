/**
 * Halaman Beranda (`/`).
 *
 * Server Component yang mengecek sesi JWT user:
 * - Jika sudah login -> langsung arahkan ke `/journal`.
 * - Jika belum login -> tampilkan landing page Midnight Obsidian Jurnal Saham.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { BarChart3, CandlestickChart, ShieldCheck, TrendingUp } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getCurrentUser } from "@/lib/auth";

/** Daftar ringkas fitur utama Jurnal Saham. */
const HIGHLIGHTS = [
  {
    title: "Rencana & Rasio R:R",
    description:
      "Catat Support, Resistance, Entry, Stop Loss, dan Take Profit untuk saham IDX & US.",
    icon: ShieldCheck,
    glowClass: "kpi-glow-cyan",
  },
  {
    title: "Chart Harga TradingView",
    description:
      "Buka chart candlestick live gratis langsung dari setiap baris jurnal sahammu.",
    icon: CandlestickChart,
    glowClass: "kpi-glow-indigo",
  },
  {
    title: "Analitik & Rekapan",
    description:
      "Pantau Win Rate, Profit Factor, Equity Curve, dan Calendar Heatmap performa.",
    icon: BarChart3,
    glowClass: "kpi-glow-emerald",
  },
];

/**
 * Komponen halaman beranda.
 *
 * @returns Landing page modern atau redirect ke `/journal` jika sudah login.
 */
export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/journal");
  }

  return (
    <main className="relative flex min-h-screen flex-col justify-between overflow-hidden px-5 py-8 sm:px-8 sm:py-10">
      {/* Glow ambient latar belakang */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[820px] -translate-x-1/2 rounded-full bg-cyan-500/12 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 right-0 h-[360px] w-[460px] rounded-full bg-indigo-500/10 blur-[120px]"
      />

      {/* Navigasi atas */}
      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-sky-600 text-slate-950 shadow-[0_0_24px_-6px_rgba(34,211,238,0.75)]">
            <TrendingUp className="h-5 w-5" strokeWidth={2.5} />
          </span>
          <span className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
            Jurnal Saham
          </span>
        </div>

        <nav className="flex items-center gap-2.5">
          <ThemeToggle />
          <Link
            href="/login"
            className="rounded-xl px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Masuk
          </Link>
          <Link
            href="/register"
            className="rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-[0_8px_24px_-10px_rgba(34,211,238,0.8)] transition-all hover:brightness-110"
          >
            Daftar
          </Link>
        </nav>
      </header>

      {/* Hero */}
      <section className="relative mx-auto my-16 w-full max-w-5xl text-center">
        <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-6xl">
          Rencanakan setup saham, evaluasi eksekusi, kuasai performa.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
          Jurnal trading khusus saham Indonesia (IDX) dan Amerika (US) dengan
          perhitungan Risk:Reward otomatis, grafik analitik modern, dan chart
          TradingView.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/register"
            className="rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-[0_10px_30px_-10px_rgba(34,211,238,0.85)] transition-all hover:brightness-110"
          >
            Mulai Sekarang
          </Link>
          <Link
            href="/login"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-elevated)]"
          >
            Masuk ke Akun
          </Link>
        </div>

        <div className="mt-16 grid gap-4 text-left sm:grid-cols-3">
          {HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.title}
                className={`${item.glowClass} rounded-2xl p-5`}
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-cyan-400">
                  <Icon className="h-5 w-5" />
                </span>
                <h2 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {item.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <footer className="relative mx-auto w-full max-w-5xl border-t border-[var(--border-subtle)] pt-6 text-center text-xs text-[var(--text-muted)]">
        Jurnal Saham · IDX & US Stocks · Next.js &amp; SQLite
      </footer>
    </main>
  );
}
