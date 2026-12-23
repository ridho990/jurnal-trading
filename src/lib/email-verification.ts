/**
 * Modul verifikasi email:
 * - Membuat token acak kriptografis yang dikirim ke user
 * - Meng-hash token dengan SHA-256 sebelum disimpan ke SQLite
 *   (supaya kalau database bocor, penyerang tetap tidak bisa pakai tokennya)
 * - Memvalidasi token dan menandai email user sebagai terverifikasi
 *   di dalam satu transaksi SQLite
 */
import crypto from "node:crypto";
import type { DbVerificationToken } from "@/types";
import { getDb } from "./db";

/** Lama masa berlaku link verifikasi email: 24 jam (dalam milidetik). */
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24;

/** Tipe hasil saat membuat token verifikasi baru. */
export interface VerificationLinkResult {
  rawToken: string;
  verificationUrl: string;
  expiresAt: string;
}

/** Tipe hasil saat memproses verifikasi email dari token. */
export type VerifyEmailResult =
  | { ok: true; userId: number }
  | { ok: false; reason: "invalid" | "used" | "expired" };

/**
 * Menghasilkan hash SHA-256 berbentuk hex dari sebuah string token.
 *
 * @param rawToken Token acak asli yang dikirim lewat URL verifikasi.
 * @returns String hash SHA-256 sepanjang 64 karakter hex.
 */
export function hashVerificationToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Menentukan base URL aplikasi untuk menyusun link verifikasi email.
 *
 * @param requestOrigin Origin dari request saat ini (opsional), misalnya `http://localhost:3000`.
 * @returns Base URL tanpa garis miring di akhir.
 */
function resolveAppBaseUrl(requestOrigin?: string): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, "");
  }
  if (requestOrigin) {
    return requestOrigin.replace(/\/+$/, "");
  }
  return "http://localhost:3000";
}

/**
 * Membuat token verifikasi email baru untuk seorang user dan menyimpannya ke SQLite.
 * Token lama yang belum dipakai akan ditandai sudah tidak aktif agar hanya token
 * terbaru yang berlaku.
 *
 * @param userId ID user pemilik email yang akan diverifikasi.
 * @param email Alamat email user (dipakai untuk log preview di mode development).
 * @param requestOrigin Origin request agar link lokal cocok dengan port yang dibuka user.
 * @returns Informasi token mentah, URL verifikasi lengkap, dan waktu kedaluwarsa.
 */
export function createEmailVerificationToken(
  userId: number,
  email: string,
  requestOrigin?: string
): VerificationLinkResult {
  const db = getDb();

  // 32 byte acak -> 64 karakter hex yang sangat sulit ditebak.
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashVerificationToken(rawToken);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS).toISOString();

  // Gunakan transaksi agar pembatalan token lama & pembuatan token baru bersifat atomik.
  const rotateToken = db.transaction(() => {
    db.prepare(
      `UPDATE email_verification_tokens
       SET used_at = datetime('now')
       WHERE user_id = ? AND used_at IS NULL`
    ).run(userId);

    db.prepare(
      `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
       VALUES (?, ?, ?)`
    ).run(userId, tokenHash, expiresAt);
  });

  rotateToken();

  const baseUrl = resolveAppBaseUrl(requestOrigin);
  const verificationUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;

  // Karena aplikasi belajar ini belum memakai server SMTP (seperti Resend/Gmail),
  // kita cetak link verifikasinya ke console server agar mudah diuji.
  console.info(
    `[Email Verification Preview] Untuk: ${email} | Link: ${verificationUrl}`
  );

  return { rawToken, verificationUrl, expiresAt };
}

/**
 * Memverifikasi token dari link email dan mengubah `users.email_verified = 1`.
 *
 * Seluruh pembaruan tabel dilakukan di dalam transaksi SQLite:
 * 1. Tandai token sudah dipakai (`used_at`)
 * 2. Update status `email_verified` dan `email_verified_at` pada tabel `users`
 *
 * @param rawToken Token mentah yang diterima dari query URL `/verify-email?token=...`.
 * @returns Status keberhasilan beserta ID user, atau alasan kegagalan.
 */
export function consumeEmailVerificationToken(rawToken: string): VerifyEmailResult {
  const db = getDb();
  const tokenHash = hashVerificationToken(rawToken.trim());

  const tokenRow = db
    .prepare(
      `SELECT id, user_id, token_hash, expires_at, used_at, created_at
       FROM email_verification_tokens
       WHERE token_hash = ?`
    )
    .get(tokenHash) as DbVerificationToken | undefined;

  if (!tokenRow) {
    return { ok: false, reason: "invalid" };
  }

  if (tokenRow.used_at !== null) {
    return { ok: false, reason: "used" };
  }

  const expiresAtMs = Date.parse(tokenRow.expires_at);
  if (Number.isNaN(expiresAtMs) || expiresAtMs < Date.now()) {
    return { ok: false, reason: "expired" };
  }

  // Transaksi memastikan kedua UPDATE sukses bersamaan (atau rollback semua jika error).
  const markVerified = db.transaction((tokenId: number, userId: number) => {
    db.prepare(
      `UPDATE email_verification_tokens
       SET used_at = datetime('now')
       WHERE id = ?`
    ).run(tokenId);

    db.prepare(
      `UPDATE users
       SET email_verified = 1,
           email_verified_at = datetime('now')
       WHERE id = ?`
    ).run(userId);
  });

  markVerified(tokenRow.id, tokenRow.user_id);

  return { ok: true, userId: tokenRow.user_id };
}
