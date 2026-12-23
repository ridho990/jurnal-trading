/**
 * API Route: GET, PATCH, DELETE /api/todos/[id]
 *
 * File ini menangani operasi pada SATU todo spesifik berdasarkan ID:
 * - GET    : Mengambil detail satu todo milik user yang login
 * - PATCH  : Memperbarui sebagian/semua field todo (termasuk toggle selesai)
 * - DELETE : Menghapus todo milik user yang login
 *
 * Keamanan penting:
 * Setiap query SQL selalu menyertakan `AND user_id = ?` agar user A
 * tidak pernah bisa melihat, mengedit, atau menghapus todo milik user B (IDOR prevention).
 */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { mapTodoRow } from "@/lib/mappers";
import { getFirstZodErrorMessage, updateTodoSchema } from "@/lib/validation";
import type { DbTodo } from "@/types";

/** Konteks parameter dinamis dari Next.js App Router (`/api/todos/[id]`). */
interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * Mengubah parameter URL `id` menjadi angka bulat positif yang valid.
 *
 * @param rawId Nilai string `id` dari URL.
 * @returns Angka ID jika valid, atau `null` jika bukan integer positif.
 */
function parseTodoId(rawId: string): number | null {
  const numericId = Number(rawId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return null;
  }
  return numericId;
}

/**
 * Handler HTTP GET untuk mengambil detail satu todo milik user yang login.
 *
 * @param _request Objek Request (tidak dipakai karena ID diambil dari URL).
 * @param context Konteks berisi parameter `id` dari URL.
 * @returns JSON berisi `todo` (200), atau error `400`/`401`/`404`.
 */
export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Belum login. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const todoId = parseTodoId(id);
    if (!todoId) {
      return NextResponse.json({ error: "ID todo tidak valid." }, { status: 400 });
    }

    const db = getDb();
    const row = db
      .prepare(
        `SELECT id, user_id, title, description, priority, is_completed, due_date, created_at, updated_at
         FROM todos
         WHERE id = ? AND user_id = ?`
      )
      .get(todoId, user.id) as DbTodo | undefined;

    if (!row) {
      return NextResponse.json(
        { error: "Todo tidak ditemukan." },
        { status: 404 } // 404 Not Found
      );
    }

    return NextResponse.json({ todo: mapTodoRow(row) }, { status: 200 });
  } catch (error) {
    console.error("[GET /api/todos/[id]] Error:", error);
    return NextResponse.json(
      { error: "Gagal mengambil detail todo." },
      { status: 500 }
    );
  }
}

/**
 * Handler HTTP PATCH untuk memperbarui satu todo milik user yang login.
 * Hanya field yang dikirim di body request yang akan di-update.
 *
 * @param request Objek Request HTTP berisi JSON perubahan sebagian.
 * @param context Konteks berisi parameter `id` dari URL.
 * @returns JSON berisi `todo` terbaru setelah diperbarui.
 */
export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Belum login. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    if (!user.emailVerified) {
      return NextResponse.json(
        { error: "Verifikasi email kamu terlebih dahulu sebelum mengubah todo." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const todoId = parseTodoId(id);
    if (!todoId) {
      return NextResponse.json({ error: "ID todo tidak valid." }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = updateTodoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: getFirstZodErrorMessage(parsed.error) },
        { status: 400 }
      );
    }

    const db = getDb();

    // Pastikan todo memang ada DAN milik user yang sedang login.
    const existing = db
      .prepare("SELECT id FROM todos WHERE id = ? AND user_id = ?")
      .get(todoId, user.id) as { id: number } | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: "Todo tidak ditemukan." },
        { status: 404 }
      );
    }

    // Susun bagian `SET kolom = ?` secara dinamis berdasarkan field yang dikirim.
    const updates: string[] = [];
    const values: Array<string | number | null> = [];
    const data = parsed.data;

    if (data.title !== undefined) {
      updates.push("title = ?");
      values.push(data.title);
    }
    if (data.description !== undefined) {
      updates.push("description = ?");
      values.push(data.description);
    }
    if (data.priority !== undefined) {
      updates.push("priority = ?");
      values.push(data.priority);
    }
    if (data.isCompleted !== undefined) {
      // Konversi boolean React -> integer SQLite (1 atau 0).
      updates.push("is_completed = ?");
      values.push(data.isCompleted ? 1 : 0);
    }
    if (data.dueDate !== undefined) {
      updates.push("due_date = ?");
      values.push(data.dueDate);
    }

    updates.push("updated_at = datetime('now')");
    values.push(todoId, user.id);

    db.prepare(
      `UPDATE todos
       SET ${updates.join(", ")}
       WHERE id = ? AND user_id = ?`
    ).run(...values);

    const updatedRow = db
      .prepare(
        `SELECT id, user_id, title, description, priority, is_completed, due_date, created_at, updated_at
         FROM todos
         WHERE id = ? AND user_id = ?`
      )
      .get(todoId, user.id) as DbTodo;

    return NextResponse.json(
      {
        message: "Todo berhasil diperbarui.",
        todo: mapTodoRow(updatedRow),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[PATCH /api/todos/[id]] Error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui todo." },
      { status: 500 }
    );
  }
}

/**
 * Handler HTTP DELETE untuk menghapus satu todo milik user yang login.
 *
 * @param _request Objek Request (tidak dipakai karena ID diambil dari URL).
 * @param context Konteks berisi parameter `id` dari URL.
 * @returns JSON konfirmasi penghapusan (200) atau error `400`/`401`/`403`/`404`.
 */
export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Belum login. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    if (!user.emailVerified) {
      return NextResponse.json(
        { error: "Verifikasi email kamu terlebih dahulu sebelum menghapus todo." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const todoId = parseTodoId(id);
    if (!todoId) {
      return NextResponse.json({ error: "ID todo tidak valid." }, { status: 400 });
    }

    const db = getDb();
    const deleteResult = db
      .prepare("DELETE FROM todos WHERE id = ? AND user_id = ?")
      .run(todoId, user.id);

    if (deleteResult.changes === 0) {
      return NextResponse.json(
        { error: "Todo tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { message: "Todo berhasil dihapus.", deletedId: todoId },
      { status: 200 }
    );
  } catch (error) {
    console.error("[DELETE /api/todos/[id]] Error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus todo." },
      { status: 500 }
    );
  }
}
