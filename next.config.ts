/**
 * File konfigurasi Next.js.
 *
 * `serverExternalPackages` memberi tahu Next.js agar tidak mem-bundle
 * modul native C++ seperti `better-sqlite3`, melainkan memuatnya langsung
 * dari Node.js saat server berjalan.
 */
import type { NextConfig } from "next";

/** Objek konfigurasi utama Next.js. */
const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
