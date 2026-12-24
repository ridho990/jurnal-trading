/**
 * Halaman Registrasi (`/register`).
 *
 * Dibuat ringkas dan konsisten dengan halaman login dalam tema Midnight Obsidian.
 * Saat mode development lokal tanpa SMTP, link verifikasi ditampilkan langsung
 * agar alur aktivasi akun tetap mudah diuji.
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff, Loader2, MailCheck } from "lucide-react";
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
 * @returns Form registrasi minimalis atau langkah verifikasi email.
 */
export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
        setErrorMessage(data.error ?? "Gagal mendaftar. Periksa kembali datamu.");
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
      setErrorMessage("Gagal terhubung ke server. Coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell
      title={isRegistered ? "Verifikasi Email" : "Buat Akun"}
      subtitle={
        isRegistered
          ? "Satu langkah lagi untuk mengaktifkan akunmu."
          : undefined
      }
      footer={
        isRegistered ? null : (
          <>
            Sudah punya akun?{" "}
            <Link
              href="/login"
              className="font-semibold text-cyan-400 transition-colors hover:text-cyan-300 hover:underline"
            >
              Masuk
            </Link>
          </>
        )
      }
    >
      {isRegistered ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-4 text-sm text-[var(--text-secondary)]">
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-cyan-400" />
            <p className="leading-relaxed">
              Klik tombol di bawah untuk memverifikasi alamat email{" "}
              <span className="font-medium text-[var(--text-primary)]">
                {email}
              </span>
              .
            </p>
          </div>

          {verificationUrl ? (
            <Link
              id="dev-verify-link"
              href={verificationUrl}
              className="block w-full rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-4 py-2.5 text-center text-sm font-semibold text-slate-950 shadow-[0_8px_28px_-10px_rgba(34,211,238,0.8)] transition-all hover:brightness-110"
            >
              Verifikasi Email
            </Link>
          ) : null}

          <button
            type="button"
            onClick={() => {
              router.push("/journal");
              router.refresh();
            }}
            className="w-full cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-4 py-2.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Lanjut ke Dashboard
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-400"
            >
              {errorMessage}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="register-name"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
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
              placeholder="Nama kamu"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-cyan-500/60 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="register-email"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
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
              placeholder="nama@email.com"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-cyan-500/60 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="register-password"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="register-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Minimal 8 karakter"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] py-2.5 pl-3.5 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-cyan-500/60 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            id="register-submit-btn"
            type="submit"
            disabled={isSubmitting}
            className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_8px_28px_-10px_rgba(34,211,238,0.8)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Membuat akun...
              </>
            ) : (
              "Daftar"
            )}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
