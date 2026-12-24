/**
 * Komponen tombol kecil untuk mengganti tema **Dark Mode (Gelap)** dan
 * **Light Mode (Terang)** di halaman publik (`/`, `/login`, `/register`, `/verify-email`).
 *
 * Pilihan tema disimpan di `localStorage` dengan kunci `jurnal_saham_theme`
 * agar tetap konsisten saat pengguna berpindah halaman atau masuk ke Dashboard.
 */
"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

/** Properti opsional untuk mengatur posisi/kelas tambahan `ThemeToggle`. */
interface ThemeToggleProps {
  className?: string;
}

/**
 * Merender tombol toggle tema gelap / terang yang ringkas.
 *
 * @param props Berisi `className` opsional.
 * @returns Tombol ikon bulat bergaya obsidian.
 */
export function ThemeToggle({ className = "" }: ThemeToggleProps) {
  const [isDark, setIsDark] = useState(true);

  // Sinkronkan ikon dengan tema aktif di elemen <html> saat mount.
  useEffect(() => {
    setIsDark(!document.documentElement.classList.contains("light"));
  }, []);

  /** Membalik status tema dan menyimpannya ke `localStorage`. */
  function handleToggle() {
    const nextIsDark = !isDark;
    setIsDark(nextIsDark);
    document.documentElement.classList.toggle("light", !nextIsDark);
    try {
      localStorage.setItem("jurnal_saham_theme", nextIsDark ? "dark" : "light");
    } catch {
      // Abaikan jika browser memblokir penyimpanan lokal.
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? "Ubah ke mode terang" : "Ubah ke mode gelap"}
      title={isDark ? "Mode Terang" : "Mode Gelap"}
      className={`inline-flex cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] ${className}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-amber-400" />
      ) : (
        <Moon className="h-4 w-4 text-cyan-600" />
      )}
    </button>
  );
}
