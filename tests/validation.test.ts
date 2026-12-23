/**
 * Unit test untuk modul validasi Zod (`src/lib/validation.ts`).
 * Menguji seluruh schema auth dan jurnal trading.
 */
import { describe, expect, it } from "vitest";
import {
  createTradeSchema,
  getFirstZodErrorMessage,
  loginSchema,
  registerSchema,
  updateTradeSchema,
  verifyEmailSchema,
} from "@/lib/validation";

describe("Schema Validasi Auth", () => {
  it("menerima data registrasi valid dan menormalkan email ke huruf kecil", () => {
    const result = registerSchema.safeParse({
      name: "  Budi Santoso  ",
      email: "  BUDI@Contoh.COM ",
      password: "password123",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe("Budi Santoso");
      expect(result.data.email).toBe("budi@contoh.com");
    }
  });

  it("menolak registrasi dengan password kurang dari 8 karakter", () => {
    const result = registerSchema.safeParse({
      name: "Budi",
      email: "budi@contoh.com",
      password: "123",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(getFirstZodErrorMessage(result.error)).toContain("minimal 8");
    }
  });

  it("menolak login dengan format email yang tidak valid", () => {
    expect(
      loginSchema.safeParse({ email: "bukan-email", password: "password123" }).success
    ).toBe(false);
  });

  it("menolak token verifikasi email yang terlalu pendek", () => {
    expect(verifyEmailSchema.safeParse({ token: "pendek" }).success).toBe(false);
  });
});

describe("Schema Validasi Jurnal Trading", () => {
  it("menormalkan simbol ke huruf besar dan memberi nilai default yang sesuai", () => {
    const result = createTradeSchema.safeParse({
      symbol: "  btcusdt ",
      direction: "long",
      entryPrice: 90000,
      stopLoss: 88000,
      takeProfit: 96000,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.symbol).toBe("BTCUSDT");
      expect(result.data.market).toBe("stock");
      expect(result.data.supportLevel).toBeNull();
      expect(result.data.setupNotes).toBe("");
    }
  });

  it("menolak harga entry negatif atau nol", () => {
    const result = createTradeSchema.safeParse({
      symbol: "BBCA",
      direction: "long",
      entryPrice: 0,
      stopLoss: 9000,
      takeProfit: 10000,
    });

    expect(result.success).toBe(false);
  });

  it("menolak updateTradeSchema jika body JSON kosong", () => {
    expect(updateTradeSchema.safeParse({}).success).toBe(false);
  });

  it("menerima update sebagian untuk menutup posisi trading", () => {
    const result = updateTradeSchema.safeParse({
      status: "closed",
      exitPrice: 95000,
      reviewNotes: "Disiplin mengikuti rencana.",
    });

    expect(result.success).toBe(true);
  });
});
