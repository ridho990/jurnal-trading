/**
 * Root Layout Next.js (App Router).
 *
 * Komponen ini membungkus seluruh halaman aplikasi, memuat font Google
 * (`Plus Jakarta Sans` dan `JetBrains Mono`), serta mengatur metadata SEO.
 */
import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

/** Konfigurasi font utama sans-serif untuk teks antarmuka. */
const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  weight: ["400", "500", "600", "700"],
});

/** Konfigurasi font monospace untuk angka harga, rasio R:R, dan label endpoint API. */
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
});

/** Metadata SEO default untuk semua halaman aplikasi. */
export const metadata: Metadata = {
  title: "Jurnal Trading — Perencanaan, Evaluasi & Rekapan (Next.js + Raw SQL)",
  description:
    "Aplikasi Jurnal Trading sederhana dengan Next.js App Router, SQLite (SQL mentah), autentikasi JWT, dan verifikasi email untuk belajar pengembangan backend.",
};

/** Properti komponen RootLayout. */
interface RootLayoutProps {
  children: React.ReactNode;
}

/**
 * Komponen layout akar yang merender tag `<html>` dan `<body>`.
 *
 * @param props Berisi `children` berupa halaman aktif dari App Router.
 * @returns Elemen HTML akar aplikasi.
 */
export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased">
        {children}
      </body>
    </html>
  );
}
