/**
 * Integration test end-to-end untuk seluruh API Route Handlers Next.js:
 * - POST   /api/auth/register
 * - POST   /api/auth/login
 * - POST   /api/auth/logout
 * - GET    /api/auth/me
 * - POST   /api/auth/verify-email
 * - POST   /api/auth/resend-verification
 * - GET    /api/todos
 * - POST   /api/todos
 * - GET    /api/todos/[id]
 * - PATCH  /api/todos/[id]
 * - DELETE /api/todos/[id]
 *
 * Kita me-mock `next/headers` (`cookies()`) dengan Map in-memory agar cookie
 * JWT HttpOnly bekerja seperti di browser asli saat pengujian.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanupTestDatabase, setupTestDatabase } from "./helpers/test-db";

/** Penyimpanan cookie in-memory untuk simulasi browser selama test berjalan. */
const mockCookieJar = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mockCookieJar.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
  }),
}));

import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as resendVerificationPost } from "@/app/api/auth/resend-verification/route";
import { POST as verifyEmailPost } from "@/app/api/auth/verify-email/route";
import {
  DELETE as todoDelete,
  GET as todoDetailGet,
  PATCH as todoPatch,
} from "@/app/api/todos/[id]/route";
import { GET as todosGet, POST as todosPost } from "@/app/api/todos/route";

/**
 * Helper untuk menyalin cookie `todo_session` dari `Response` API ke cookie jar mock.
 *
 * @param response Response dari API route Next.js.
 */
function syncCookieFromResponse(response: Response): void {
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) return;

  const match = setCookie.match(/todo_session=([^;]*)/);
  if (!match) return;

  const value = match[1];
  if (!value) {
    mockCookieJar.delete("todo_session");
  } else {
    mockCookieJar.set("todo_session", value);
  }
}

