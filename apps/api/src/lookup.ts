import { normalizeIsbn, ValidationError, type BookMatch, type Language } from "@whatbook/shared";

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

  async function openLibrary(query: string, isbn: string | null): Promise<FoundBook[]> {
    if (Date.now() < pausedUntil) throw new Paused();
    try {
      return await searchOpenLibrary(query, isbn);
    } catch (err) {
      if (!(err instanceof Paused)) pausedUntil = Date.now() + PAUSE_MS;
      throw err;
    }
  }

  async function searchOpenLibrary(query: string, isbn: string | null): Promise<FoundBook[]> {
    const params = new URLSearchParams({
      q: isbn ? `isbn:${isbn}` : query.replace(/[^\p{L}\p{N}\s]/gu, " "),
      limit: String(MAX_RESULTS),
      // Editions are only returned when "key" is requested too.
      fields: "key,author_name,editions,editions.key,editions.title,editions.language,editions.publisher,editions.isbn,editions.cover_i",
    });
    const data = await json(`https://openlibrary.org/search.json?${params}`, { "User-Agent": "WhatBook/0.1" }, waitForSlot);
    return (data.docs ?? []).flatMap((doc: any) =>
      (doc.editions?.docs ?? [])
        // Skip editions known to be only in languages the app does not handle.
        .filter((e: any) => e.title && (!e.language?.length || e.language.some((l: string) => OPEN_LIBRARY_LANGUAGES[l])))
        .map((e: any): FoundBook => {
          const languages = (e.language ?? []).map((l: string) => OPEN_LIBRARY_LANGUAGES[l]).filter(Boolean);
          return {
            source: "openLibrary",
            title: e.title,
            author: doc.author_name?.[0] ?? null,
            language: languages.length === 1 ? languages[0] : null,
            publisher: e.publisher?.[0] ?? null,
            isbn: isbn ?? e.isbn?.find((i: string) => i.length === 13) ?? e.isbn?.[0] ?? null,
            coverUrl: e.cover_i > 0 ? `https://covers.openlibrary.org/b/id/${e.cover_i}-L.jpg` : null,
          };
        }),
    );
  }

  async function googleBooks(query: string, isbn: string | null): Promise<FoundBook[]> {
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
      .map((v: any): FoundBook => ({
        source: "googleBooks",
        title: v.title,
        author: v.authors?.[0] ?? null,
        language: v.language,
        publisher: v.publisher ?? null,
        isbn: isbn ?? v.industryIdentifiers?.find((i: any) => i.type === "ISBN_13")?.identifier ?? null,
        coverUrl: v.imageLinks?.thumbnail?.replace(/^http:/, "https:") ?? null,
      }));
  }

  return async (query) => {
    // Ten or more digits means a typed ISBN; a wrong check digit is reported as such.
    const isbn = /^[\d\s-]{9,}[\dXx]$/.test(query.trim()) ? normalizeIsbn(query) : null;
    const key = isbn ?? query.trim().toLowerCase();
    const cached = cache.get(key);
    if (cached) return cached;

    const failures: unknown[] = [];
    for (const source of [openLibrary, googleBooks]) {
      try {
        const found = await source(query, isbn);
        if (found.length) {
          if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!);
          cache.set(key, found);
          return found;
        }
      } catch (err) {
        failures.push(err);
        if (!(err instanceof Paused)) console.warn("Book lookup failed:", err instanceof Error ? err.message : err);
      }
    }
    // "Not found" is only true if the main catalogue actually answered.
    if (failures.length === 2) throw new ValidationError("lookup");
    return [];
  };
}
