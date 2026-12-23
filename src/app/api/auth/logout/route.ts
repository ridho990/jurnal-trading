/**
 * API Route: POST /api/auth/logout
 *
 * Menghapus cookie `jurnal_trading_session` yang menyimpan JWT sehingga browser
 * tidak lagi mengirimkan session autentikasi pada request berikutnya.
 */
import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

/**
 * Handler HTTP POST untuk keluar (logout) dari sesi saat ini.
 *
 * @returns JSON konfirmasi logout.
 */
export async function POST() {
  const response = NextResponse.json(
    { message: "Logout berhasil." },
    { status: 200 }
  );

  clearSessionCookie(response);
  return response;
}
