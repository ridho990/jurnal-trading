/**
 * API Route: GET /api/auth/me
 *
 * Mengembalikan data profil user yang sedang login berdasarkan cookie JWT.
 * Endpoint ini berguna saat frontend pertama kali dimuat untuk mengecek
 * apakah user sudah login dan apakah email-nya sudah terverifikasi.
 */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

/**
 * Handler HTTP GET untuk mengambil profil user yang terautentikasi.
 *
 * @returns JSON berisi `user` (200) atau pesan error (401).
 */
export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Belum login. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    return NextResponse.json({ user }, { status: 200 });
  } catch (error) {
    console.error("[GET /api/auth/me] Error:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data profil pengguna." },
      { status: 500 }
    );
  }
}
