/**
 * Modul autentikasi:
 * - Hashing & verifikasi password menggunakan `bcryptjs`
 * - Pembuatan & verifikasi token JWT menggunakan `jose`
 * - Pengaturan cookie HttpOnly yang aman
 * - Helper untuk mengambil data user yang sedang login dari request
 */
import bcrypt from "bcryptjs";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { DbUser, JwtPayload, PublicUser } from "@/types";
import { getDb } from "./db";

/** Nama cookie tempat token JWT disimpan di browser. */
export const SESSION_COOKIE_NAME = "jurnal_trading_session";

/** Masa berlaku session JWT: 7 hari (dalam detik untuk cookie). */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

/** Jumlah putaran salt untuk bcrypt (10 adalah standar aman dan cepat). */
const BCRYPT_SALT_ROUNDS = 10;

/**
 * Mengambil kunci rahasia JWT sebagai `Uint8Array` (format yang diminta `jose`).
 *
 * Di production wajib mengatur `JWT_SECRET` di environment variable.
 * Di mode development lokal, fallback dipakai agar proyek langsung jalan
 * tanpa setup tambahan, disertai peringatan di console server.
 */
function getJwtSecretKey(): Uint8Array {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return new TextEncoder().encode(envSecret);
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Environment variable JWT_SECRET wajib diisi di production.");
  }

  return new TextEncoder().encode("dev-only-jwt-secret-ganti-sebelum-deploy-ke-production");
}

/**
 * Mengubah data user mentah dari SQLite (`DbUser`) menjadi format aman (`PublicUser`).
 * Fungsi ini memastikan `password_hash` tidak pernah bocor ke response API.
 *
 * @param row Baris data user dari tabel `users`.
 * @returns Objek user yang aman dikirim ke frontend.
 */
export function toPublicUser(row: DbUser): PublicUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.email_verified === 1,
    emailVerifiedAt: row.email_verified_at,
    createdAt: row.created_at,
  };
}

/**
 * Meng-hash password asli menggunakan algoritma bcrypt sebelum disimpan ke database.
 * Password tidak pernah disimpan dalam bentuk teks biasa (plaintext).
 *
 * @param plainPassword Password yang diketik pengguna.
 * @returns String hash bcrypt yang aman disimpan di kolom `password_hash`.
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, BCRYPT_SALT_ROUNDS);
}

/**
 * Membandingkan password yang diketik saat login dengan hash di database.
 *
 * @param plainPassword Password yang diketik pengguna saat login.
 * @param passwordHash Hash bcrypt yang tersimpan di tabel `users`.
 * @returns `true` jika cocok, `false` jika tidak cocok.
 */
export async function verifyPassword(
  plainPassword: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}

/**
 * Membuat token JWT yang ditandatangani dengan algoritma HS256.
 *
 * @param user Objek user publik yang identitasnya akan disimpan di token.
 * @returns String JWT (format: `header.payload.signature`).
 */
export async function createSessionToken(user: PublicUser): Promise<string> {
  const payload: JwtPayload = {
    sub: String(user.id),
    email: user.email,
    name: user.name,
  };

  return new SignJWT({ email: payload.email, name: payload.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecretKey());
}

/**
 * Memverifikasi tanda tangan dan masa berlaku token JWT.
 *
 * @param token String JWT dari cookie request.
 * @returns Payload JWT jika valid, atau `null` jika tidak valid/kedaluwarsa.
 */
export async function verifySessionToken(token: string): Promise<JwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey(), {
      algorithms: ["HS256"],
    });

    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string"
    ) {
      return null;
    }

    return {
      sub: payload.sub,
      email: payload.email,
      name: payload.name,
    };
  } catch {
    return null;
  }
}

/**
 * Menyimpan token JWT ke dalam cookie HttpOnly pada response API.
 * - `httpOnly: true` mencegah JavaScript di browser membaca token (proteksi XSS).
 * - `sameSite: "lax"` membantu melindungi dari serangan CSRF.
 * - `secure: true` aktif otomatis saat production (HTTPS).
 *
 * @param response Objek `NextResponse` yang akan dikembalikan ke browser.
 * @param token Token JWT hasil `createSessionToken`.
 */
export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

/**
 * Menghapus cookie session JWT (digunakan saat logout).
 *
 * @param response Objek `NextResponse` yang akan dikembalikan ke browser.
 */
export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

/**
 * Mengambil data user yang sedang login dari cookie JWT, lalu memvalidasinya
 * kembali ke tabel `users` di SQLite.
 *
 * Mengambil ulang dari database memastikan status terbaru (misalnya
 * `email_verified` yang baru saja berubah menjadi 1) selalu akurat.
 *
 * @returns Objek `PublicUser` jika terautentikasi, atau `null` jika belum login.
 */
export async function getCurrentUser(): Promise<PublicUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  const payload = await verifySessionToken(token);
  if (!payload) {
    return null;
  }

  const userId = Number(payload.sub);
  if (!Number.isInteger(userId) || userId <= 0) {
    return null;
  }

  const db = getDb();
  // Query menggunakan placeholder `?` untuk mencegah SQL Injection!
  const userRow = db
    .prepare(
      `SELECT id, name, email, password_hash, email_verified, email_verified_at, created_at
       FROM users
       WHERE id = ?`
    )
    .get(userId) as DbUser | undefined;

  if (!userRow) {
    return null;
  }

  return toPublicUser(userRow);
}
