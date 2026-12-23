/**
 * File definisi tipe TypeScript (shared types) untuk seluruh aplikasi.
 *
 * Dengan menaruh tipe data di satu tempat, baik backend (API Route) maupun
 * frontend (komponen React) punya kontrak data yang konsisten dan aman.
 */

/** Tingkat prioritas yang diperbolehkan untuk sebuah todo. */
export type TodoPriority = "low" | "medium" | "high";

/** Filter status yang dipakai saat menampilkan daftar todo. */
export type TodoStatusFilter = "all" | "active" | "completed";

/**
 * Representasi baris tabel `users` langsung dari SQLite.
 * Catatan: SQLite tidak punya tipe BOOLEAN asli, jadi kolom `email_verified`
 * disimpan sebagai INTEGER (0 = belum, 1 = sudah).
 */
export interface DbUser {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  email_verified: number;
  email_verified_at: string | null;
  created_at: string;
}

/**
 * Representasi data user yang AMAN dikirim ke frontend.
 * `password_hash` sengaja tidak pernah disertakan di sini!
 */
export interface PublicUser {
  id: number;
  name: string;
  email: string;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  createdAt: string;
}

/**
 * Representasi baris tabel `email_verification_tokens` di SQLite.
 * Token asli tidak pernah disimpan; yang disimpan hanya hash SHA-256-nya.
 */
export interface DbVerificationToken {
  id: number;
  user_id: number;
  token_hash: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
}

/** Representasi baris tabel `todos` langsung dari SQLite. */
export interface DbTodo {
  id: number;
  user_id: number;
  title: string;
  description: string;
  priority: TodoPriority;
  is_completed: number;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Representasi data todo dalam format camelCase yang dikirim ke frontend.
 * Mengubah `is_completed` (0/1) menjadi boolean agar lebih nyaman dipakai di React.
 */
export interface TodoItem {
  id: number;
  userId: number;
  title: string;
  description: string;
  priority: TodoPriority;
  isCompleted: boolean;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Ringkasan statistik jumlah todo milik user yang sedang login. */
export interface TodoStats {
  total: number;
  active: number;
  completed: number;
}

/**
 * Payload (isi data) yang disimpan di dalam token JWT.
 * Jangan menaruh data sensitif seperti password di dalam JWT karena
 * isi JWT bisa di-decode (dibaca) oleh siapa saja.
 */
export interface JwtPayload {
  sub: string; // subject: ID user dalam bentuk string
  email: string;
  name: string;
}
