/**
 * Integration test untuk modul verifikasi email (`src/lib/email-verification.ts`).
 * Menguji token SHA-256, rotasi token, transaksi SQLite, token kedaluwarsa,
 * dan pencegahan pemakaian ulang token (replay attack).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  consumeEmailVerificationToken,
  createEmailVerificationToken,
  hashVerificationToken,
} from "@/lib/email-verification";
import { cleanupTestDatabase, setupTestDatabase } from "./helpers/test-db";

describe("Modul Verifikasi Email", () => {
  beforeEach(() => {
    setupTestDatabase();
  });

  afterEach(() => {
    cleanupTestDatabase();
  });

  it("menyimpan hash SHA-256 (bukan token mentah) dan memverifikasi email user", () => {
    const db = setupTestDatabase();
    const insert = db
      .prepare(
        "INSERT INTO users (name, email, password_hash, email_verified) VALUES (?, ?, ?, 0)"
      )
      .run("User Uji", "uji@contoh.com", "hashed-pw");
    const uid = Number(insert.lastInsertRowid);

    const { rawToken, verificationUrl } = createEmailVerificationToken(
      uid,
      "uji@contoh.com",
      "http://localhost:3000"
    );

    expect(verificationUrl).toContain(`/verify-email?token=${rawToken}`);

    // Pastikan yang tersimpan di tabel adalah hash SHA-256, bukan token asli!
    const tokenRow = db
      .prepare("SELECT token_hash FROM email_verification_tokens WHERE user_id = ?")
      .get(uid) as { token_hash: string };

    expect(tokenRow.token_hash).toBe(hashVerificationToken(rawToken));
    expect(tokenRow.token_hash).not.toBe(rawToken);

    // Verifikasi token harus sukses dan mengubah users.email_verified menjadi 1.
    const result = consumeEmailVerificationToken(rawToken);
    expect(result).toEqual({ ok: true, userId: uid });

    const userRow = db
      .prepare("SELECT email_verified FROM users WHERE id = ?")
      .get(uid) as { email_verified: number };
    expect(userRow.email_verified).toBe(1);

    // Token yang sudah dipakai tidak boleh bisa dipakai lagi.
    expect(consumeEmailVerificationToken(rawToken)).toEqual({
      ok: false,
      reason: "used",
    });
  });

  it("menolak token yang tidak ada di database", () => {
    expect(consumeEmailVerificationToken("token-tidak-pernah-ada-123456")).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("menonaktifkan token lama saat token verifikasi baru dibuat (rotasi token)", () => {
    const db = setupTestDatabase();
    const insert = db
      .prepare(
        "INSERT INTO users (name, email, password_hash, email_verified) VALUES (?, ?, ?, 0)"
      )
      .run("User Rotasi", "rotasi@contoh.com", "hashed-pw");
    const userId = Number(insert.lastInsertRowid);

    const first = createEmailVerificationToken(userId, "rotasi@contoh.com");
    const second = createEmailVerificationToken(userId, "rotasi@contoh.com");

    expect(consumeEmailVerificationToken(first.rawToken)).toEqual({
      ok: false,
      reason: "used",
    });
    expect(consumeEmailVerificationToken(second.rawToken)).toEqual({
      ok: true,
      userId,
    });
  });

  it("menolak token yang sudah melewati waktu kedaluwarsa (expired)", () => {
    const db = setupTestDatabase();
    const insert = db
      .prepare(
        "INSERT INTO users (name, email, password_hash, email_verified) VALUES (?, ?, ?, 0)"
      )
      .run("User Expired", "expired@contoh.com", "hashed-pw");
    const userId = Number(insert.lastInsertRowid);

    const { rawToken } = createEmailVerificationToken(userId, "expired@contoh.com");
    // Paksa expires_at menjadi masa lalu untuk simulasi token kedaluwarsa.
    db.prepare(
      "UPDATE email_verification_tokens SET expires_at = ? WHERE user_id = ?"
    ).run("2020-01-01T00:00:00.000Z", userId);

    expect(consumeEmailVerificationToken(rawToken)).toEqual({
      ok: false,
      reason: "expired",
    });
  });
});
