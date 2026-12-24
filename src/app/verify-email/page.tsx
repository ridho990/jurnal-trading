/**
 * Halaman Verifikasi Email (`/verify-email?token=...`).
 *
 * Saat dibuka, komponen membaca parameter `token` dari URL, lalu otomatis
 * memanggil `POST /api/auth/verify-email`.
 */
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";

/** Status proses verifikasi yang ditampilkan di antarmuka. */
type VerificationStatus = "loading" | "success" | "error";

/**
 * Komponen inti yang membaca `?token=...` dan menembak API verifikasi.
 *
 * @returns Tampilan status verifikasi (memuat / berhasil / gagal).
 */
function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [status, setStatus] = useState<VerificationStatus>(
    token ? "loading" : "error"
  );
  const [message, setMessage] = useState<string>(
    token
      ? "Memverifikasi email kamu..."
      : "Token verifikasi tidak ditemukan."
  );

  useEffect(() => {
    if (!token) return;

    let isCancelled = false;

    /** Mengirim token ke endpoint backend untuk diverifikasi. */
    async function runVerification() {
      try {
        const response = await fetch("/api/auth/verify-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });

        const data = (await response.json()) as {
          message?: string;
          error?: string;
        };

        if (isCancelled) return;

        if (!response.ok) {
          setStatus("error");
          setMessage(data.error ?? "Gagal memverifikasi email.");
          return;
        }

        setStatus("success");
        setMessage("Email berhasil diverifikasi.");
      } catch {
        if (isCancelled) return;
        setStatus("error");
        setMessage("Tidak dapat terhubung ke server.");
      }
    }

    runVerification();

    return () => {
      isCancelled = true;
    };
  }, [token]);

  return (
    <AuthShell title="Verifikasi Email">
      <div className="space-y-5 text-center">
        {status === "loading" ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-6 text-sm text-[var(--text-secondary)]">
            <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
            <p>{message}</p>
          </div>
        ) : null}

        {status === "success" ? (
          <div
            role="status"
            className="flex flex-col items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-sm text-emerald-300"
          >
            <CheckCircle2 className="h-7 w-7 text-emerald-400" />
            <p className="font-semibold text-[var(--text-primary)]">{message}</p>
          </div>
        ) : null}

        {status === "error" ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-300"
          >
            <AlertCircle className="h-7 w-7 text-rose-400" />
            <p className="font-semibold text-[var(--text-primary)]">
              Verifikasi Gagal
            </p>
            <p className="text-xs text-[var(--text-secondary)]">{message}</p>
          </div>
        ) : null}

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Link
            href="/journal"
            className="flex-1 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-4 py-2.5 text-center text-sm font-semibold text-slate-950 transition-all hover:brightness-110"
          >
            Buka Dashboard
          </Link>
          <Link
            href="/login"
            className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-4 py-2.5 text-center text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Masuk
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}

/**
 * Halaman wrapper `/verify-email` yang membungkus komponen client dalam `<Suspense>`.
 *
 * @returns Elemen halaman verifikasi email.
 */
export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <AuthShell title="Verifikasi Email">
          <div className="flex flex-col items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-6 text-sm text-[var(--text-secondary)]">
            <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
            <p>Menyiapkan halaman...</p>
          </div>
        </AuthShell>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