/** Helper untuk membuat objek `Request` JSON standar. */
function jsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Alur Lengkap API Auth & Todo CRUD", () => {
  beforeEach(() => {
    mockCookieJar.clear();
    setupTestDatabase();
  });

  afterEach(() => {
    mockCookieJar.clear();
    cleanupTestDatabase();
  });

  it("menjalankan siklus penuh: register -> 403 sebelum verify -> verify email -> CRUD todo -> isolasi user -> logout", async () => {
    // 1. Sebelum login, /api/auth/me dan /api/todos harus mengembalikan 401.
    expect((await meGet()).status).toBe(401);
    expect((await todosGet(new Request("http://localhost:3000/api/todos"))).status).toBe(401);

    // 2. Register user pertama (A) -> 201 Created + cookie JWT + link verifikasi dev.
    const regResA = await registerPost(
      jsonRequest("http://localhost:3000/api/auth/register", "POST", {
        name: "User A",
        email: "usera@contoh.com",
        password: "PasswordA123!",
      })
    );
    expect(regResA.status).toBe(201);
    syncCookieFromResponse(regResA);

    const regDataA = (await regResA.json()) as {
      user: { emailVerified: boolean };
      devVerificationUrl: string;
    };
    expect(regDataA.user.emailVerified).toBe(false);

    // 3. Register email duplikat harus mengembalikan 409 Conflict.
    const dupRes = await registerPost(
      jsonRequest("http://localhost:3000/api/auth/register", "POST", {
        name: "Duplikat",
        email: "usera@contoh.com",
        password: "PasswordLain123!",
      })
    );
    expect(dupRes.status).toBe(409);

    // 4. Karena email belum diverifikasi, POST /api/todos harus ditolak 403 Forbidden.
    const blockedCreateRes = await todosPost(
      jsonRequest("http://localhost:3000/api/todos", "POST", {
        title: "Harusnya ditolak",
      })
    );
    expect(blockedCreateRes.status).toBe(403);

    // 5. Minta ulang link verifikasi email, lalu pakai token terbarunya.
    const resendRes = await resendVerificationPost(
      new Request("http://localhost:3000/api/auth/resend-verification", {
        method: "POST",
      })
    );
    expect(resendRes.status).toBe(200);
    const resendData = (await resendRes.json()) as { devVerificationUrl: string };
    const token = new URL(resendData.devVerificationUrl).searchParams.get("token");
    expect(token).toBeTruthy();

    const verifyRes = await verifyEmailPost(
      jsonRequest("http://localhost:3000/api/auth/verify-email", "POST", { token })
    );
    expect(verifyRes.status).toBe(200);

    // 6. Setelah terverifikasi, POST /api/todos harus sukses (201 Created).
    const createRes = await todosPost(
      jsonRequest("http://localhost:3000/api/todos", "POST", {
        title: "Belajar JWT dan Cookie",
        description: "Praktek di Next.js App Router",
        priority: "high",
        dueDate: "2026-12-31",
      })
    );
    expect(createRes.status).toBe(201);
    const createData = (await createRes.json()) as {
      todo: { id: number; title: string; isCompleted: boolean };
    };
    const todoId = createData.todo.id;
    expect(createData.todo.isCompleted).toBe(false);

    // 7. GET /api/todos?status=active&q=JWT harus menemukan todo tersebut.
    const listRes = await todosGet(
      new Request("http://localhost:3000/api/todos?status=active&q=JWT")
    );
    expect(listRes.status).toBe(200);
    const listData = (await listRes.json()) as {
      todos: Array<{ id: number }>;
      stats: { total: number; active: number; completed: number };
    };
    expect(listData.todos).toHaveLength(1);
    expect(listData.stats).toEqual({ total: 1, active: 1, completed: 0 });

    // 8. PATCH /api/todos/[id] untuk menandai selesai & ubah judul.
    const patchRes = await todoPatch(
      jsonRequest(`http://localhost:3000/api/todos/${todoId}`, "PATCH", {
        title: "Belajar JWT (Selesai)",
        isCompleted: true,
      }),
      { params: Promise.resolve({ id: String(todoId) }) }
    );
    expect(patchRes.status).toBe(200);
    const patchData = (await patchRes.json()) as {
      todo: { title: string; isCompleted: boolean };
    };
    expect(patchData.todo.title).toBe("Belajar JWT (Selesai)");
    expect(patchData.todo.isCompleted).toBe(true);

    // 9. Logout lalu login ulang dengan password salah (401) dan benar (200).
    const logoutRes = await logoutPost();
    syncCookieFromResponse(logoutRes);
    expect((await meGet()).status).toBe(401);

    const badLoginRes = await loginPost(
      jsonRequest("http://localhost:3000/api/auth/login", "POST", {
        email: "usera@contoh.com",
        password: "PasswordSalah",
      })
    );
    expect(badLoginRes.status).toBe(401);

    const okLoginRes = await loginPost(
      jsonRequest("http://localhost:3000/api/auth/login", "POST", {
        email: "usera@contoh.com",
        password: "PasswordA123!",
      })
    );
    expect(okLoginRes.status).toBe(200);
    syncCookieFromResponse(okLoginRes);

    // 10. Isolasi antar user: User B tidak boleh mengakses atau menghapus todo milik User A (404).
    const regResB = await registerPost(
      jsonRequest("http://localhost:3000/api/auth/register", "POST", {
        name: "User B",
        email: "userb@contoh.com",
        password: "PasswordB123!",
      })
    );
    syncCookieFromResponse(regResB);
    const regDataB = (await regResB.json()) as { devVerificationUrl: string };
    const tokenB = new URL(regDataB.devVerificationUrl).searchParams.get("token");
    await verifyEmailPost(
      jsonRequest("http://localhost:3000/api/auth/verify-email", "POST", {
        token: tokenB,
      })
    );

    const crossUserDetail = await todoDetailGet(
      new Request(`http://localhost:3000/api/todos/${todoId}`),
      { params: Promise.resolve({ id: String(todoId) }) }
    );
    expect(crossUserDetail.status).toBe(404);

    // 11. Login kembali sebagai User A, lalu hapus todo miliknya (200).
    const reloginA = await loginPost(
      jsonRequest("http://localhost:3000/api/auth/login", "POST", {
        email: "usera@contoh.com",
        password: "PasswordA123!",
      })
    );
    syncCookieFromResponse(reloginA);

    const delRes = await todoDelete(
      new Request(`http://localhost:3000/api/todos/${todoId}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: String(todoId) }) }
    );
    expect(delRes.status).toBe(200);

    // Menghapus ulang todo yang sama harus mengembalikan 404 Not Found.
    const delAgain = await todoDelete(
      new Request(`http://localhost:3000/api/todos/${todoId}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: String(todoId) }) }
    );
    expect(delAgain.status).toBe(404);
  });
});
