/**
 * Halaman Verifikasi Email (`/verify-email?token=...`).
 *
 * Saat dibuka, komponen membaca parameter `token` dari URL, lalu otomatis
 * memanggil `POST /api/auth/verify-email`.
 * Komponen `useSearchParams` dibungkus `<Suspense>` sesuai aturan Next.js App Router.
 */
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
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
      ? "Sedang memverifikasi token email kamu..."
      : "Token verifikasi tidak ditemukan di URL."
  );

  useEffect(() => {
    if (!token) return;

    let isCancelled = false;

    /** Mengirim token ke endpoint backend untuk diverifikasi dalam transaksi SQLite. */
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
        setMessage(
          data.message ??
            "Email berhasil diverifikasi! Sekarang semua fitur Jurnal Trading sudah aktif."
        );
      } catch {
        if (isCancelled) return;
        setStatus("error");
        setMessage("Tidak dapat terhubung ke server. Coba muat ulang halaman.");
      }
    }

    runVerification();

    return () => {
      isCancelled = true;
    };
  }, [token]);

  return (
    <AuthShell
      title="Verifikasi Email"
      subtitle="Memastikan alamat email yang terdaftar benar-benar milikmu."
    >
      <div className="space-y-5 text-center">
        {status === "loading" ? (
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-5 text-sm text-stone-600">
            {message}
          </div>
        ) : null}

        {status === "success" ? (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800"
          >
            <p className="font-semibold text-emerald-900">Berhasil Terverifikasi</p>
            <p className="mt-1 leading-relaxed">{message}</p>
          </div>
        ) : null}

        {status === "error" ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700"
          >
            <p className="font-semibold text-rose-900">Verifikasi Gagal</p>
            <p className="mt-1 leading-relaxed">{message}</p>
          </div>
        ) : null}

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Link
            href="/journal"
            className="flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
          >
            Buka Jurnal Trading
          </Link>
          <Link
            href="/login"
            className="flex-1 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-center text-sm font-semibold text-stone-700 transition-colors hover:bg-stone-100"
          >
            Ke Halaman Login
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
        <AuthShell
          title="Verifikasi Email"
          subtitle="Memuat status verifikasi..."
        >
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-5 text-center text-sm text-stone-500">
            Menyiapkan halaman...
          </div>
        </AuthShell>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
