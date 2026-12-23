# TugasKu — Belajar Backend Todo List dengan Next.js + SQL Mentah

Proyek ini dibuat khusus sebagai bahan belajar bagaimana **backend web modern** dibangun dari nol menggunakan **Next.js (App Router, TypeScript)**, **SQLite dengan SQL mentah (`better-sqlite3`)**, **autentikasi JWT (`jose`)**, **verifikasi email**, **Tailwind CSS**, dan **automated testing (Vitest)**.

Seluruh file, fungsi, method, interface, dan query SQL di dalam proyek ini dilengkapi komentar penjelasan dalam bahasa Indonesia.

## Fitur Utama

- **Registrasi & Login** dengan password hashing (`bcryptjs`)
- **Session JWT (`jose`, HS256)** disimpan di cookie `HttpOnly` yang aman
- **Verifikasi Email** dengan token acak yang di-hash `SHA-256` di SQLite + transaksi atomik (`used_at` & `email_verified`)
  - *Mode belajar lokal:* karena belum memakai server SMTP, link verifikasi ditampilkan langsung di UI (setelah daftar / klik "Kirim Ulang Link") dan dicetak di terminal server.
- **CRUD Todo List lengkap** (`GET`, `POST`, `PATCH`, `DELETE`) dengan filter status, prioritas, pencarian, dan statistik agregasi SQL
- **Proteksi API**:
  - `401 Unauthorized` jika belum login
  - `403 Forbidden` jika sudah login tapi email belum diverifikasi (saat mencoba tambah/edit/hapus todo)
  - `WHERE id = ? AND user_id = ?` di setiap query agar user tidak bisa mengakses data milik user lain
- **Automated Testing** dengan Vitest (20 test mencakup validasi, auth/JWT, verifikasi email, skema SQLite, dan end-to-end API route)

## Struktur Folder Penting

```text
src/
├── types/index.ts                       # Kontrak tipe data TypeScript (DbUser, PublicUser, TodoItem, dll.)
├── lib/
│   ├── db.ts                            # Koneksi SQLite & skema SQL mentah (3 tabel + index)
│   ├── auth.ts                          # bcrypt, JWT sign/verify, HttpOnly cookie, getCurrentUser()
│   ├── email-verification.ts            # Pembuatan & verifikasi token email (SHA-256 + transaksi)
│   ├── validation.ts                    # Validasi input request dengan Zod
│   └── mappers.ts                       # Konversi baris SQLite (snake_case) ke JSON frontend (camelCase)
├── app/
│   ├── api/
│   │   ├── auth/
│   │   │   ├── register/route.ts        # POST   /api/auth/register
│   │   │   ├── login/route.ts           # POST   /api/auth/login
│   │   │   ├── logout/route.ts          # POST   /api/auth/logout
│   │   │   ├── me/route.ts              # GET    /api/auth/me
│   │   │   ├── verify-email/route.ts    # POST   /api/auth/verify-email
│   │   │   └── resend-verification/route.ts # POST /api/auth/resend-verification
│   │   └── todos/
│   │       ├── route.ts                 # GET & POST /api/todos
│   │       └── [id]/route.ts            # GET, PATCH, DELETE /api/todos/[id]
│   ├── login/page.tsx                   # Halaman login
│   ├── register/page.tsx                # Halaman daftar akun
│   ├── verify-email/page.tsx            # Halaman verifikasi email (?token=...)
│   ├── todos/page.tsx                   # Halaman utama todo (dilindungi di server)
│   └── page.tsx                         # Beranda
└── components/
    ├── AuthShell.tsx                    # Layout kartu bersama untuk auth pages
    └── TodoWorkspace.tsx                # Antarmuka CRUD Todo List interaktif
tests/
├── helpers/test-db.ts                   # SQLite sementara terisolasi khusus testing
├── validation.test.ts                   # Unit test schema Zod
├── auth.test.ts                         # Unit test bcrypt & JWT
├── email-verification.test.ts           # Integration test token & transaksi verifikasi
├── todos-db.test.ts                     # Test skema SQLite, foreign key, & mapper
└── api-routes.test.ts                   # End-to-end test seluruh endpoint API
```

## Cara Menjalankan Secara Lokal

1. Salin contoh environment variable (opsional saat development lokal):
   ```bash
   cp .env.example .env.local
   ```
2. Install dependency:
   ```bash
   npm install
   ```
3. Jalankan development server:
   ```bash
   npm run dev
   ```
4. Buka `http://localhost:3000` di browser. File database SQLite akan dibuat otomatis di `./data/todo.db`.

## Menjalankan Testing

```bash
npm test
```

Atau mode watch saat sedang mengubah kode:

```bash
npm run test:watch
```

## Catatan Deploy (Vercel + Database Cloud)

Saat deploy ke **Vercel**, frontend dan API Route Next.js ikut ter-deploy bersama. Namun file SQLite lokal (`./data/todo.db`) **tidak** bisa dipakai di Vercel karena disk serverless bersifat sementara (*ephemeral*).

Solusi yang direkomendasikan:
1. **Turso (libSQL / SQLite cloud)** — tetap bisa memakai sintaks SQLite yang sama.
2. **Neon atau Supabase (PostgreSQL cloud)** — paling umum dipakai di industri.

Karena seluruh koneksi database dipusatkan di `src/lib/db.ts`, proses migrasi ke database cloud nanti cukup berfokus pada file tersebut.
