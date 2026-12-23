/**
 * Halaman Beranda (`/`).
 *
 * Ini adalah Server Component: Next.js menjalankannya di server sebelum HTML
 * dikirim ke browser. Jika user sudah login (memiliki cookie JWT valid),
 * langsung arahkan ke `/todos`.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

/** Daftar ringkas fitur backend yang ditampilkan di halaman beranda. */
const LEARNING_HIGHLIGHTS = [
  {
    title: "SQLite + SQL Mentah",
    description:
      "Query CREATE, SELECT, INSERT, UPDATE, dan DELETE ditulis langsung dengan parameterized query (?).",
    tag: "src/lib/db.ts",
  },
  {
    title: "Autentikasi JWT",
    description:
      "Password di-hash dengan bcrypt, sesi disimpan di token JWT HS256 dalam cookie HttpOnly yang aman.",
    tag: "src/lib/auth.ts",
  },
  {
    title: "Verifikasi Email",
    description:
      "Token acak di-hash SHA-256 sebelum disimpan di database, lalu diverifikasi lewat transaksi SQLite.",
    tag: "src/lib/email-verification.ts",
  },
];

/**
 * Komponen halaman beranda.
 *
 * @returns Landing page sederhana atau redirect ke `/todos` jika sudah login.
 */
export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/todos");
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
              <path d="M9 11l3 3L22 4" />
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </svg>
          </span>
          <span className="text-lg font-bold tracking-tight text-stone-900">
            TugasKu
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
          Kelola tugas harian sambil belajar backend Next.js.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-stone-600">
          Aplikasi Todo List full-stack dengan SQLite (SQL mentah), autentikasi
          JWT, verifikasi email, dan komentar kode lengkap di setiap fungsi agar
          mudah dipelajari.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/register"
            className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
          >
            Mulai Buat Akun
          </Link>
          <Link
            href="/login"
            className="rounded-xl border border-stone-200 bg-white px-6 py-3 text-sm font-semibold text-stone-800 shadow-sm transition-colors hover:bg-stone-100"
          >
            Saya Sudah Punya Akun
          </Link>
        </div>

        {/* Ringkasan konsep backend */}
        <div className="mt-16 grid gap-5 text-left sm:grid-cols-3">
          {LEARNING_HIGHLIGHTS.map((item) => (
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
