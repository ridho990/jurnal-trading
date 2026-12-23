/**
 * API Route: POST /api/auth/login
 *
 * Alur kerja login:
 * 1. Validasi email dan password dengan Zod (`loginSchema`).
 * 2. Cari user berdasarkan email di tabel `users`.
 * 3. Cocokkan password input dengan `password_hash` menggunakan bcrypt.
 * 4. Jika cocok, buat token JWT baru dan simpan di cookie HttpOnly.
 * 5. Jika salah (baik email tidak ada maupun password salah), kembalikan pesan
 *    umum `401 Unauthorized` agar penyerang tidak bisa menebak email mana yang terdaftar.
 */
import { NextResponse } from "next/server";
import {
  createSessionToken,
  setSessionCookie,
  toPublicUser,
  verifyPassword,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getFirstZodErrorMessage, loginSchema } from "@/lib/validation";
import type { DbUser } from "@/types";

/**
 * Handler HTTP POST untuk autentikasi login pengguna.
 *
 * @param request Objek Request HTTP berisi JSON `{ email, password }`.
 * @returns JSON berisi `user` jika berhasil login.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: getFirstZodErrorMessage(parsed.error) },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;
    const db = getDb();

    const userRow = db
      .prepare(
        `SELECT id, name, email, password_hash, email_verified, email_verified_at, created_at
         FROM users
         WHERE email = ?`
      )
      .get(email) as DbUser | undefined;

    if (!userRow) {
      return NextResponse.json(
        { error: "Email atau password salah." },
        { status: 401 } // 401 Unauthorized: kredensial tidak valid
      );
    }

    const isPasswordValid = await verifyPassword(password, userRow.password_hash);
    if (!isPasswordValid) {
      return NextResponse.json(
        { error: "Email atau password salah." },
        { status: 401 }
      );
    }

    const publicUser = toPublicUser(userRow);
    const jwtToken = await createSessionToken(publicUser);

    const response = NextResponse.json(
      {
        message: "Login berhasil.",
        user: publicUser,
      },
      { status: 200 }
    );

    setSessionCookie(response, jwtToken);
    return response;
  } catch (error) {
    console.error("[POST /api/auth/login] Error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan pada server saat login." },
      { status: 500 }
    );
  }
}
