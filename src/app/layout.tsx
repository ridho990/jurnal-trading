/**
 * Root Layout Next.js (App Router).
 *
 * Komponen ini membungkus seluruh halaman aplikasi, memuat font Google
 * (`Plus Jakarta Sans` dan `JetBrains Mono`), serta mengatur metadata SEO
 * dan script ringan untuk mencegah flash tema Light/Dark saat halaman dimuat.
 */
import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter } from "next/font/google";
import "./globals.css";

/** Konfigurasi font utama sans-serif (Inter) yang tajam, netral, dan profesional. */
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

/** Konfigurasi font monospace (IBM Plex Mono) untuk angka harga, rasio R:R, dan metrik PnL. */
const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-ibm-plex-mono",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

/** Metadata SEO default untuk semua halaman aplikasi. */
export const metadata: Metadata = {
  title: "Jurnal Saham — Perencanaan, Evaluasi & Rekapan Trading",
  description:
    "Aplikasi Jurnal Trading Saham (IDX & US) dengan analitik performa, kalkulator Risk:Reward, chart TradingView, dan rekapan eksekusi.",
};

/** Script inisialisasi tema sebelum hydration agar tidak berkedip. */
const THEME_INIT_SCRIPT = `
  try {
    const saved = localStorage.getItem('jurnal_saham_theme');
    if (saved === 'light') {
      document.documentElement.classList.add('light');
    } else {
      document.documentElement.classList.remove('light');
    }
  } catch (e) {}
`;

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
      suppressHydrationWarning
      className={`${inter.variable} ${ibmPlexMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}
