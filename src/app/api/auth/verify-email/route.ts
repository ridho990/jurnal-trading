/**
 * API Route: POST /api/auth/verify-email
 *
 * Menerima `{ token }` dari halaman `/verify-email?token=...`, lalu
 * mencocokkan hash SHA-256-nya di tabel `email_verification_tokens`.
 * Jika valid, belum dipakai, dan belum kedaluwarsa, status `email_verified`
 * user akan diubah menjadi `1` di SQLite.
 */
import { NextResponse } from "next/server";
import { consumeEmailVerificationToken } from "@/lib/email-verification";
import { getFirstZodErrorMessage, verifyEmailSchema } from "@/lib/validation";

/**
 * Peta pesan error berdasarkan alasan kegagalan verifikasi token.
 */
const VERIFY_ERROR_MESSAGES: Record<"invalid" | "used" | "expired", string> = {
  invalid: "Token verifikasi tidak ditemukan atau tidak valid.",
  used: "Link verifikasi ini sudah pernah digunakan sebelumnya.",
  expired: "Link verifikasi sudah kedaluwarsa. Silakan kirim ulang link baru.",
};

/**
 * Handler HTTP POST untuk memproses verifikasi email dari token.
 *
 * @param request Objek Request HTTP berisi JSON `{ token }`.
 * @returns JSON konfirmasi keberhasilan (200) atau pesan error (400).
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = verifyEmailSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: getFirstZodErrorMessage(parsed.error) },
        { status: 400 }
      );
    }

    const result = consumeEmailVerificationToken(parsed.data.token);

    if (!result.ok) {
      return NextResponse.json(
        { error: VERIFY_ERROR_MESSAGES[result.reason], reason: result.reason },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { message: "Email berhasil diverifikasi! Sekarang semua fitur Jurnal Trading sudah aktif." },
      { status: 200 }
    );
  } catch (error) {
    console.error("[POST /api/auth/verify-email] Error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan pada server saat memverifikasi email." },
      { status: 500 }
    );
  }
}
