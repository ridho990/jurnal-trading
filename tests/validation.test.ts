/**
 * Unit test untuk modul validasi Zod (`src/lib/validation.ts`).
 * Menguji seluruh schema auth dan todo (kasus valid & kasus tidak valid).
 */
import { describe, expect, it } from "vitest";
import {
  createTodoSchema,
  getFirstZodErrorMessage,
  loginSchema,
  registerSchema,
  updateTodoSchema,
  verifyEmailSchema,
} from "@/lib/validation";

describe("Schema Validasi Auth", () => {
  it("menerima data registrasi yang valid dan menormalkan email ke huruf kecil", () => {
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
    const result = loginSchema.safeParse({
      email: "bukan-email",
      password: "password123",
    });

    expect(result.success).toBe(false);
  });

  it("menolak token verifikasi email yang terlalu pendek", () => {
    const result = verifyEmailSchema.safeParse({ token: "pendek" });
    expect(result.success).toBe(false);
  });
});

describe("Schema Validasi Todo", () => {
  it("memberi nilai default pada description, priority, dan dueDate saat membuat todo", () => {
    const result = createTodoSchema.safeParse({
      title: "Belajar SQLite mentah",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.description).toBe("");
      expect(result.data.priority).toBe("medium");
      expect(result.data.dueDate).toBeNull();
    }
  });

  it("menolak format dueDate yang bukan YYYY-MM-DD", () => {
    const result = createTodoSchema.safeParse({
      title: "Baca dokumentasi",
      dueDate: "23-12-2026",
    });

    expect(result.success).toBe(false);
  });

  it("menolak updateTodoSchema jika body JSON kosong tanpa satu pun field", () => {
    const result = updateTodoSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("menerima update sebagian (misalnya hanya toggle isCompleted)", () => {
    const result = updateTodoSchema.safeParse({ isCompleted: true });
    expect(result.success).toBe(true);
  });
});
