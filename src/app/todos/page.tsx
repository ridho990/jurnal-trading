/**
 * Halaman Utama Todo List (`/todos`).
 *
 * Ini adalah Server Component yang bertugas sebagai pelindung rute (Route Protection):
 * - Memeriksa cookie JWT melalui `getCurrentUser()`.
 * - Jika belum login -> redirect ke `/login`.
 * - Jika sudah login -> meneruskan data profil user ke komponen interaktif `TodoWorkspace`.
 */
import { redirect } from "next/navigation";
import { TodoWorkspace } from "@/components/TodoWorkspace";
import { getCurrentUser } from "@/lib/auth";

/**
 * Memastikan halaman ini selalu dirender dinamis di setiap request
 * agar status cookie JWT dan `emailVerified` selalu paling baru.
 */
export const dynamic = "force-dynamic";

/**
 * Komponen server halaman `/todos`.
 *
 * @returns Komponen `TodoWorkspace` jika terautentikasi, atau redirect ke `/login`.
 */
export default async function TodosPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return <TodoWorkspace initialUser={user} />;
}
