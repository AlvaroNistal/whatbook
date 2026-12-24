import type { Book, BookInput } from "@whatbook/shared";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  listBooks: (q = "") => request<Book[]>(`/api/books${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`),
  createBook: (input: BookInput) => request<Book>("/api/books", { method: "POST", body: JSON.stringify(input) }),
  updateBook: (id: string, input: BookInput) =>
    request<Book>(`/api/books/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  deleteBook: (id: string) => request<void>(`/api/books/${id}`, { method: "DELETE" }),
};
