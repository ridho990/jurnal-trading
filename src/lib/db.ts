/**
 * File koneksi dan inisialisasi database SQLite menggunakan modul bawaan
 * Node.js (`node:sqlite` / `DatabaseSync`) dengan SQL mentah.
 *
 * Keunggulan menggunakan `node:sqlite`:
 * - Tidak perlu install `better-sqlite3`, Python, atau C++ Build Tools (zero compile!)
 * - Jalan mulus di Windows, macOS, dan Linux (Node.js 22 LTS & Node.js 25+)
 * - 100% SQL mentah sehingga ideal untuk belajar backend
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * Menyimpan instance database di object `globalThis` selama mode development.
 * Alasannya: Next.js melakukan Hot Reload saat file diubah. Tanpa pola singleton
 * ini, setiap reload bisa membuka koneksi SQLite baru secara berlebihan.
 */
const globalForDb = globalThis as unknown as {
  __jurnalTradingSqliteDb?: DatabaseSync;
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
 * @param db Instance koneksi `DatabaseSync` yang aktif.
 */
function initializeSchema(db: DatabaseSync): void {
  // Mengaktifkan pengecekan Foreign Key di SQLite (secara default mati di SQLite!).
  db.exec("PRAGMA foreign_keys = ON;");

  // WAL (Write-Ahead Logging) meningkatkan performa baca & tulis bersamaan.
  db.exec("PRAGMA journal_mode = WAL;");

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

    -- Tabel 3: Menyimpan rencana & hasil jurnal trading saham milik masing-masing user.
    CREATE TABLE IF NOT EXISTS trades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      symbol TEXT NOT NULL,
      market TEXT NOT NULL DEFAULT 'idx'
        CHECK (market IN ('idx', 'us')),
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
 * Menjalankan sekumpulan query SQL secara atomik di dalam transaksi
 * (`BEGIN` ... `COMMIT`, otomatis `ROLLBACK` jika terjadi error).
 *
 * @param db Instance koneksi `DatabaseSync`.
 * @param work Fungsi sinkron berisi query-query SQL yang harus sukses bersamaan.
 * @returns Nilai kembalian dari fungsi `work`.
 */
export function runInTransaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/**
 * Mengambil instance database SQLite yang sudah siap pakai.
 * Jika koneksi belum pernah dibuat, fungsi ini akan membuat folder `./data`,
 * membuka file database, dan menjalankan `initializeSchema`.
 *
 * @returns Instance `DatabaseSync` dari modul bawaan `node:sqlite`.
 */
export function getDb(): DatabaseSync {
  if (globalForDb.__jurnalTradingSqliteDb) {
    return globalForDb.__jurnalTradingSqliteDb;
  }

  const dbPath = resolveDatabasePath();
  const dbDir = path.dirname(dbPath);

  // Pastikan folder tempat menyimpan file .db sudah ada sebelum dibuka.
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  initializeSchema(db);

  // Simpan instance ke globalThis agar dipakai ulang oleh request berikutnya.
  globalForDb.__jurnalTradingSqliteDb = db;
  return db;
}
