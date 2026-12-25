import { guessLanguage, normalizeIsbn, titleWords, ValidationError, words, type BookMatch, type Language } from "@whatbook/shared";

export type FoundBook = Omit<BookMatch, "workId">;
/** Finds books by ISBN or by free text such as a title and author. */
export type Lookup = (query: string) => Promise<FoundBook[]>;

interface Options {
  googleKey?: string;
  fetch?: typeof fetch;
  /** Open Library allows one request per second to callers who give no contact details. */
  openLibraryGapMs?: number;
}

const MAX_RESULTS = 8;
const CACHE_SIZE = 500;
/** How long to go straight to the backup after Open Library fails, so that nobody waits for it book after book. */
const PAUSE_MS = 60_000;
const OPEN_LIBRARY_LANGUAGES: Record<string, Language> = { spa: "es", eng: "en" };

/** Catalogues contain mistakes; what we could not save must not stop a parent from adding the book. */
function clean(b: FoundBook): FoundBook {
  const short = (s: string | null) => (s ? s.trim().slice(0, 200) || null : null);
  let isbn: string | null = null;
  try {
    isbn = normalizeIsbn(b.isbn);
  } catch {
    // Left out.
  }
  // "Vamos a cazar un oso" filed as English is a mistake, but "El Deafo" is not: let the parent say.
  const seems = guessLanguage(b.title);
  const language = seems && b.language && seems !== b.language ? null : b.language;
  return { ...b, title: short(b.title)!, author: short(b.author), publisher: short(b.publisher), isbn, language };
}

interface Candidate {
  book: FoundBook;
  /** How many editions the catalogue knows of the same story, if it says: the original has many, a spin-off few. */
  editions: number;
}

/** What a parent most likely meant goes first. Returns whether anything has every word they typed. */
function rank(query: string, candidates: Candidate[]): { books: FoundBook[]; sure: boolean } {
  const all = words(query).split(" ");
  const long = all.filter((w) => w.length > 3);
  const wanted = long.length ? long : all;
  const scored = candidates.map(({ book, editions }) => {
    const author = words(book.author ?? "").split(" ");
    const has = new Set([...words(book.title).split(" "), ...author]);
    const share = wanted.filter((w) => has.has(w)).length / wanted.length;
    const rest = all.filter((w) => !author.includes(w)).join(" ");
    const exact = [query, rest].some((q) => titleWords(q) !== "" && titleWords(q) === titleWords(book.title));
    const complete = (book.author ? 1 : 0) + (book.language ? 0.3 : 0) + (book.coverUrl ? 0.3 : 0);
    return { book, share, score: share * 10 + (exact ? 6 : 0) + complete + Math.log10(Math.min(editions, 1000) || 1) };
  });
  const sure = scored.some((s) => s.share === 1);
  const seen = new Set<string>();
  const books = scored
    .filter((s) => !sure || s.share > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.book)
    .filter((b) => {
      const key = [titleWords(b.title), words(b.author ?? ""), b.language].join("|");
      return !seen.has(key) && seen.add(key);
    });
  return { books: books.slice(0, MAX_RESULTS), sure };
}

class Paused extends Error {}

