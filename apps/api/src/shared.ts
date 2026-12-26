import { primaryEdition, titleWords, words, type Edition, type Plot, type Work } from "@whatbook/shared";
import { slug } from "./books.js";
import type { Database } from "./db.js";
import { starterBooks } from "./seed.js";
import type { NewWork } from "./works.js";

/** A book every family can see, kept once. A family gets rows of its own only for the books it does something with. */
export interface SharedBook {
  id: string;
  /** As it is copied to a family that does something with it. */
  input: NewWork;
  /** Its parts as a family reads them, apart from the ids, which differ for each family. */
  work: Omit<Work, "id" | "editions">;
  /** What it is listed under. */
  title: string;
  /** In the order they are listed; "n" is the place in "input", which names the edition. */
  editions: (Omit<Edition, "id" | "workId"> & { n: number })[];
}
export interface SharedBooks {
  /** By id, in the order they are listed. */
  all: Map<string, SharedBook>;
  /** Those that are the same book as one with this title and author. */
  matching(title: string, author: string | null): SharedBook[];
}

/** The order books are listed in. */
export const { compare: byTitle } = new Intl.Collator("es");

/** Changes whenever what families share does, so that each server knows when to read it again. */
export const changed = (db: Database) => db.prepare("UPDATE shared_rev SET n = n + 1");
export const revision = (db: Database) => db.prepare("SELECT n FROM shared_rev");

const plotKey = (p: Plot) => p.es ?? p.en;

function prepare(id: string, input: NewWork): SharedBook {
  const { editions, catalogueId: _, ...work } = input;
  const listed = editions.map((e, n) => ({
    n, title: e.title, language: e.language, publisher: e.publisher ?? null, translator: e.translator ?? null,
    isbn: e.isbn ?? null, coverUrl: e.coverUrl ?? null, owned: !!e.owned,
  })).sort((a, b) => (a.language === b.language ? (a.title < b.title ? -1 : 1) : a.language < b.language ? 1 : -1));
  return {
    id,
    title: primaryEdition({ editions: listed } as unknown as Work).title,
    input: { ...input, catalogueId: id },
    work: {
      author: work.author ?? null, illustrator: work.illustrator ?? null, originalLanguage: work.originalLanguage ?? null,
      ageMin: work.ageMin ?? null, ageMax: work.ageMax ?? null, notes: work.notes ?? null, dna: work.dna ?? null, plot: work.plot ?? null,
    },
    editions: listed,
  };
}

/** The starting books and every approved one. */
export function createSharedBooks(db: Database) {
  // Public facts about books, the same for everyone: safe to keep between requests.
  let kept: { rev: number; books: SharedBooks } | null = null;

  async function read(): Promise<SharedBooks> {
    const [approved, fixes] = await db.batch<{ id: string; data: string; was: string; plot: string }>([
      db.prepare("SELECT id, data FROM catalogue WHERE status = 'approved' ORDER BY seq"),
      db.prepare("SELECT was, plot FROM plot_fixes"),
    ]);
    const better = new Map(fixes.results.map((f) => [f.was, JSON.parse(f.plot) as Plot]));
    const all = new Map<string, SharedBook>();
    const titled = new Map<string, { author: string[]; book: SharedBook }[]>();
    const matching = (title: string, author: string | null) => {
      const names = words(author ?? "").split(" ");
      return (titled.get(titleWords(title)) ?? [])
        // An unknown author matches any.
        .filter((c) => !author || !c.author.length || c.author.some((w) => names.includes(w)))
        .map((c) => c.book);
    };
    const add = (book: SharedBook) => {
      // The same book in two lists is shown once.
      if (book.editions.some((e) => matching(e.title, book.work.author).length)) return;
      all.set(book.id, book);
      const author = words(book.work.author ?? "").split(" ").filter((w) => w.length > 2);
      for (const e of book.editions) {
        const title = titleWords(e.title);
        titled.set(title, [...(titled.get(title) ?? []), { author, book }]);
      }
    };
    for (const input of starterBooks()) {
      // The starting books come with the app, so they need the corrections made since.
      const fixed = input.plot && better.get(plotKey(input.plot)!);
      add(prepare(`start-${slug(input)}`, fixed ? { ...input, plot: fixed } : input));
    }
    for (const row of approved.results) add(prepare(row.id, JSON.parse(row.data) as NewWork));
    // Sorted once, here, so that no request has to sort them all.
    return { all: new Map([...all].sort(([, a], [, b]) => byTitle(a.title, b.title))), matching };
  }

  return {
    /** As they are at this revision. */
    async at(rev: number): Promise<SharedBooks> {
      if (kept?.rev !== rev) kept = { rev, books: await read() };
      return kept.books;
    },
  };
}
export type SharedStore = ReturnType<typeof createSharedBooks>;
