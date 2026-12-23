/**
 * Helper database sementara khusus untuk pengujian (testing).
 *
 * Prinsip penting testing:
 * Test tidak boleh menyentuh database asli (`./data/journal.db`).
 * Helper ini membuat file SQLite terisolasi di folder OS temp (`/tmp/...`),
 * mereset singleton `globalThis.__jurnalTradingSqliteDb`, dan membersihkan file tersebut
 * setelah selesai.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { getDb } from "@/lib/db";

/** Referensi ke object singleton internal yang dipakai `src/lib/db.ts`. */
const globalForDb = globalThis as unknown as {
  __jurnalTradingSqliteDb?: Database.Database;
};

/** Menyimpan path database sementara yang sedang dipakai test aktif. */
let activeTempDbPath: string | null = null;

/**
 * Menutup koneksi SQLite yang aktif lalu menghapus file sementara jika masih ada.
 */
export function cleanupTestDatabase(): void {
  if (globalForDb.__jurnalTradingSqliteDb) {
    globalForDb.__jurnalTradingSqliteDb.close();
    globalForDb.__jurnalTradingSqliteDb = undefined;
  }

  if (activeTempDbPath) {
    const dir = path.dirname(activeTempDbPath);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    activeTempDbPath = null;
  }
}

/**
 * Menyiapkan database SQLite kosong baru khusus untuk satu test case.
 *
 * @returns Instance koneksi database SQLite sementara yang siap dipakai.
 */
export function setupTestDatabase(): Database.Database {
  cleanupTestDatabase();

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "jurnal-trading-test-"));
  activeTempDbPath = path.join(tempDir, "test.db");
  process.env.DATABASE_PATH = activeTempDbPath;
  process.env.JWT_SECRET = "test-jwt-secret-key-minimal-32-karakter-aman";

  return getDb();
}
