import { bestMatch, fold, guessLanguage, type BookMatch, type Language, type ScannedBook } from "./index.js";
import { ApiError, type createApi } from "./client.js";
import type { Messages } from "./messages.js";

/** A book waiting for the parent to confirm it. */
export interface Row {
  id: number;
  /** The id it will have in the library, so that trying again never adds it twice. */
  workId: string;
  title: string;
  author: string | null;
  isbn: string | null;
  language: Language;
  /** undefined while we look it up, null when no catalogue has it. */
  match: BookMatch | null | undefined;
  owned: boolean;
  chosen: boolean;
  added: boolean;
}
type MyEdition = BookMatch & { owned: boolean };

export interface Adding {
  rows: Row[];
  busy: "reading" | "saving" | null;
  /** Made when shown, so that it follows the language. */
  notice: ((t: Messages) => string) | null;
  error: ApiError | null;
  /** Photos kept when reading fails, so that nobody has to take them again. */
  unread: string[] | null;
}
const NOTHING: Adding = { rows: [], busy: null, notice: null, error: null, unread: null };

export const ready = (r: Row) => r.chosen && !r.added && r.title.trim() !== "";
/** No catalogue has that barcode, so only the parent can say what it is. */
export const needsTitle = (r: Row) => !r.title || (r.match === null && !!r.isbn && !r.author && !r.owned && !r.added);
/** A barcode already read. No title yet while it is being looked up; null if no catalogue has it. */
export interface Scanned { id: string; isbn: string; title: string | null | undefined; author: string | null; coverUrl: string | null }
export const scannedOf = (rows: Row[]): Scanned[] => rows.filter((r) => r.isbn && !r.added).map((r) => ({
  id: r.workId, isbn: r.isbn!, title: r.match === undefined ? undefined : r.match?.title ?? null, author: r.match?.author ?? null, coverUrl: r.match?.coverUrl ?? null,
}));
/** Books use 978 and 979; anything else is another product's code. */
export const isBookCode = (code: string) => /^97[89]\d{10}$/.test(code);

const sameBook = (a: Row, b: Row) =>
  (a.isbn !== null && a.isbn === b.isbn) || (a.title !== "" && fold(a.title) === fold(b.title) && a.language === b.language);
const toError = (err: unknown) => (err instanceof ApiError ? err : new ApiError("server"));

