/**
 * Komponen utama ruang kerja Todo List (`TodoWorkspace`).
 *
 * Komponen Client (`"use client"`) ini menghubungkan antarmuka Tailwind CSS
 * dengan seluruh endpoint backend:
 * - GET    /api/todos                    (ambil daftar todo + filter + statistik)
 * - POST   /api/todos                    (tambah todo baru)
 * - PATCH  /api/todos/[id]               (edit todo / toggle selesai)
 * - DELETE /api/todos/[id]               (hapus todo)
 * - POST   /api/auth/resend-verification (kirim ulang link verifikasi email)
 * - POST   /api/auth/logout              (keluar dari sesi JWT)
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type {
  PublicUser,
  TodoItem,
  TodoPriority,
  TodoStats,
  TodoStatusFilter,
} from "@/types";

/** Properti komponen `TodoWorkspace` yang diterima dari Server Component `/todos`. */
interface TodoWorkspaceProps {
  initialUser: PublicUser;
}

/** Label bahasa Indonesia dan warna Tailwind untuk tiap tingkat prioritas. */
const PRIORITY_META: Record<
  TodoPriority,
  { label: string; badgeClass: string }
> = {
  low: {
    label: "Rendah",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
  },
  medium: {
    label: "Sedang",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  high: {
    label: "Tinggi",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

/** Daftar tab filter status todo. */
const STATUS_TABS: Array<{ value: TodoStatusFilter; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "active", label: "Aktif" },
  { value: "completed", label: "Selesai" },
];

/**
 * Mengambil maksimal 2 huruf inisial dari nama pengguna untuk avatar.
 *
 * @param name Nama lengkap pengguna.
 * @returns String inisial huruf besar (contoh: "Budi Santoso" -> "BS").
 */
function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/**
 * Komponen ruang kerja interaktif Todo List.
 *
 * @param props Berisi `initialUser` hasil autentikasi server-side.
 * @returns Antarmuka lengkap CRUD Todo List.
 */
export function TodoWorkspace({ initialUser }: TodoWorkspaceProps) {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser>(initialUser);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [stats, setStats] = useState<TodoStats>({
    total: 0,
    active: 0,
    completed: 0,
  });

  // State loading & notifikasi umum
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // State verifikasi email (mode dev preview link)
  const [isResending, setIsResending] = useState(false);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);

  // State filter & pencarian
  const [statusFilter, setStatusFilter] = useState<TodoStatusFilter>("all");
  const [priorityFilter, setPriorityFilter] = useState<"all" | TodoPriority>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // State form tambah todo baru
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newPriority, setNewPriority] = useState<TodoPriority>("medium");
  const [newDueDate, setNewDueDate] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  // State mode edit inline untuk satu todo tertentu
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPriority, setEditPriority] = useState<TodoPriority>("medium");
  const [editDueDate, setEditDueDate] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  /**
   * Mengambil ulang daftar todo dari API sesuai filter aktif (`status`, `priority`, `q`).
   * Dibungkus `useCallback` agar referensi fungsi stabil saat dipakai di `useEffect`.
   */
  const fetchTodos = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const params = new URLSearchParams();
      params.set("status", statusFilter);
      if (priorityFilter !== "all") params.set("priority", priorityFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());

      const response = await fetch(`/api/todos?${params.toString()}`, {
        cache: "no-store",
      });

      if (response.status === 401) {
        router.push("/login");
        router.refresh();
        return;
      }

      const data = (await response.json()) as {
        todos?: TodoItem[];
        stats?: TodoStats;
        error?: string;
      };

      if (!response.ok) {
        setErrorMessage(data.error ?? "Gagal memuat daftar todo.");
        return;
      }

      setTodos(data.todos ?? []);
      if (data.stats) setStats(data.stats);
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server saat memuat todo.");
    } finally {
      setIsLoading(false);
    }
  }, [priorityFilter, router, searchQuery, statusFilter]);

  /**
   * Menarik profil terbaru dari `/api/auth/me` saat komponen dimuat,
   * berguna jika user baru saja memverifikasi email dari halaman `/verify-email`.
   */
  useEffect(() => {
    async function syncUserProfile() {
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { user?: PublicUser };
        if (data.user) setUser(data.user);
      } catch {
        // Biarkan initialUser tetap dipakai jika sync ringan gagal.
      }
    }

    syncUserProfile();
  }, []);

  /**
   * Memuat ulang daftar todo setiap kali filter status, prioritas, atau kata kunci berubah.
   */
  useEffect(() => {
    fetchTodos();
  }, [fetchTodos]);

  /**
   * Menampilkan pesan sukses singkat yang otomatis hilang setelah beberapa detik.
   *
   * @param text Pesan konfirmasi yang ditampilkan ke pengguna.
   */
  function showSuccess(text: string) {
    setSuccessMessage(text);
    window.setTimeout(() => {
      setSuccessMessage((current) => (current === text ? null : current));
    }, 3000);
  }

  /**
   * Menangani request membuat ulang link verifikasi email (`POST /api/auth/resend-verification`).
   */
  async function handleResendVerification() {
    setIsResending(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
      });
      const data = (await response.json()) as {
        message?: string;
        error?: string;
        devVerificationUrl?: string;
      };

      if (!response.ok) {
        setErrorMessage(data.error ?? "Gagal membuat link verifikasi baru.");
        return;
      }

      if (data.devVerificationUrl) {
        setDevVerifyUrl(data.devVerificationUrl);
      }
      showSuccess(data.message ?? "Link verifikasi baru berhasil dibuat.");
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    } finally {
      setIsResending(false);
    }
  }

  /**
   * Menangani logout user dengan menghapus cookie JWT (`POST /api/auth/logout`).
   */
  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  /**
   * Menangani submit form untuk membuat todo baru (`POST /api/todos`).
   *
   * @param event Event submit form React.
   */
  async function handleCreateTodo(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsCreating(true);

    try {
      const response = await fetch("/api/todos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          description: newDescription,
          priority: newPriority,
          dueDate: newDueDate || null,
        }),
      });

      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setErrorMessage(data.error ?? "Gagal menambahkan todo.");
        return;
      }

      setNewTitle("");
      setNewDescription("");
      setNewPriority("medium");
      setNewDueDate("");
      showSuccess("Todo baru berhasil ditambahkan.");
      await fetchTodos();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    } finally {
      setIsCreating(false);
    }
  }

  /**
   * Mengubah status selesai/belum selesai sebuah todo (`PATCH /api/todos/[id]`).
   *
   * @param todo Item todo yang status checkbox-nya diklik.
   */
  async function handleToggleComplete(todo: TodoItem) {
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/todos/${todo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCompleted: !todo.isCompleted }),
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? "Gagal mengubah status todo.");
        return;
      }

      await fetchTodos();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    }
  }

  /**
   * Membuka form edit inline dan mengisi nilai awal dari todo yang dipilih.
   *
   * @param todo Item todo yang akan diedit.
   */
  function startEditing(todo: TodoItem) {
    setEditingId(todo.id);
    setEditTitle(todo.title);
    setEditDescription(todo.description);
    setEditPriority(todo.priority);
    setEditDueDate(todo.dueDate ?? "");
  }

  /**
   * Menutup mode edit inline tanpa menyimpan perubahan.
   */
  function cancelEditing() {
    setEditingId(null);
    setEditTitle("");
    setEditDescription("");
    setEditPriority("medium");
    setEditDueDate("");
  }

  /**
   * Menyimpan perubahan hasil edit todo ke backend (`PATCH /api/todos/[id]`).
   *
   * @param event Event submit form edit inline.
   * @param todoId ID todo yang sedang diedit.
   */
  async function handleSaveEdit(
    event: React.FormEvent<HTMLFormElement>,
    todoId: number
  ) {
    event.preventDefault();
    setErrorMessage(null);
    setIsSavingEdit(true);

    try {
      const response = await fetch(`/api/todos/${todoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          description: editDescription,
          priority: editPriority,
          dueDate: editDueDate || null,
        }),
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? "Gagal menyimpan perubahan todo.");
        return;
      }

      cancelEditing();
      showSuccess("Perubahan todo berhasil disimpan.");
      await fetchTodos();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    } finally {
      setIsSavingEdit(false);
    }
  }

  /**
   * Menghapus satu todo dari database SQLite (`DELETE /api/todos/[id]`).
   *
   * @param todoId ID todo yang akan dihapus.
   */
  async function handleDeleteTodo(todoId: number) {
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/todos/${todoId}`, {
        method: "DELETE",
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? "Gagal menghapus todo.");
        return;
      }

      showSuccess("Todo berhasil dihapus.");
      await fetchTodos();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    }
  }

  return (
    <div className="min-h-screen bg-stone-50">
      {/* Navbar atas */}
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 11l3 3L22 4" />
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              </svg>
            </span>
            <span className="text-base font-bold tracking-tight text-stone-900">
              TugasKu
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2.5 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-200 text-xs font-semibold text-stone-700">
                {getUserInitials(user.name)}
              </span>
              <div className="text-right leading-tight">
                <p className="text-sm font-medium text-stone-900">{user.name}</p>
                <p className="text-xs text-stone-500">
                  {user.emailVerified ? (
                    <span className="text-emerald-700">Email terverifikasi</span>
                  ) : (
                    <span className="text-amber-700">Belum verifikasi</span>
                  )}
                </p>
              </div>
            </div>

            <button
              id="logout-btn"
              type="button"
              onClick={handleLogout}
              className="cursor-pointer rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-100"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        {/* Banner peringatan jika email belum diverifikasi */}
        {!user.emailVerified ? (
          <section
            role="status"
            className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950"
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-sm font-semibold">
                  Email kamu belum diverifikasi ({user.email})
                </h2>
                <p className="mt-1 text-sm text-amber-900/80">
                  Kamu sudah bisa melihat halaman ini, tetapi backend akan
                  menolak tambah/edit/hapus todo (HTTP 403) sampai email
                  terverifikasi.
                </p>
              </div>
              <button
                id="resend-verification-btn"
                type="button"
                disabled={isResending}
                onClick={handleResendVerification}
                className="shrink-0 cursor-pointer rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-amber-700 disabled:opacity-60"
              >
                {isResending ? "Membuat..." : "Kirim Ulang Link"}
              </button>
            </div>

            {devVerifyUrl ? (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-white p-3 text-sm">
                <span className="text-stone-600">Preview dev:</span>
                <Link
                  href={devVerifyUrl}
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  Klik di sini untuk verifikasi email
                </Link>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Notifikasi error / sukses */}
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            {errorMessage}
          </div>
        ) : null}
        {successMessage ? (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {successMessage}
          </div>
        ) : null}

        {/* Ringkasan statistik */}
        <section className="grid grid-cols-3 gap-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-stone-500">Total Tugas</p>
            <p className="mt-1 text-2xl font-bold text-stone-900">{stats.total}</p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-stone-500">Belum Selesai</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{stats.active}</p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-stone-500">Selesai</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">
              {stats.completed}
            </p>
          </div>
        </section>

        {/* Form tambah todo baru */}
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <h1 className="text-lg font-bold tracking-tight text-stone-900">
            Tambah Tugas Baru
          </h1>
          <form onSubmit={handleCreateTodo} className="mt-4 space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                id="todo-title-input"
                type="text"
                required
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Apa yang perlu dikerjakan?"
                className="sm:col-span-2 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
              <select
                id="todo-priority-select"
                value={newPriority}
                onChange={(event) =>
                  setNewPriority(event.target.value as TodoPriority)
                }
                aria-label="Prioritas todo"
                className="rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                <option value="low">Prioritas: Rendah</option>
                <option value="medium">Prioritas: Sedang</option>
                <option value="high">Prioritas: Tinggi</option>
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <input
                id="todo-description-input"
                type="text"
                value={newDescription}
                onChange={(event) => setNewDescription(event.target.value)}
                placeholder="Catatan singkat (opsional)"
                className="sm:col-span-2 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
              <input
                id="todo-duedate-input"
                type="date"
                value={newDueDate}
                onChange={(event) => setNewDueDate(event.target.value)}
                aria-label="Tenggat waktu"
                className="rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div className="flex justify-end">
              <button
                id="todo-add-btn"
                type="submit"
                disabled={isCreating || !user.emailVerified}
                className="cursor-pointer rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isCreating ? "Menyimpan..." : "Tambah Todo"}
              </button>
            </div>
          </form>
        </section>

        {/* Filter bar + Daftar todo */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {/* Tab filter status */}
            <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 shadow-sm">
              {STATUS_TABS.map((tab) => {
                const isActive = statusFilter === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setStatusFilter(tab.value)}
                    className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-stone-900 text-white"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Filter prioritas & search */}
            <div className="flex flex-1 gap-2 sm:max-w-sm">
              <input
                id="todo-search-input"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari tugas..."
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 shadow-sm focus:border-emerald-600 focus:outline-none"
              />
              <select
                value={priorityFilter}
                onChange={(event) =>
                  setPriorityFilter(event.target.value as "all" | TodoPriority)
                }
                aria-label="Filter prioritas"
                className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-700 shadow-sm focus:border-emerald-600 focus:outline-none"
              >
                <option value="all">Semua</option>
                <option value="high">Tinggi</option>
                <option value="medium">Sedang</option>
                <option value="low">Rendah</option>
              </select>
            </div>
          </div>

          {/* Daftar item todo */}
          {isLoading ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
              Memuat daftar tugas dari SQLite...
            </div>
          ) : todos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
              <p className="text-sm font-medium text-stone-700">
                Belum ada tugas yang cocok.
              </p>
              <p className="mt-1 text-sm text-stone-500">
                Tambahkan tugas baru di atas atau ubah filter pencarianmu.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {todos.map((todo) => {
                const priorityStyle = PRIORITY_META[todo.priority];
                const isEditing = editingId === todo.id;

                return (
                  <li
                    key={todo.id}
                    className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition-colors hover:border-stone-300"
                  >
                    {isEditing ? (
                      <form
                        onSubmit={(event) => handleSaveEdit(event, todo.id)}
                        className="space-y-3"
                      >
                        <input
                          type="text"
                          required
                          value={editTitle}
                          onChange={(event) => setEditTitle(event.target.value)}
                          className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={editDescription}
                          onChange={(event) =>
                            setEditDescription(event.target.value)
                          }
                          placeholder="Deskripsi (opsional)"
                          className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                        />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <select
                            value={editPriority}
                            onChange={(event) =>
                              setEditPriority(event.target.value as TodoPriority)
                            }
                            className="rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                          >
                            <option value="low">Prioritas: Rendah</option>
                            <option value="medium">Prioritas: Sedang</option>
                            <option value="high">Prioritas: Tinggi</option>
                          </select>
                          <input
                            type="date"
                            value={editDueDate}
                            onChange={(event) => setEditDueDate(event.target.value)}
                            className="rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="cursor-pointer rounded-lg border border-stone-200 px-3.5 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-100"
                          >
                            Batal
                          </button>
                          <button
                            type="submit"
                            disabled={isSavingEdit}
                            className="cursor-pointer rounded-lg bg-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            {isSavingEdit ? "Menyimpan..." : "Simpan"}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-start gap-3.5">
                        {/* Tombol checkbox selesai */}
                        <button
                          type="button"
                          onClick={() => handleToggleComplete(todo)}
                          disabled={!user.emailVerified}
                          aria-label={
                            todo.isCompleted
                              ? "Tandai belum selesai"
                              : "Tandai selesai"
                          }
                          className={`mt-0.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                            todo.isCompleted
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-stone-300 bg-white hover:border-emerald-600"
                          }`}
                        >
                          {todo.isCompleted ? (
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M20 6L9 17l-5-5" />
                            </svg>
                          ) : null}
                        </button>

                        {/* Isi todo */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              className={`text-sm font-semibold ${
                                todo.isCompleted
                                  ? "text-stone-400 line-through"
                                  : "text-stone-900"
                              }`}
                            >
                              {todo.title}
                            </p>
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${priorityStyle.badgeClass}`}
                            >
                              {priorityStyle.label}
                            </span>
                            {todo.dueDate ? (
                              <span className="text-xs text-stone-500">
                                Tenggat: {todo.dueDate}
                              </span>
                            ) : null}
                          </div>

                          {todo.description ? (
                            <p
                              className={`mt-1 text-sm ${
                                todo.isCompleted
                                  ? "text-stone-400 line-through"
                                  : "text-stone-600"
                              }`}
                            >
                              {todo.description}
                            </p>
                          ) : null}
                        </div>

                        {/* Tombol aksi Edit & Hapus */}
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditing(todo)}
                            disabled={!user.emailVerified}
                            className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTodo(todo.id)}
                            disabled={!user.emailVerified}
                            className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
