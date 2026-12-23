/**
 * API Route: POST /api/auth/register
 *
 * Alur kerja registrasi user baru:
 * 1. Validasi JSON body menggunakan Zod (`registerSchema`).
 * 2. Cek apakah email sudah terdaftar di tabel `users`.
 * 3. Hash password dengan `bcryptjs` (jangan pernah simpan password asli!).
 * 4. Simpan user baru ke SQLite dengan `INSERT INTO users`.
 * 5. Buat token verifikasi email (SHA-256 disimpan di `email_verification_tokens`).
 * 6. Buat JWT session dan pasang di cookie `HttpOnly`.
 * 7. Kembalikan status `201 Created` beserta profil user (tanpa `password_hash`).
 */
import { NextResponse } from "next/server";
import {
  createSessionToken,
  hashPassword,
  setSessionCookie,
  toPublicUser,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { createEmailVerificationToken } from "@/lib/email-verification";
import { getFirstZodErrorMessage, registerSchema } from "@/lib/validation";
import type { DbUser } from "@/types";

/**
 * Handler HTTP POST untuk mendaftarkan akun baru.
 *
 * @param request Objek Request HTTP berisi JSON `{ name, email, password }`.
 * @returns JSON berisi `user`, `message`, dan `devVerificationUrl` (saat mode dev).
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: getFirstZodErrorMessage(parsed.error) },
        { status: 400 } // 400 Bad Request: input tidak valid
      );
    }

    const { name, email, password } = parsed.data;
    const db = getDb();

    // Cek duplikasi email dengan parameterized query `?` (anti SQL Injection).
    const existingUser = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(email) as { id: number } | undefined;

    if (existingUser) {
      return NextResponse.json(
        { error: "Email tersebut sudah terdaftar. Silakan masuk (login)." },
        { status: 409 } // 409 Conflict: data unik sudah ada
      );
    }

    const passwordHash = await hashPassword(password);

    // Masukkan user baru ke tabel `users` dan ambil ID hasil AUTOINCREMENT.
    const insertResult = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, email_verified)
         VALUES (?, ?, ?, 0)`
      )
      .run(name, email, passwordHash);

    const newUserId = Number(insertResult.lastInsertRowid);

    const userRow = db
      .prepare(
        `SELECT id, name, email, password_hash, email_verified, email_verified_at, created_at
         FROM users
         WHERE id = ?`
      )
      .get(newUserId) as DbUser;

    const publicUser = toPublicUser(userRow);

    // Buat link verifikasi email. Origin dipakai supaya URL cocok dengan port lokal.
    const origin = new URL(request.url).origin;
    const verification = createEmailVerificationToken(publicUser.id, publicUser.email, origin);

    // Terbitkan JWT session agar user langsung masuk ke aplikasi.
    const jwtToken = await createSessionToken(publicUser);

    const response = NextResponse.json(
      {
        message: "Akun berhasil dibuat! Silakan verifikasi email kamu.",
        user: publicUser,
        // Hanya tampilkan URL verifikasi di non-production untuk mempermudah belajar lokal.
        devVerificationUrl:
          process.env.NODE_ENV !== "production" ? verification.verificationUrl : undefined,
      },
      { status: 201 } // 201 Created: resource baru berhasil dibuat
    );

    setSessionCookie(response, jwtToken);
    return response;
  } catch (error) {
    console.error("[POST /api/auth/register] Error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan pada server saat mendaftar." },
      { status: 500 } // 500 Internal Server Error
    );
  }
}
