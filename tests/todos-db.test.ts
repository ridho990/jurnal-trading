/**
 * Integration test untuk operasi database SQLite (`src/lib/db.ts`)
 * dan mapper baris todo (`src/lib/mappers.ts`).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mapTodoRow } from "@/lib/mappers";
import type { DbTodo } from "@/types";
import { cleanupTestDatabase, setupTestDatabase } from "./helpers/test-db";

describe("Skema SQLite & Relasi Foreign Key", () => {
  beforeEach(() => {
    setupTestDatabase();
  });

  afterEach(() => {
    cleanupTestDatabase();
  });

  it("memastikan penghapusan user ikut menghapus todo dan token verifikasinya (ON DELETE CASCADE)", () => {
    const db = setupTestDatabase();

    const userRes = db
      .prepare("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)")
      .run("User Cascade", "cascade@contoh.com", "hash");
    const userId = Number(userRes.lastInsertRowid);

    db.prepare(
      "INSERT INTO todos (user_id, title, priority) VALUES (?, ?, ?)"
    ).run(userId, "Tugas sementara", "high");

    db.prepare(
      "INSERT INTO email_verification_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)"
    ).run(userId, "hash-unik-123", "2030-01-01T00:00:00.000Z");

    db.prepare("DELETE FROM users WHERE id = ?").run(userId);

    const todoCount = (
      db.prepare("SELECT COUNT(*) AS count FROM todos WHERE user_id = ?").get(userId) as {
        count: number;
      }
    ).count;
    const tokenCount = (
      db
        .prepare(
          "SELECT COUNT(*) AS count FROM email_verification_tokens WHERE user_id = ?"
        )
        .get(userId) as { count: number }
    ).count;

    expect(todoCount).toBe(0);
    expect(tokenCount).toBe(0);
  });

  it("menolak nilai prioritas todo di luar ('low', 'medium', 'high') lewat CHECK constraint", () => {
    const db = setupTestDatabase();

    const userRes = db
      .prepare("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)")
      .run("User Check", "check@contoh.com", "hash");
    const userId = Number(userRes.lastInsertRowid);

    expect(() => {
      db.prepare("INSERT INTO todos (user_id, title, priority) VALUES (?, ?, ?)").run(
        userId,
        "Tugas invalid",
        "super-urgent"
      );
    }).toThrow();
  });
});

describe("Mapper mapTodoRow", () => {
  it("mengonversi kolom snake_case SQLite dan integer 0/1 ke format camelCase boolean", () => {
    const dbRow: DbTodo = {
      id: 7,
      user_id: 2,
      title: "Latihan SQL",
      description: "Pelajari SELECT dan JOIN",
      priority: "high",
      is_completed: 1,
      due_date: "2026-12-30",
      created_at: "2026-12-23 06:00:00",
      updated_at: "2026-12-23 06:05:00",
    };

    const mapped = mapTodoRow(dbRow);

    expect(mapped).toEqual({
      id: 7,
      userId: 2,
      title: "Latihan SQL",
      description: "Pelajari SELECT dan JOIN",
      priority: "high",
      isCompleted: true,
      dueDate: "2026-12-30",
      createdAt: "2026-12-23 06:00:00",
      updatedAt: "2026-12-23 06:05:00",
    });
  });
});
