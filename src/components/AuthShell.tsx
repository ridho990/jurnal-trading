/**
 * Komponen wrapper tampilan bersama untuk halaman autentikasi:
 * `/login`, `/register`, dan `/verify-email`.
 *
 * Dirancang ringkas, fokus, dan bersih dalam tema Midnight Obsidian
 * (dengan dukungan otomatis Light Mode saat class `.light` aktif).
 */
import Link from "next/link";
import { TrendingUp } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

/** Properti untuk komponen `AuthShell`. */
interface AuthShellProps {
  /** Judul singkat halaman (contoh: "Masuk" atau "Buat Akun"). */
  title: string;
  /** Subjudul opsional yang benar-benar diperlukan saja. */
  subtitle?: string;
  /** Isi utama kartu (form atau status verifikasi). */
  children: React.ReactNode;
  /** Tautan navigasi bawah (contoh: ke halaman daftar / masuk). */
  footer?: React.ReactNode;
}

/**
 * Merender kartu autentikasi terpusat dengan ambient glow halus dan logo aplikasi.
 *
 * @param props Konfigurasi judul, subjudul opsional, isi form, dan footer.
 * @returns Layout halaman autentikasi yang minimal dan responsif.
 */
export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-12">
      {/* Tombol ganti tema Gelap / Terang di pojok kanan atas */}
      <ThemeToggle className="fixed right-4 top-4 z-20 sm:right-6 sm:top-6" />

      {/* Cahaya ambient halus di latar belakang */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-cyan-500/12 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 right-1/4 h-[300px] w-[420px] rounded-full bg-indigo-500/10 blur-[110px]"
      />

      {/* Logo singkat yang mengarah ke beranda */}
      <Link
        href="/"
        className="relative mb-8 inline-flex items-center gap-2.5 text-[var(--text-primary)] transition-opacity hover:opacity-85"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-sky-600 text-slate-950 shadow-[0_0_24px_-6px_rgba(34,211,238,0.7)]">
          <TrendingUp className="h-5 w-5" strokeWidth={2.5} />
        </span>
        <span className="text-lg font-bold tracking-tight">Jurnal Saham</span>
      </Link>

      {/* Kartu form minimalis */}
      <section className="obsidian-card relative w-full max-w-[400px] rounded-2xl p-6 sm:p-8">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              {subtitle}
            </p>
          ) : null}
        </div>

        {children}

        {footer ? (
          <div className="mt-6 border-t border-[var(--border-subtle)] pt-5 text-center text-sm text-[var(--text-secondary)]">
            {footer}
          </div>
        ) : null}
      </section>
    </main>
  );
}
