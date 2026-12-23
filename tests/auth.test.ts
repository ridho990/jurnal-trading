/**
 * Unit test untuk modul autentikasi (`src/lib/auth.ts`).
 * Menguji:
 * - Hashing & verifikasi password dengan bcrypt
 * - Pembuatan & verifikasi token JWT dengan jose
 * - Penolakan token JWT yang rusak / dipalsukan
 * - Pemetaan `toPublicUser` agar `password_hash` tidak pernah bocor
 */
import { beforeAll, describe, expect, it } from "vitest";
import {
  createSessionToken,
  hashPassword,
  toPublicUser,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth";
import type { DbUser } from "@/types";

beforeAll(() => {
  process.env.JWT_SECRET = "test-jwt-secret-key-minimal-32-karakter-aman";
});

describe("Hashing Password (bcrypt)", () => {
  it("menghasilkan hash berbeda dari password asli dan berhasil diverifikasi", async () => {
    const plain = "RahasiaBanget123!";
    const hash = await hashPassword(plain);

    expect(hash).not.toBe(plain);
    expect(await verifyPassword(plain, hash)).toBe(true);
    expect(await verifyPassword("PasswordSalah!", hash)).toBe(false);
  });
});

describe("Token JWT (jose)", () => {
  const sampleUser = {
    id: 42,
    name: "Siti Rahma",
    email: "siti@contoh.com",
    emailVerified: true,
    emailVerifiedAt: "2026-12-23 06:00:00",
    createdAt: "2026-12-23 05:00:00",
  };

  it("membuat JWT yang valid dan mengembalikan payload identitas yang sama", async () => {
    const token = await createSessionToken(sampleUser);
    const payload = await verifySessionToken(token);

    expect(payload).not.toBeNull();
    expect(payload?.sub).toBe("42");
    expect(payload?.email).toBe("siti@contoh.com");
    expect(payload?.name).toBe("Siti Rahma");
  });

  it("mengembalikan null jika token JWT rusak atau tanda tangannya dimodifikasi", async () => {
    const token = await createSessionToken(sampleUser);
    const tampered = `${token.slice(0, -4)}xxxx`;

    expect(await verifySessionToken(tampered)).toBeNull();
    expect(await verifySessionToken("token.palsu.acak")).toBeNull();
  });
});

describe("Helper toPublicUser", () => {
  it("menyembunyikan password_hash dan mengubah email_verified 0/1 menjadi boolean", () => {
    const dbRow: DbUser = {
      id: 1,
      name: "Andi",
      email: "andi@contoh.com",
      password_hash: "$2b$10$secrethash",
      email_verified: 1,
      email_verified_at: "2026-12-23 06:00:00",
      created_at: "2026-12-23 05:00:00",
    };

    const publicUser = toPublicUser(dbRow);

    expect(publicUser.emailVerified).toBe(true);
    expect("password_hash" in publicUser).toBe(false);
  });
});
