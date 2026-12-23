/**
 * Halaman Registrasi (`/register`).
 *
 * Mengirim data `{ name, email, password }` ke `POST /api/auth/register`.
 * Setelah berhasil daftar, halaman menampilkan kotak preview link verifikasi
 * email (khusus mode development lokal) agar alur verifikasi mudah diuji.
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthShell } from "@/components/AuthShell";

/** Bentuk response sukses dari endpoint `POST /api/auth/register`. */
interface RegisterApiResponse {
  message?: string;
  error?: string;
  devVerificationUrl?: string;
}

/**
 * Komponen halaman daftar akun baru.
 *
 * @returns Form registrasi atau panel konfirmasi link verifikasi email.
 */
export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verificationUrl, setVerificationUrl] = useState<string | null>(null);
  const [isRegistered, setIsRegistered] = useState(false);

  /**
   * Menangani submit form pendaftaran ke `POST /api/auth/register`.
   *
   * @param event Event submit form React.
   */
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });

      const data = (await response.json()) as RegisterApiResponse;

      if (!response.ok) {
        setErrorMessage(data.error ?? "Gagal mendaftar. Coba periksa datamu.");
        return;
      }

      if (data.devVerificationUrl) {
        setVerificationUrl(data.devVerificationUrl);
        setIsRegistered(true);
      } else {
        router.push("/journal");
        router.refresh();
      }
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server. Coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell
      title={isRegistered ? "Cek verifikasi emailmu" : "Buat akun baru"}
      subtitle={
        isRegistered
          ? "Akunmu sudah tersimpan di SQLite dan JWT session sudah aktif."
          : "Daftar untuk mulai menyimpan tugas di database SQLite pribadimu."
      }
      footer={
        isRegistered ? null : (
          <>
            Sudah punya akun?{" "}
            <Link
              href="/login"
              className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
            >
              Masuk di sini
            </Link>
          </>
        )
      }
    >
      {isRegistered ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="font-semibold">Mode Belajar Lokal (Simulasi Email)</p>
            <p className="mt-1 leading-relaxed text-emerald-800">
              Karena belum ada server SMTP yang terhubung, link verifikasi email
              ditampilkan langsung di bawah (dan juga dicetak di terminal server).
            </p>
          </div>

          {verificationUrl ? (
            <Link
              id="dev-verify-link"
              href={verificationUrl}
              className="block w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
            >
              Verifikasi Email Sekarang
            </Link>
          ) : null}

          <button
            type="button"
            onClick={() => {
              router.push("/journal");
              router.refresh();
            }}
            className="w-full cursor-pointer rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition-colors hover:bg-stone-100"
          >
            Lanjut ke Jurnal Trading Dulu
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              {errorMessage}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="register-name"
              className="mb-1.5 block text-sm font-medium text-stone-700"
            >
              Nama Lengkap
            </label>
            <input
              id="register-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Misal: Budi Santoso"
              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div>
            <label
              htmlFor="register-email"
              className="mb-1.5 block text-sm font-medium text-stone-700"
            >
              Email
            </label>
            <input
              id="register-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nama@contoh.com"
              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div>
            <label
              htmlFor="register-password"
              className="mb-1.5 block text-sm font-medium text-stone-700"
            >
              Password
            </label>
            <input
              id="register-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <button
            id="register-submit-btn"
            type="submit"
            disabled={isSubmitting}
            className="w-full cursor-pointer rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Membuat akun..." : "Daftar Sekarang"}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
