# Jurnal Trading — Belajar Backend dengan Next.js + SQL Mentah

Aplikasi **Jurnal & Perencanaan Trading** full-stack yang dibuat sebagai bahan belajar pengembangan backend menggunakan **Next.js (App Router, TypeScript)**, **SQLite dengan SQL mentah (`better-sqlite3`)**, **autentikasi JWT (`jose`)**, **verifikasi email**, **Tailwind CSS**, dan **automated testing (Vitest)**.

Seluruh file, fungsi, method, interface, dan query SQL di dalam proyek ini dilengkapi komentar penjelasan dalam bahasa Indonesia.

## Fitur Utama

- **Perencanaan Trading (`planned`):**
  - Simpan simbol/ticker, pasar (`Saham`, `Crypto`, `Forex`, `Komoditas`), arah posisi (`LONG` / `SHORT`)
  - Catat area **Support**, **Resistance**, **Entry**, **Stop Loss (SL)**, **Take Profit (TP)**, nominal risiko (`1R`), ukuran posisi, dan catatan setup
  - Validasi logika urutan harga (LONG: `SL < Entry < TP`, SHORT: `TP < Entry < SL`)
  - Rasio **Risk:Reward (R:R)** dihitung otomatis di frontend (live preview) **dan** backend
- **Eksekusi & Pencatatan Hasil (`executed` → `closed`):**
  - Tandai rencana sebagai berjalan (`executed`) atau batal (`cancelled`)
  - Catat harga keluar (`exitPrice`), opsional **PnL bersih manual** (setelah fee broker), dan catatan evaluasi pasca-trade
  - Backend menghitung otomatis **Profit (`win`)**, **Minus (`loss`)**, atau **BEP (`breakeven`)**, persentase PnL, nominal PnL, dan R-multiple
- **Rekapan Performa (`/api/trades/summary`):**
  - Query agregasi SQL mentah (`COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `GROUP BY`)
  - **Win Rate (%)**, **Total PnL**, **Profit Factor**, **R:R Rata-rata**, trade terbaik/terburuk
  - **Kurva Ekuitas (PnL kumulatif)** dan **Rekapan per Jenis Pasar**
- **Autentikasi & Keamanan:**
  - Registrasi & Login dengan password hashing (`bcryptjs`)
  - Session JWT (`jose`, `HS256`) di cookie `HttpOnly` (`jurnal_trading_session`)
  - Verifikasi Email dengan token acak yang di-hash `SHA-256` di SQLite + transaksi atomik
  - *Mode belajar lokal:* link verifikasi ditampilkan langsung di UI setelah daftar / klik "Kirim Ulang Link" serta dicetak di terminal server
  - `401 Unauthorized` jika belum login, `403 Forbidden` jika email belum diverifikasi, dan `AND user_id = ?` di semua query
- **Automated Testing (Vitest):** 28 test mencakup validasi, kalkulasi R:R & PnL, auth/JWT, verifikasi email, skema SQLite, dan end-to-end API route.

## Struktur Folder Penting

```text
src/
├── types/index.ts                       # Kontrak tipe data TypeScript (DbTrade, TradeItem, TradeSummary, dll.)
├── lib/
│   ├── db.ts                            # Koneksi SQLite & skema SQL mentah (users, tokens, trades)
│   ├── trade-math.ts                    # Pure functions: validasi SL/Entry/TP, R:R, PnL & outcome
│   ├── auth.ts                          # bcrypt, JWT sign/verify, HttpOnly cookie, getCurrentUser()
│   ├── email-verification.ts            # Token verifikasi email (SHA-256 + transaksi SQLite)
│   ├── validation.ts                    # Validasi input request dengan Zod
│   └── mappers.ts                       # Konversi baris SQLite (snake_case) ke JSON frontend (camelCase)
├── app/
│   ├── api/
│   │   ├── auth/                        # register, login, logout, me, verify-email, resend-verification
│   │   └── trades/
│   │       ├── route.ts                 # GET & POST /api/trades
│   │       ├── [id]/route.ts            # GET, PATCH, DELETE /api/trades/[id]
│   │       └── summary/route.ts         # GET /api/trades/summary (agregasi SQL rekapan)
│   ├── login/page.tsx
│   ├── register/page.tsx
│   ├── verify-email/page.tsx
│   ├── journal/page.tsx                 # Halaman utama Jurnal Trading (protected)
│   └── page.tsx                         # Beranda
└── components/
    ├── AuthShell.tsx
    └── JournalWorkspace.tsx             # Form rencana, live R:R, catat hasil, rekapan & kurva ekuitas
tests/
├── helpers/test-db.ts
├── validation.test.ts
├── trade-math.test.ts
├── auth.test.ts
├── email-verification.test.ts
├── trades-db.test.ts
└── api-routes.test.ts
```

## Cara Menjalankan Secara Lokal

```bash
cp .env.example .env.local
npm install
npm run dev
```

Buka `http://localhost:3000`. Database SQLite dibuat otomatis di `./data/journal.db`.

## Menjalankan Testing

```bash
npm test
```

## Catatan Deploy (Vercel + Database Cloud)

Di **Vercel**, frontend dan API Route Next.js ikut ter-deploy bersamaan. Namun file SQLite lokal (`./data/journal.db`) bersifat sementara di serverless, sehingga perlu database cloud seperti **Turso (libSQL / SQLite cloud)** atau **Neon / Supabase (PostgreSQL)**. Seluruh koneksi database dipusatkan di `src/lib/db.ts`.
