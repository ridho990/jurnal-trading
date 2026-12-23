/**
 * Halaman Utama Jurnal Trading (`/journal`).
 *
 * Server Component pelindung rute (Route Protection):
 * - Mengecek cookie JWT via `getCurrentUser()`.
 * - Jika belum login -> redirect ke `/login`.
 * - Jika sudah login -> meneruskan data profil user ke `JournalWorkspace`.
 */
import { redirect } from "next/navigation";
import { JournalWorkspace } from "@/components/JournalWorkspace";
import { getCurrentUser } from "@/lib/auth";

/** Selalu render dinamis agar cookie JWT & status verifikasi email selalu terbaru. */
export const dynamic = "force-dynamic";

/**
 * Komponen server halaman `/journal`.
 *
 * @returns Komponen `JournalWorkspace` atau redirect ke `/login`.
 */
export default async function JournalPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return <JournalWorkspace initialUser={user} />;
}