/** The books being added, on the web and on the phone. It outlives the page, so nothing is lost by looking elsewhere. */
export function createAdding(api: ReturnType<typeof createApi>, newId: () => string) {
  let state = NOTHING;
  let nextId = 0;
  /** Goes up when everything is cleared, so that answers still on their way are ignored. */
  let round = 0;
  const listeners = new Set<() => void>();
  const set = (change: Partial<Adding>) => {
    state = { ...state, ...change };
    listeners.forEach((l) => l());
  };
  const patch = (id: number, change: Partial<Row>) => set({ rows: state.rows.map((r) => (r.id === id ? { ...r, ...change } : r)) });
  /** Newest first, and never the same book twice. */
  const put = (fresh: Row[]) => set({ rows: [
    ...fresh.filter((f, i) => !state.rows.some((r) => !r.added && sameBook(r, f)) && !fresh.slice(0, i).some((r) => sameBook(r, f))),
    ...state.rows,
  ] });
  const newRow = (b: { title: string; author: string | null; isbn: string | null; language: Language | null }, match: Row["match"], owned = false): Row =>
    ({ title: b.title, author: b.author, isbn: b.isbn, id: nextId++, workId: newId(), language: b.language ?? guessLanguage(b.title) ?? "es", match, owned, chosen: !owned, added: false });

  /** The same title in another language is another book on the shelf: Elmer is Elmer in both. */
  function matchRow(match: BookMatch, own: MyEdition[]): Row {
    const owned = own.some((e) => e.owned && ((e.isbn && e.isbn === match.isbn) ||
      (e.workId === match.workId && e.title === match.title && (!match.language || e.language === match.language))));
    return newRow(match, match, owned);
  }

  async function myEditions(): Promise<MyEdition[]> {
    return (await api.listWorks("")).flatMap((w) => w.editions.map((e) => ({
      source: "openLibrary" as const, title: e.title, author: w.author, language: e.language, publisher: e.publisher,
      isbn: e.isbn, coverUrl: e.coverUrl, workId: w.id, owned: e.owned,
    })));
  }

  /** Our own library first, which is free and instant; then the outside catalogues. */
  const byIsbn = async (isbn: string, own: MyEdition[]): Promise<BookMatch | null> =>
    own.find((e) => e.isbn === isbn) ?? (await api.lookup(isbn))[0] ?? null;

  async function identify(book: ScannedBook, own: MyEdition[]): Promise<{ match: BookMatch | null; owned: boolean }> {
    try {
      const mine = bestMatch(book, own.filter((e) => e.owned)) ?? bestMatch(book, own);
      if (mine) return { match: mine, owned: own.some((e) => e.owned && e.workId === mine.workId && e.title === mine.title && e.language === mine.language) };
      const exact = book.isbn && (await byIsbn(book.isbn, own));
      return { match: exact || bestMatch(book, await api.lookup([book.title, book.author].filter(Boolean).join(" "))), owned: false };
    } catch {
      // The photo already gave us a title, so the parent can still add the book.
      return { match: null, owned: false };
    }
  }

  async function addToShelf({ match, title, author, isbn, language, workId }: Row) {
    const edition = {
      title: match?.title ?? title, language, publisher: match?.publisher ?? null, translator: null,
      isbn: match?.isbn ?? isbn, coverUrl: match?.coverUrl ?? null, owned: true,
    };
    if (!match?.workId) {
      await api.createWork({
        id: workId, author: match?.author ?? author, illustrator: null, originalLanguage: null,
        ageMin: null, ageMax: null, notes: null, dna: null, plot: null, edition,
      });
      return;
    }
    // We already have a page for this story: mark that edition as ours, or add the missing language.
    const work = await api.getWork(match.workId);
    const existing = work.editions.find((e) => e.language === language);
    if (!existing) await api.addEdition(work.id, edition);
    else if (!existing.owned) {
      await api.updateEdition(work.id, existing.id, {
        ...existing, owned: true, isbn: existing.isbn ?? edition.isbn,
        publisher: existing.publisher ?? edition.publisher, coverUrl: existing.coverUrl ?? edition.coverUrl,
      });
    }
  }

  return {
    get: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    say: (notice: Adding["notice"]) => set({ notice }),
    patch,
    remove: (id: number) => set({ rows: state.rows.filter((r) => r.id !== id) }),
    /** On leaving the page: what is done goes, and what still waits stays. */
    tidy: () => set({ rows: state.rows.filter((r) => !r.added), notice: null, ...(state.busy ? {} : { error: null, unread: null }) }),
    /** For another family, or none. */
    clear: () => {
      round++;
      set(NOTHING);
    },

    async addIsbn(isbn: string) {
      const row = newRow({ title: "", author: null, isbn, language: null }, undefined);
      put([row]);
      try {
        const own = await myEditions();
        const match = await byIsbn(isbn, own);
        if (match) {
          const { title, author, language, owned, chosen } = matchRow(match, own);
          return patch(row.id, { title, author, language, owned, chosen, match });
        }
      } catch {
        // The list asks for the title instead.
      }
      patch(row.id, { match: null });
    },

    /** Prepares the photos, then one request for them all, then the details of each book. */
    async read(prepare: () => Promise<string[]>) {
      if (state.busy) return;
      const mine = round;
      set({ error: null, notice: null, busy: "reading" });
      try {
        const photos = await prepare();
        if (mine !== round || !photos.length) return;
        set({ unread: photos });
        const [books, own] = await Promise.all([api.scan(photos), myEditions()]);
        if (mine !== round) return;
        set({ unread: null });
        if (!books.length) return set({ notice: (t) => t.add.nothingRead });
        const fresh = books.map((b) => newRow(b, undefined));
        put(fresh);
        set({ busy: null });
        // A few at a time; the server spaces out the requests to each catalogue.
        const queue = fresh.map((row, i) => [row.id, books[i]] as const);
        const worker = async () => {
          for (let next = queue.shift(); next && mine === round; next = queue.shift()) {
            const { match, owned } = await identify(next[1], own);
            patch(next[0], { match, ...(owned && { owned, chosen: false }) });
          }
        };
        void Promise.all([worker(), worker(), worker(), worker()]);
      } catch (err) {
        if (mine === round) set({ error: toError(err) });
      } finally {
        if (mine === round && state.busy === "reading") set({ busy: null });
      }
    },

    /** No catalogue has it, but we may. */
    async addTitle(title: string, author: string | null) {
      const mine = round;
      const own = await myEditions().catch(() => []);
      const match = bestMatch({ title, author, language: null }, own);
      if (mine === round) put([match ? matchRow(match, own) : newRow({ title, author, isbn: null, language: null }, null)]);
    },

    async addMatch(match: BookMatch) {
      const mine = round;
      try {
        const own = await myEditions();
        if (mine === round) put([matchRow(match, own)]);
      } catch (err) {
        if (mine === round) set({ error: toError(err) });
      }
    },

    async save() {
      if (state.busy) return;
      const mine = round;
      set({ busy: "saving", error: null });
      for (const row of state.rows.filter(ready)) {
        try {
          await addToShelf(row);
          if (mine !== round) return;
          patch(row.id, { added: true, chosen: false });
        } catch (err) {
          if (mine !== round) return;
          // The rest can still be added; this one stays on the list.
          const error = toError(err);
          set({ error });
          if (error.code === "network") break;
        }
      }
      set({ busy: null });
    },
  };
}
