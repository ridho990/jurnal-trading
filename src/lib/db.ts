/**
 * File koneksi dan inisialisasi database SQLite menggunakan SQL mentah.
 *
 * Semua koneksi database sengaja dipusatkan di satu file ini supaya:
 * 1. Saat belajar, kamu bisa melihat struktur tabel SQL asli dengan jelas.
 * 2. Saat nanti mau deploy ke cloud (misalnya Turso / PostgreSQL),
 *    kamu hanya perlu menyesuaikan bagian koneksi di file ini.
 */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

/**
 * Menyimpan instance database di object `globalThis` selama mode development.
 * Alasannya: Next.js melakukan Hot Reload saat file diubah. Tanpa pola singleton
 * ini, setiap reload bisa membuka koneksi SQLite baru secara berlebihan.
 */
const globalForDb = globalThis as unknown as {
  __jurnalTradingSqliteDb?: Database.Database;
};

/**
 * Menentukan lokasi file database SQLite.
 * Mengambil nilai dari environment variable `DATABASE_PATH` jika tersedia,
 * atau menggunakan default `./data/journal.db` di dalam root proyek.
 */
function resolveDatabasePath(): string {
  const configuredPath = process.env.DATABASE_PATH?.trim();
  if (configuredPath) {
    return path.isAbsolute(configuredPath)
      ? configuredPath
      : path.join(/*turbopackIgnore: true*/ process.cwd(), configuredPath);
  }
  return path.join(process.cwd(), "data", "journal.db");
}

/**
 * Membuat tabel-tabel utama jika belum ada (idempotent).
 * Aman dipanggil berkali-kali karena memakai `CREATE TABLE IF NOT EXISTS`.
 *
 * @param db Instance koneksi `better-sqlite3` yang aktif.
 */
function initializeSchema(db: Database.Database): void {
  // Mengaktifkan pengecekan Foreign Key di SQLite (secara default mati di SQLite!).
  db.pragma("foreign_keys = ON");

  // WAL (Write-Ahead Logging) meningkatkan performa baca & tulis bersamaan.
  db.pragma("journal_mode = WAL");

  // Menjalankan SQL mentah untuk membuat 3 tabel + index pendukung.
  db.exec(`
    -- Tabel 1: Menyimpan data akun pengguna (trader).
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      email_verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Tabel 2: Menyimpan token verifikasi email (yang disimpan adalah HASH SHA-256).
    -- ON DELETE CASCADE artinya jika user dihapus, semua token miliknya ikut terhapus.
    CREATE TABLE IF NOT EXISTS email_verification_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- Index agar pencarian token berdasarkan user_id menjadi cepat.
    CREATE INDEX IF NOT EXISTS idx_verification_tokens_user_id
      ON email_verification_tokens(user_id);

    -- Tabel 3: Menyimpan rencana & hasil jurnal trading milik masing-masing user.
    CREATE TABLE IF NOT EXISTS trades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      symbol TEXT NOT NULL,
      market TEXT NOT NULL DEFAULT 'stock'
        CHECK (market IN ('stock', 'crypto', 'forex', 'commodity')),
      direction TEXT NOT NULL
        CHECK (direction IN ('long', 'short')),
      status TEXT NOT NULL DEFAULT 'planned'
        CHECK (status IN ('planned', 'executed', 'closed', 'cancelled')),
      support_level REAL,
      resistance_level REAL,
      entry_price REAL NOT NULL,
      stop_loss REAL NOT NULL,
      take_profit REAL NOT NULL,
      risk_amount REAL,
      position_size REAL,
      risk_reward_ratio REAL NOT NULL,
      setup_notes TEXT NOT NULL DEFAULT '',
      outcome TEXT
        CHECK (outcome IN ('win', 'loss', 'breakeven') OR outcome IS NULL),
      exit_price REAL,
      pnl_amount REAL,
      pnl_percent REAL,
      review_notes TEXT NOT NULL DEFAULT '',
      planned_at TEXT NOT NULL DEFAULT (datetime('now')),
      executed_at TEXT,
      closed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- Index gabungan agar filter jurnal berdasarkan user, status, dan hasil cepat.
    CREATE INDEX IF NOT EXISTS idx_trades_user_status
      ON trades(user_id, status);

    CREATE INDEX IF NOT EXISTS idx_trades_user_outcome
      ON trades(user_id, outcome);

    CREATE INDEX IF NOT EXISTS idx_trades_user_market
      ON trades(user_id, market);
  `);
}

/**
 * Mengambil instance database SQLite yang sudah siap pakai.
 * Jika koneksi belum pernah dibuat, fungsi ini akan membuat folder `./data`,
 * membuka file database, dan menjalankan `initializeSchema`.
 *
 * @returns Instance `Database.Database` dari `better-sqlite3`.
 */
export function getDb(): Database.Database {
  if (globalForDb.__jurnalTradingSqliteDb) {
    return globalForDb.__jurnalTradingSqliteDb;
  }

  const dbPath = resolveDatabasePath();
  const dbDir = path.dirname(dbPath);

  // Pastikan folder tempat menyimpan file .db sudah ada sebelum dibuka.
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const db = new Database(dbPath);
  initializeSchema(db);

  // Simpan instance ke globalThis agar dipakai ulang oleh request berikutnya.
  globalForDb.__jurnalTradingSqliteDb = db;
  return db;
}
