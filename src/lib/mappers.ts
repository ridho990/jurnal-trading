/**
 * Fungsi pemetaan (mapper) untuk mengubah format baris database SQLite
 * (snake_case & integer 0/1) menjadi format JSON frontend (camelCase & boolean).
 */
import type { DbTodo, TodoItem } from "@/types";

/**
 * Mengonversi satu baris `DbTodo` dari tabel `todos` menjadi objek `TodoItem`.
 *
 * @param row Baris mentah hasil query SQLite.
 * @returns Objek todo yang siap dikirim dalam response JSON.
 */
export function mapTodoRow(row: DbTodo): TodoItem {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    description: row.description,
    priority: row.priority,
    isCompleted: row.is_completed === 1,
    dueDate: row.due_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
