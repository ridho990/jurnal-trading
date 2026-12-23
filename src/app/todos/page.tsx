/**
 * Halaman redirect `/todos` -> `/journal`.
 * Disediakan supaya tautan lama tetap mengarah mulus ke Jurnal Trading.
 */
import { redirect } from "next/navigation";

/** Mengarahkan pengunjung rute lama `/todos` ke `/journal`. */
export default function LegacyTodosRedirect() {
  redirect("/journal");
}
