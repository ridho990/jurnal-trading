/**
 * Komponen wrapper tampilan bersama untuk halaman autentikasi:
 * `/login`, `/register`, dan `/verify-email`.
 *
 * Menjaga tampilan tetap konsisten, fokus, dan responsif di berbagai ukuran layar.
 */
import Link from "next/link";

/** Properti untuk komponen `AuthShell`. */
interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Merender kartu autentikasi terpusat dengan logo aplikasi di bagian atas.
 *
 * @param props Judul halaman, subjudul, isi form (`children`), dan tautan `footer`.
 * @returns Layout halaman autentikasi.
 */
export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      {/* Header logo yang kembali ke halaman beranda */}
      <Link
        href="/"
        className="mb-8 inline-flex items-center gap-2.5 text-stone-900 transition-opacity hover:opacity-80"
      >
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
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
        </span>
        <span className="text-lg font-bold tracking-tight">TugasKu</span>
      </Link>

      {/* Kartu utama form */}
      <section className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            {title}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-stone-500">
            {subtitle}
          </p>
        </div>

        {children}

        {footer ? (
          <div className="mt-6 border-t border-stone-100 pt-5 text-center text-sm text-stone-500">
            {footer}
          </div>
        ) : null}
      </section>
    </main>
  );
}
