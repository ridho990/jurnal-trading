/**
 * Konfigurasi Vitest untuk menjalankan unit test dan integration test API.
 *
 * `resolve.alias` memetakan `@` ke folder `./src` agar import di dalam file test
 * sama persis dengan import di kode aplikasi.
 */
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    // Jalankan file test secara berurutan agar isolasi database SQLite sementara selalu bersih.
    fileParallelism: false,
    include: ["tests/**/*.test.ts"],
  },
});
