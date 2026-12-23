/**
 * Modul validasi input request menggunakan `zod`.
 *
 * Prinsip penting backend: "Jangan pernah percaya data yang dikirim dari client!"
 * Setiap body request harus divalidasi tipe, panjang, dan formatnya sebelum
 * diproses atau dimasukkan ke query SQL.
 */
import { z } from "zod";

/** Schema validasi untuk endpoint registrasi (`POST /api/auth/register`). */
export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(80, "Nama maksimal 80 karakter."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Format email tidak valid.")
    .max(120, "Email terlalu panjang."),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter.")
    .max(72, "Password maksimal 72 karakter."),
});

/** Schema validasi untuk endpoint login (`POST /api/auth/login`). */
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Format email tidak valid."),
  password: z.string().min(1, "Password wajib diisi."),
});

/** Schema validasi untuk endpoint verifikasi email (`POST /api/auth/verify-email`). */
export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16, "Token verifikasi tidak valid."),
});

/** Schema validasi untuk nilai prioritas todo. */
export const todoPrioritySchema = z.enum(["low", "medium", "high"]);

/**
 * Helper regex sederhana untuk memastikan format tanggal adalah YYYY-MM-DD.
 * Dipakai pada field opsional `dueDate`.
 */
const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.");

/** Schema validasi untuk membuat todo baru (`POST /api/todos`). */
export const createTodoSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Judul todo wajib diisi.")
    .max(150, "Judul todo maksimal 150 karakter."),
  description: z
    .string()
    .trim()
    .max(1000, "Deskripsi maksimal 1000 karakter.")
    .optional()
    .default(""),
  priority: todoPrioritySchema.optional().default("medium"),
  dueDate: z.union([isoDateSchema, z.literal(""), z.null()]).optional().transform((value) => {
    if (!value) return null;
    return value;
  }),
});

/**
 * Schema validasi untuk memperbarui todo (`PATCH /api/todos/[id]`).
 * Semua field bersifat opsional agar client bisa mengirim perubahan sebagian
 * (misalnya hanya toggle `isCompleted`).
 */
export const updateTodoSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Judul todo tidak boleh kosong.")
      .max(150, "Judul todo maksimal 150 karakter.")
      .optional(),
    description: z
      .string()
      .trim()
      .max(1000, "Deskripsi maksimal 1000 karakter.")
      .optional(),
    priority: todoPrioritySchema.optional(),
    isCompleted: z.boolean().optional(),
    dueDate: z.union([isoDateSchema, z.literal(""), z.null()]).optional().transform((value) => {
      if (value === undefined) return undefined;
      if (!value) return null;
      return value;
    }),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu field harus dikirim untuk diperbarui.",
  });

/**
 * Mengambil pesan error pertama yang paling mudah dibaca manusia dari hasil `safeParse` Zod.
 *
 * @param error Objek error dari Zod.
 * @returns Pesan error singkat dalam bahasa Indonesia.
 */
export function getFirstZodErrorMessage(error: z.ZodError): string {
  const firstIssue = error.issues[0];
  return firstIssue?.message ?? "Data yang dikirim tidak valid.";
}
