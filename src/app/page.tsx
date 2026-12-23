/**
 * Halaman Beranda (`/`).
 *
 * Server Component yang mengecek sesi JWT user:
 * - Jika sudah login -> langsung arahkan ke `/journal`.
 * - Jika belum login -> tampilkan pengantar aplikasi Jurnal Trading.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

/** Daftar ringkas fitur utama Jurnal Trading yang ditampilkan di beranda. */
const FEATURE_HIGHLIGHTS = [
  {
    title: "Rencana & Rasio R:R",
    description:
      "Catat Support, Resistance, Entry, SL, dan TP. Rasio Risk:Reward dihitung otomatis oleh backend.",
    tag: "src/lib/trade-math.ts",
  },
  {
    title: "Eksekusi & Hasil",
    description:
      "Tandai rencana yang dieksekusi, lalu catat harga keluar untuk menghitung Profit, Minus, atau BEP.",
    tag: "PATCH /api/trades/[id]",
  },
  {
    title: "Rekapan Performa",
    description:
      "Win Rate, Total PnL, Profit Factor, breakdown per pasar, dan kurva ekuitas dari query SQL mentah.",
    tag: "GET /api/trades/summary",
  },
];

/**
 * Komponen halaman beranda.
 *
 * @returns Landing page Jurnal Trading atau redirect ke `/journal` jika sudah login.
 */
export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/journal");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-between px-6 py-10">
      {/* Navigasi atas */}
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <svg
              width="18"
              height="18"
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
          <span className="text-lg font-bold tracking-tight text-stone-900">
            Jurnal Trading
          </span>
        </div>

        <nav className="flex items-center gap-3">
          <Link
            href="/login"
            className="rounded-lg px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-100"
          >
            Masuk
          </Link>
          <Link
            href="/register"
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
          >
            Daftar
          </Link>
        </nav>
      </header>

      {/* Hero utama */}
      <section className="my-16 text-center">
        <h1 className="mx-auto max-w-2xl text-4xl font-bold tracking-tight text-stone-900 sm:text-5xl">
          Rencanakan setup, evaluasi eksekusi, dan pantau performa trading.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-stone-600">
          Aplikasi Jurnal Trading full-stack dengan Next.js App Router, SQLite
          (SQL mentah), autentikasi JWT, verifikasi email, dan automated testing
          Vitest.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/register"
            className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
          >
            Mulai Buat Jurnal
          </Link>
          <Link
            href="/login"
            className="rounded-xl border border-stone-200 bg-white px-6 py-3 text-sm font-semibold text-stone-800 shadow-sm transition-colors hover:bg-stone-100"
          >
            Saya Sudah Punya Akun
          </Link>
        </div>

        {/* Ringkasan fitur & modul backend */}
        <div className="mt-16 grid gap-5 text-left sm:grid-cols-3">
          {FEATURE_HIGHLIGHTS.map((item) => (
            <article
              key={item.title}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
            >
              <code className="font-mono text-xs font-medium text-emerald-700">
                {item.tag}
              </code>
              <h2 className="mt-2.5 text-base font-semibold text-stone-900">
                {item.title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                {item.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      <footer className="border-t border-stone-200 pt-6 text-center text-xs text-stone-500">
        Dibuat dengan Next.js App Router · Tailwind CSS · SQLite (better-sqlite3) · JWT
      </footer>
    </main>
  );
}
