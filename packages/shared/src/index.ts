/** Spanish comes first everywhere: it is the default and the first option. */
export const LANGUAGES = ["es", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

/** A physical or published form of a work: one language, one publisher, one ISBN. */
export interface Edition {
  id: string;
  workId: string;
  title: string;
  language: Language;
  publisher: string | null;
  translator: string | null;
  isbn: string | null;
  /** Whether the family has this edition on its shelves. */
  owned: boolean;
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
  editions: Edition[];
}

export type EditionInput = Omit<Edition, "id" | "workId">;
export type WorkInput = Omit<Work, "id" | "editions">;
export type NewWorkInput = WorkInput & { edition: EditionInput };

export type ErrorCode = "required" | "invalid" | "tooLong" | "age" | "ageOrder" | "isbn" | "notFound" | "lastEdition";

/** Carries a code and field so each client can show the message in its own language. */
export class ValidationError extends Error {
  constructor(
    public code: ErrorCode,
    public field?: string,
  ) {
    super(field ? `${code}: ${field}` : code);
  }
}

const isLanguage = (v: unknown): v is Language => LANGUAGES.includes(v as Language);

function record(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new ValidationError("invalid", "body");
  return body as Record<string, unknown>;
}

function optionalText(value: unknown, field: string, max = 200): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new ValidationError("invalid", field);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new ValidationError("tooLong", field);
  return trimmed === "" ? null : trimmed;
}

function optionalAge(value: unknown, field: string): number | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 18) {
    throw new ValidationError("age", field);
  }
  return value;
}

/** Accepts ISBN-10 or ISBN-13 with hyphens or spaces and checks the check digit. */
export function normalizeIsbn(value: unknown): string | null {
  const text = optionalText(value, "isbn", 20);
  if (!text) return null;
  const s = text.replace(/[\s-]/g, "").toUpperCase();
  const digit = (c: string) => (c === "X" ? 10 : Number(c));
  const valid13 = /^\d{13}$/.test(s) && [...s].reduce((sum, c, i) => sum + digit(c) * (i % 2 ? 3 : 1), 0) % 10 === 0;
  const valid10 = /^\d{9}[\dX]$/.test(s) && [...s].reduce((sum, c, i) => sum + digit(c) * (10 - i), 0) % 11 === 0;
  if (!valid13 && !valid10) throw new ValidationError("isbn", "isbn");
  return s;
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
    owned: (b.owned as boolean | undefined) ?? true,
  };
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
