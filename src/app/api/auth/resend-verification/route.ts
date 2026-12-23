/**
 * API Route: POST /api/auth/resend-verification
 *
 * Membuat ulang token verifikasi email baru untuk user yang sedang login
 * (jika email-nya belum terverifikasi). Token lama otomatis dinonaktifkan.
 */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createEmailVerificationToken } from "@/lib/email-verification";

/**
 * Handler HTTP POST untuk mengirim ulang link verifikasi email.
 *
 * @param request Objek Request HTTP (dipakai untuk mendeteksi origin aplikasi).
 * @returns JSON konfirmasi beserta `devVerificationUrl` saat mode development.
 */
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Silakan login terlebih dahulu untuk meminta link verifikasi." },
        { status: 401 }
      );
    }

    if (user.emailVerified) {
      return NextResponse.json(
        { message: "Email kamu sudah terverifikasi sebelumnya." },
        { status: 200 }
      );
    }

    const origin = new URL(request.url).origin;
    const verification = createEmailVerificationToken(user.id, user.email, origin);

    return NextResponse.json(
      {
        message: "Link verifikasi baru telah dibuat.",
        devVerificationUrl:
          process.env.NODE_ENV !== "production" ? verification.verificationUrl : undefined,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[POST /api/auth/resend-verification] Error:", error);
    return NextResponse.json(
      { error: "Gagal membuat ulang link verifikasi email." },
      { status: 500 }
    );
  }
}
