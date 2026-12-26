/** Spanish comes first everywhere: it is the default and the first option. */
export const LANGUAGES = ["es", "en"] as const;
export type Language = (typeof LANGUAGES)[number];
import { oneOf, parseDna, SOURCES, type BookDna } from "./dna.js";
import { optionalAge, optionalText, record, ValidationError } from "./validate.js";

export * from "./child.js";
export * from "./dna.js";
export * from "./explore.js";
export * from "./library.js";
export * from "./recommend.js";
export * from "./validate.js";

/** A physical or published form of a work: one language, one publisher, one ISBN. */
export interface Edition {
  id: string;
  workId: string;
  title: string;
  language: Language;
  publisher: string | null;
  translator: string | null;
  isbn: string | null;
  coverUrl: string | null;
  /** Whether the family has this edition on its shelves. */
  owned: boolean;
}

/** What a parent can report about a plot. */
export const PLOT_PROBLEMS = ["wrong", "spoils", "unclear", "other"] as const;
export type PlotProblem = (typeof PLOT_PROBLEMS)[number];

/** What the story is about, in a few lines, without giving away the ending. */
export interface Plot {
  es: string | null;
  en: string | null;
  source: BookDna["source"];
  /** What this family has reported about these words: new ones start without. */
  problem?: PlotProblem | null;
}

/** The underlying story, independent of language or printing. */
export interface Work {
  id: string;
  author: string | null;
  illustrator: string | null;
  originalLanguage: Language | null;
  ageMin: number | null;
  ageMax: number | null;
  notes: string | null;
  /** Null until someone describes the book. */
  dna: BookDna | null;
  /** Null until someone writes it. */
  plot: Plot | null;
  editions: Edition[];
}

/** A book found in an outside catalogue, for a parent to confirm before it is added. */
export interface BookMatch {
  source: "openLibrary" | "googleBooks";
  title: string;
  author: string | null;
  /** Null when the catalogue does not say; the parent chooses. */
  language: Language | null;
  publisher: string | null;
  isbn: string | null;
  coverUrl: string | null;
  /** The book in our own library with the same ISBN or title, if there is one. */
  workId: string | null;
}

/** Most photos read in one go. */
export const MAX_PHOTOS = 6;

/** A book as read from a photo, before it is matched to a catalogue. */
export interface ScannedBook {
  title: string;
  author: string | null;
  isbn: string | null;
  language: Language | null;
}

/** Letters and numbers only, so that accents, capitals, hyphens and curly quotes never get in the way. */
/** Books whose title, author or illustrator has every word, or whose ISBN has the digits. */
export function searchWorks<T extends Pick<Work, "author" | "illustrator"> & { editions: Pick<Edition, "title" | "isbn">[] }>(works: T[], query: string): T[] {
  if (!query.trim()) return works;
  const wanted = words(query).split(" ").filter(Boolean);
  const digits = query.replace(/[\s-]/g, "");
  const isbn = /^\d{4,}/.test(digits) ? digits : null;
  if (!wanted.length) return [];
  return works.filter((w) => {
    const text = words([w.author, w.illustrator, ...w.editions.map((e) => e.title)].filter(Boolean).join(" "));
    return wanted.every((part) => text.includes(part)) || (isbn !== null && w.editions.some((e) => e.isbn?.includes(isbn)));
  });
}

export const words = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Parents and spines often drop the first article. */
export const titleWords = (s: string) => words(s).replace(/^(el|la|los|las|un|una|the|a|an) (?=.)/, "");

const TELLTALE: Record<Language, Set<string>> = {
  es: new Set("el la los las un una del y que con para su mi es se al por".split(" ")),
  en: new Set("the of and to who my is your with for an where are we you it".split(" ")),
};
/** The language a title seems to be written in, from its little words. Null when they do not say. */
export function guessLanguage(title: string): Language | null {
  const all = words(title).split(" ");
  const es = all.some((w) => TELLTALE.es.has(w)) || /[ñ¿¡]/i.test(title);
  const en = all.some((w) => TELLTALE.en.has(w));
  return es === en ? null : es ? "es" : "en";
}

/**
 * The catalogue book that a title read from a photo refers to, or null. Only the same title counts,
 * give or take a subtitle or first article. The exact title always wins over one with a subtitle.
 */
