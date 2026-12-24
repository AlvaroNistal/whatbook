import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Book, BookInput, Language } from "@whatbook/shared";

interface Row {
  id: string;
  title: string;
  author: string | null;
  language: string;
  age_min: number | null;
  age_max: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

const toBook = (r: Row): Book => ({
  id: r.id,
  title: r.title,
  author: r.author,
  language: r.language as Language,
  ageMin: r.age_min,
  ageMax: r.age_max,
  notes: r.notes,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/** Escape LIKE wildcards so a search for "50%" matches literally. */
const likeTerm = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export function createBookStore(db: DatabaseSync) {
  return {
    list(query?: string): Book[] {
      const q = query?.trim();
      const rows = q
        ? (db
            .prepare(
              `SELECT * FROM books
               WHERE title LIKE ? ESCAPE '\\' OR author LIKE ? ESCAPE '\\'
               ORDER BY title COLLATE NOCASE`,
            )
            .all(likeTerm(q), likeTerm(q)) as unknown as Row[])
        : (db.prepare("SELECT * FROM books ORDER BY title COLLATE NOCASE").all() as unknown as Row[]);
      return rows.map(toBook);
    },

    get(id: string): Book | null {
      const row = db.prepare("SELECT * FROM books WHERE id = ?").get(id) as unknown as Row | undefined;
      return row ? toBook(row) : null;
    },

    create(input: BookInput): Book {
      const now = new Date().toISOString();
      const id = randomUUID();
      db.prepare(
        `INSERT INTO books (id, title, author, language, age_min, age_max, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, input.title, input.author, input.language, input.ageMin, input.ageMax, input.notes, now, now);
      return this.get(id)!;
    },

    update(id: string, input: BookInput): Book | null {
      const result = db
        .prepare(
          `UPDATE books SET title = ?, author = ?, language = ?, age_min = ?, age_max = ?, notes = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(input.title, input.author, input.language, input.ageMin, input.ageMax, input.notes, new Date().toISOString(), id);
      return result.changes ? this.get(id) : null;
    },

    remove(id: string): boolean {
      return db.prepare("DELETE FROM books WHERE id = ?").run(id).changes > 0;
    },
  };
}

export type BookStore = ReturnType<typeof createBookStore>;
