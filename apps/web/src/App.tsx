import { useEffect, useState } from "react";
import type { Book } from "@whatbook/shared";
import { api } from "./api";
import { BookForm } from "./components/BookForm";
import "./styles.css";

const LANGUAGE_LABEL = { en: "English", es: "Español" } as const;

export function App() {
  const [books, setBooks] = useState<Book[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Book | "new" | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      api
        .listBooks(query)
        .then((data) => !cancelled && setBooks(data))
        .catch((err) => !cancelled && setError(err.message))
        .finally(() => !cancelled && setLoading(false));
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  function onSaved(saved: Book) {
    setEditing(null);
    setBooks((current) => {
      const exists = current.some((b) => b.id === saved.id);
      const next = exists ? current.map((b) => (b.id === saved.id ? saved : b)) : [...current, saved];
      return next.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
    });
  }

  async function remove(book: Book) {
    if (!window.confirm(`Delete "${book.title}"?`)) return;
    try {
      await api.deleteBook(book.id);
      setBooks((current) => current.filter((b) => b.id !== book.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the book");
    }
  }

  return (
    <main className="app">
      <header>
        <h1>WhatBook</h1>
        <button onClick={() => setEditing("new")}>Add book</button>
      </header>

      {error && <p className="error" role="alert">{error}</p>}

      {editing && (
        <BookForm
          book={editing === "new" ? undefined : editing}
          onSaved={onSaved}
          onCancel={() => setEditing(null)}
        />
      )}

      <input
        className="search"
        type="search"
        placeholder="Search by title or author"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search books"
      />

      {loading ? (
        <p className="muted">Loading…</p>
      ) : books.length === 0 ? (
        <p className="muted">{query ? "No books match your search." : "No books yet. Add your first one."}</p>
      ) : (
        <ul className="books">
          {books.map((book) => (
            <li key={book.id}>
              <div>
                <strong>{book.title}</strong>
                {book.author && <span> · {book.author}</span>}
                <div className="meta">
                  {LANGUAGE_LABEL[book.language]}
                  {book.ageMin !== null || book.ageMax !== null
                    ? ` · ages ${book.ageMin ?? "?"}–${book.ageMax ?? "?"}`
                    : ""}
                </div>
                {book.notes && <div className="notes">{book.notes}</div>}
              </div>
              <div className="actions">
                <button onClick={() => setEditing(book)}>Edit</button>
                <button className="danger" onClick={() => remove(book)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