export function createLookup({ googleKey, fetch: get = (...args) => fetch(...args), openLibraryGapMs = 1000 }: Options = {}): Lookup {
  const cache = new Map<string, FoundBook[]>();
  let nextSlot = 0;
  let pausedUntil = 0;

  async function json(url: string, headers: Record<string, string>, beforeEach = async () => {}): Promise<any> {
    for (let attempt = 1; ; attempt++) {
      await beforeEach();
      try {
        const res = await get(url, { headers, signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
        return await res.json();
      } catch (err) {
        // Connections to Open Library drop now and then; one retry is usually enough.
        if (attempt === 2 || err instanceof Paused) throw err;
      }
    }
  }

  async function waitForSlot() {
    const at = Math.max(Date.now(), nextSlot);
    nextSlot = at + openLibraryGapMs;
    await new Promise((resolve) => setTimeout(resolve, at - Date.now()));
    // Another lookup may have found it down while this one waited.
    if (Date.now() < pausedUntil) throw new Paused();
  }

  async function openLibrary(query: string, isbn: string | null): Promise<Candidate[]> {
    if (Date.now() < pausedUntil) throw new Paused();
    try {
      return await searchOpenLibrary(query, isbn);
    } catch (err) {
      if (!(err instanceof Paused)) pausedUntil = Date.now() + PAUSE_MS;
      throw err;
    }
  }

  async function searchOpenLibrary(query: string, isbn: string | null): Promise<Candidate[]> {
    const params = new URLSearchParams({
      q: isbn ? `isbn:${isbn}` : query.replace(/[^\p{L}\p{N}\s]/gu, " "),
      limit: String(MAX_RESULTS),
      // Editions are only returned when "key" is requested too.
      fields: "key,author_name,edition_count,editions,editions.key,editions.title,editions.language,editions.publisher,editions.isbn,editions.cover_i",
    });
    const data = await json(`https://openlibrary.org/search.json?${params}`, { "User-Agent": "Cuentiboo/0.1" }, waitForSlot);
    return (data.docs ?? []).flatMap((doc: any) =>
      (doc.editions?.docs ?? [])
        // Skip editions known to be only in languages the app does not handle.
        .filter((e: any) => e.title && (!e.language?.length || e.language.some((l: string) => OPEN_LIBRARY_LANGUAGES[l])))
        .map((e: any): Candidate => {
          const languages = (e.language ?? []).map((l: string) => OPEN_LIBRARY_LANGUAGES[l]).filter(Boolean);
          return { editions: doc.edition_count ?? 1, book: {
            source: "openLibrary",
            title: e.title,
            author: doc.author_name?.[0] ?? null,
            language: languages.length === 1 ? languages[0] : null,
            publisher: e.publisher?.[0] ?? null,
            isbn: isbn ?? e.isbn?.find((i: string) => i.length === 13) ?? e.isbn?.[0] ?? null,
            coverUrl: e.cover_i > 0 ? `https://covers.openlibrary.org/b/id/${e.cover_i}-L.jpg` : null,
          } };
        }),
    );
  }

  async function googleBooks(query: string, isbn: string | null): Promise<Candidate[]> {
    const params = new URLSearchParams({
      q: isbn ? `isbn:${isbn}` : query,
      maxResults: String(MAX_RESULTS),
      printType: "books",
      // Google refuses requests from servers whose country it cannot work out.
      country: "ES",
    });
    const data = await json(
      `https://www.googleapis.com/books/v1/volumes?${params}`,
      googleKey ? { "X-Goog-Api-Key": googleKey } : {},
    );
    return (data.items ?? [])
      .map((item: any) => item.volumeInfo)
      .filter((v: any) => v?.title && ["es", "en"].includes(v.language))
      .map((v: any): Candidate => ({ editions: 1, book: {
        source: "googleBooks",
        title: v.title,
        author: v.authors?.[0] ?? null,
        language: v.language,
        publisher: v.publisher ?? null,
        isbn: isbn ?? v.industryIdentifiers?.find((i: any) => i.type === "ISBN_13")?.identifier ?? null,
        coverUrl: v.imageLinks?.thumbnail?.replace(/^http:/, "https:") ?? null,
      } }));
  }

  return async (query) => {
    // Ten or more digits means a typed ISBN; a wrong check digit is reported as such.
    const isbn = /^[\d\s-]{9,}[\dXx]$/.test(query.trim()) ? normalizeIsbn(query) : null;
    const key = isbn ?? query.trim().toLowerCase();
    const cached = cache.get(key);
    if (cached) return cached;

    let mainAnswered = false;
    let candidates: Candidate[] = [];
    let best: FoundBook[] = [];
    for (const source of [openLibrary, googleBooks]) {
      try {
        const found = (await source(query, isbn))
          .filter((c) => String(c.book.title).trim()).map((c) => ({ ...c, book: clean(c.book) }));
        if (source === openLibrary) mainAnswered = true;
        candidates = [...candidates, ...found];
        const { books, sure } = rank(query, candidates);
        best = isbn ? candidates.map((c) => c.book) : books;
        // Only when nothing has every word, perhaps because of a typo, is the second catalogue worth asking as well.
        if (isbn ? best.length : sure) {
          if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!);
          cache.set(key, best);
          return best;
        }
      } catch (err) {
        if (!(err instanceof Paused)) console.warn("Book lookup failed:", err instanceof Error ? err.message : err);
      }
    }
    // "Not found" is only true if the main catalogue actually answered.
    if (!mainAnswered && !best.length) throw new ValidationError("lookup");
    return best;
  };
}
