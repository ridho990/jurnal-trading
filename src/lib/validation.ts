/**
 * Modul validasi input request menggunakan `zod`.
 *
 * Prinsip penting backend: "Jangan pernah percaya data yang dikirim dari client!"
 * Setiap body request harus divalidasi tipe, panjang, dan format angkanya
 * sebelum diproses atau dimasukkan ke query SQL.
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

/** Schema validasi bursa saham yang didukung (`idx` = BEI Indonesia, `us` = Amerika). */
export const tradeMarketSchema = z.enum(["idx", "us"]);

/** Schema validasi untuk arah posisi trading. */
export const tradeDirectionSchema = z.enum(["long", "short"]);

/** Schema validasi untuk status siklus hidup rencana trading. */
export const tradeStatusSchema = z.enum([
  "planned",
  "executed",
  "closed",
  "cancelled",
]);

/** Schema validasi untuk hasil akhir posisi trading. */
export const tradeOutcomeSchema = z.enum(["win", "loss", "breakeven"]);

/**
 * Helper Zod untuk angka opsional yang boleh dikirim sebagai `null`, `undefined`,
 * atau string kosong `""` dari form HTML, lalu diubah menjadi `number | null`.
 */
const optionalPositiveNumber = z
  .union([z.number().positive("Nilai harus lebih besar dari 0."), z.null(), z.literal("")])
  .optional()
  .transform((value) => {
    if (value === undefined || value === "" || value === null) return null;
    return value;
  });

/**
 * Schema validasi untuk membuat rencana trading saham baru (`POST /api/trades`).
 * Validasi logika urutan harga (SL/Entry/TP) dilakukan oleh `validateTradeLevels`
 * di `src/lib/trade-math.ts`.
 */
export const createTradeSchema = z.object({
  symbol: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, "Kode saham wajib diisi (contoh: BBCA, BBRI, AAPL).")
    .max(20, "Kode saham maksimal 20 karakter."),
  market: tradeMarketSchema.optional().default("idx"),
  direction: tradeDirectionSchema,
  supportLevel: optionalPositiveNumber,
  resistanceLevel: optionalPositiveNumber,
  entryPrice: z.number().positive("Harga entry harus lebih besar dari 0."),
  stopLoss: z.number().positive("Stop Loss (SL) harus lebih besar dari 0."),
  takeProfit: z.number().positive("Take Profit (TP) harus lebih besar dari 0."),
  riskAmount: optionalPositiveNumber,
  positionSize: optionalPositiveNumber,
  setupNotes: z
    .string()
    .trim()
    .max(2000, "Catatan setup maksimal 2000 karakter.")
    .optional()
    .default(""),
});

/**
 * Schema validasi untuk memperbarui rencana, mengeksekusi, atau menutup trade
 * (`PATCH /api/trades/[id]`).
 * Semua field bersifat opsional agar client bisa mengirim perubahan sebagian.
 */
export const updateTradeSchema = z
  .object({
    symbol: z
      .string()
      .trim()
      .toUpperCase()
      .min(1, "Kode saham tidak boleh kosong.")
      .max(20, "Kode saham maksimal 20 karakter.")
      .optional(),
    market: tradeMarketSchema.optional(),
    direction: tradeDirectionSchema.optional(),
    status: tradeStatusSchema.optional(),
    supportLevel: z.number().positive("Support harus > 0.").nullable().optional(),
    resistanceLevel: z.number().positive("Resistance harus > 0.").nullable().optional(),
    entryPrice: z.number().positive("Entry harus > 0.").optional(),
    stopLoss: z.number().positive("Stop Loss harus > 0.").optional(),
    takeProfit: z.number().positive("Take Profit harus > 0.").optional(),
    riskAmount: z.number().positive("Nominal risiko harus > 0.").nullable().optional(),
    positionSize: z.number().positive("Ukuran posisi harus > 0.").nullable().optional(),
    setupNotes: z.string().trim().max(2000, "Catatan setup maksimal 2000 karakter.").optional(),
    // Field hasil eksekusi / penutupan posisi
    exitPrice: z.number().positive("Harga keluar (exit) harus > 0.").nullable().optional(),
    pnlAmount: z.number().finite("Nominal PnL tidak valid.").nullable().optional(),
    reviewNotes: z.string().trim().max(2000, "Catatan evaluasi maksimal 2000 karakter.").optional(),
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
