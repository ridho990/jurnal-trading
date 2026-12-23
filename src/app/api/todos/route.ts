/**
 * API Route: GET & POST /api/todos
 *
 * File ini menangani:
 * - GET  /api/todos : Mengambil daftar todo milik user yang login (mendukung filter
 *                     `status`, `priority`, dan pencarian `q`) beserta statistik.
 * - POST /api/todos : Membuat todo baru (mewajibkan email sudah terverifikasi).
 *
 * Catatan konsep backend:
 * - `401 Unauthorized` -> user belum login (Authentication gagal).
 * - `403 Forbidden`    -> user sudah login, tapi email belum diverifikasi (Authorization gagal).
 */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { mapTodoRow } from "@/lib/mappers";
import { createTodoSchema, getFirstZodErrorMessage } from "@/lib/validation";
import type { DbTodo, TodoPriority, TodoStats } from "@/types";

/** Daftar prioritas valid yang dipakai untuk memvalidasi query param `?priority=...`. */
const VALID_PRIORITIES: ReadonlySet<string> = new Set<TodoPriority>([
  "low",
  "medium",
  "high",
]);

/**
 * Menghitung ringkasan jumlah todo (total, aktif, selesai) untuk satu user
 * menggunakan query agregasi SQL mentah (`COUNT` dan `SUM`).
 *
 * @param userId ID user yang sedang login.
 * @returns Objek `TodoStats`.
 */
function getTodoStatsForUser(userId: number): TodoStats {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         COALESCE(SUM(CASE WHEN is_completed = 0 THEN 1 ELSE 0 END), 0) AS active,
         COALESCE(SUM(CASE WHEN is_completed = 1 THEN 1 ELSE 0 END), 0) AS completed
       FROM todos
       WHERE user_id = ?`
    )
    .get(userId) as TodoStats;

  return row;
}

/**
 * Handler HTTP GET untuk mengambil daftar todo milik user yang sedang login.
 *
 * Contoh query string:
 * `/api/todos?status=active&priority=high&q=belajar`
 *
 * @param request Objek Request HTTP berisi query parameter filter opsional.
 * @returns JSON berisi array `todos` dan objek `stats`.
 */
export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Belum login. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status") ?? "all";
    const priorityParam = searchParams.get("priority") ?? "all";
    const searchQuery = (searchParams.get("q") ?? "").trim();

    // Menyusun klausa WHERE secara dinamis, tetapi SELALU memakai placeholder `?`.
    const conditions: string[] = ["user_id = ?"];
    const values: Array<string | number> = [user.id];

    if (statusParam === "active") {
      conditions.push("is_completed = 0");
    } else if (statusParam === "completed") {
      conditions.push("is_completed = 1");
    }

    if (priorityParam !== "all" && VALID_PRIORITIES.has(priorityParam)) {
      conditions.push("priority = ?");
      values.push(priorityParam);
    }

    if (searchQuery.length > 0) {
      conditions.push("(title LIKE ? OR description LIKE ?)");
      const likePattern = `%${searchQuery}%`;
      values.push(likePattern, likePattern);
    }

    const db = getDb();
    const sql = `
      SELECT id, user_id, title, description, priority, is_completed, due_date, created_at, updated_at
      FROM todos
      WHERE ${conditions.join(" AND ")}
      ORDER BY is_completed ASC,
               CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC,
               id DESC
    `;

    const rows = db.prepare(sql).all(...values) as DbTodo[];
    const todos = rows.map(mapTodoRow);
    const stats = getTodoStatsForUser(user.id);

    return NextResponse.json({ todos, stats }, { status: 200 });
  } catch (error) {
    console.error("[GET /api/todos] Error:", error);
    return NextResponse.json(
      { error: "Gagal memuat daftar todo." },
      { status: 500 }
    );
  }
}

/**
 * Handler HTTP POST untuk menambahkan todo baru ke database SQLite.
 *
 * @param request Objek Request HTTP berisi JSON `{ title, description?, priority?, dueDate? }`.
 * @returns JSON berisi `todo` yang baru dibuat dan `stats` terbaru (status `201`).
 */
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Belum login. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    // Contoh Authorization: sudah login, tapi belum memenuhi syarat verifikasi email.
    if (!user.emailVerified) {
      return NextResponse.json(
        { error: "Verifikasi email kamu terlebih dahulu sebelum menambah todo." },
        { status: 403 } // 403 Forbidden
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = createTodoSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: getFirstZodErrorMessage(parsed.error) },
        { status: 400 }
      );
    }

    const { title, description, priority, dueDate } = parsed.data;
    const db = getDb();

    const insertResult = db
      .prepare(
        `INSERT INTO todos (user_id, title, description, priority, is_completed, due_date)
         VALUES (?, ?, ?, ?, 0, ?)`
      )
      .run(user.id, title, description, priority, dueDate);

    const insertedId = Number(insertResult.lastInsertRowid);
    const createdRow = db
      .prepare(
        `SELECT id, user_id, title, description, priority, is_completed, due_date, created_at, updated_at
         FROM todos
         WHERE id = ? AND user_id = ?`
      )
      .get(insertedId, user.id) as DbTodo;

    return NextResponse.json(
      {
        message: "Todo berhasil ditambahkan.",
        todo: mapTodoRow(createdRow),
        stats: getTodoStatsForUser(user.id),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/todos] Error:", error);
    return NextResponse.json(
      { error: "Gagal menambahkan todo baru." },
      { status: 500 }
    );
  }
}