export function bestMatch<T extends { title: string; author: string | null; language: Language | null; coverUrl: string | null }>(
  book: Omit<ScannedBook, "isbn">, candidates: T[],
): T | null {
  const title = titleWords(book.title);
  // Spines often list several people, or surnames only, so one name in common is enough.
  const names = (s: string) => words(s).split(" ").filter((w) => w.length > 2);
  const score = (c: T) => {
    const whole = titleWords(c.title) === title;
    if (!title || (!whole && titleWords(c.title.split(/[:.(]/)[0]) !== title)) return 0;
    // Different authors mean different books that share a title.
    if (book.author && c.author && !names(c.author).some((n) => names(book.author!).includes(n))) return 0;
    if (book.language && c.language && c.language !== book.language) return 0;
    return 1 + (whole ? 4 : 0) + (c.language && c.language === book.language ? 2 : 0) + (c.coverUrl ? 1 : 0);
  };
  return candidates.map((c) => [score(c), c] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
}

export type EditionInput = Omit<Edition, "id" | "workId">;
export type WorkInput = Omit<Work, "id" | "editions">;
export type NewWorkInput = WorkInput & { edition: EditionInput };

const isLanguage = (v: unknown): v is Language => LANGUAGES.includes(v as Language);

/** Accepts ISBN-10 or ISBN-13 with hyphens or spaces, checks the check digit, and always returns the 13-digit form. */
export function normalizeIsbn(value: unknown): string | null {
  const text = optionalText(value, "isbn", 20);
  if (!text) return null;
  const s = text.replace(/[\s-]/g, "").toUpperCase();
  const digit = (c: string) => (c === "X" ? 10 : Number(c));
  const sum13 = (d: string) => [...d].reduce((sum, c, i) => sum + digit(c) * (i % 2 ? 3 : 1), 0) % 10;
  // Any other prefix is a different kind of product.
  const valid13 = /^97[89]\d{10}$/.test(s) && sum13(s) === 0;
  const valid10 = /^\d{9}[\dX]$/.test(s) && [...s].reduce((sum, c, i) => sum + digit(c) * (10 - i), 0) % 11 === 0;
  if (!valid13 && !valid10) throw new ValidationError("isbn", "isbn");
  return valid13 ? s : `978${s.slice(0, 9)}${(10 - sum13(`978${s.slice(0, 9)}`)) % 10}`;
}

/** Covers are shown straight from the catalogue, so only its addresses are accepted. */
function parseCoverUrl(value: unknown): string | null {
  const url = optionalText(value, "coverUrl", 500);
  if (url && !/^https:\/\/(covers\.openlibrary\.org|books\.google\.com)\//.test(url)) throw new ValidationError("invalid", "coverUrl");
  return url;
}

/** Validates an edition; partial payloads are merged over `base`. */
export function parseEditionInput(body: unknown, base?: EditionInput): EditionInput {
  const b: Record<string, unknown> = { ...base, ...record(body) };
  const title = optionalText(b.title, "title");
  if (!title) throw new ValidationError("required", "title");
  if (!isLanguage(b.language)) throw new ValidationError("invalid", "language");
  if (b.owned !== undefined && typeof b.owned !== "boolean") throw new ValidationError("invalid", "owned");
  return {
    title,
    language: b.language,
    publisher: optionalText(b.publisher, "publisher"),
    translator: optionalText(b.translator, "translator"),
    isbn: normalizeIsbn(b.isbn),
    coverUrl: parseCoverUrl(b.coverUrl),
    owned: (b.owned as boolean | undefined) ?? true,
  };
}

/** Null when it is empty in every language. */
export function parsePlot(body: unknown): Plot | null {
  const b = record(body);
  const [es, en] = LANGUAGES.map((l) => optionalText(b[l], "plot", 1000));
  if (!es && !en) return null;
  const problem = b.problem ? { problem: oneOf(b.problem, PLOT_PROBLEMS, "problem") } : {};
  return { es, en, source: oneOf(b.source ?? "parent", SOURCES, "source"), ...problem };
}

/** The plot in the language of the app, or in the other one if that is all there is. */
export function plotIn(work: Pick<Work, "plot">, language: Language): { text: string; language: Language } | null {
  const other = language === "es" ? "en" : "es";
  const found = [language, other].find((l) => work.plot?.[l as Language]) as Language | undefined;
  return found ? { text: work.plot![found]!, language: found } : null;
}

/** Validates the language-independent fields of a work. */
export function parseWorkInput(body: unknown, base?: WorkInput): WorkInput {
  const b: Record<string, unknown> = { ...base, ...record(body) };
  const originalLanguage = b.originalLanguage ?? null;
  if (originalLanguage !== null && !isLanguage(originalLanguage)) {
    throw new ValidationError("invalid", "originalLanguage");
  }
  const ageMin = optionalAge(b.ageMin, "ageMin");
  const ageMax = optionalAge(b.ageMax, "ageMax");
  if (ageMin !== null && ageMax !== null && ageMin > ageMax) throw new ValidationError("ageOrder", "ageMin");
  return {
    author: optionalText(b.author, "author"),
    illustrator: optionalText(b.illustrator, "illustrator"),
    originalLanguage,
    ageMin,
    ageMax,
    notes: optionalText(b.notes, "notes", 2000),
    dna: b.dna === undefined || b.dna === null ? null : parseDna(b.dna),
    plot: b.plot === undefined || b.plot === null ? null : parsePlot(b.plot),
  };
}

export function parseNewWorkInput(body: unknown): NewWorkInput {
  const b = record(body);
  return { ...parseWorkInput(b), edition: parseEditionInput(b.edition) };
}

/** Case- and accent-insensitive form of a string, for search. */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** The edition to show first: owned before not owned, then the preferred language. */
export function primaryEdition(work: Work, preferred: Language = "es"): Edition {
  const rank = (e: Edition) => (e.owned ? 0 : 2) + (e.language === preferred ? 0 : 1);
  return [...work.editions].sort((a, b) => rank(a) - rank(b))[0];
}
