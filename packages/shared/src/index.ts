export type Language = "en" | "es";

export interface Book {
  id: string;
  title: string;
  author: string | null;
  language: Language;
  ageMin: number | null;
  ageMax: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type BookInput = Pick<Book, "title" | "author" | "language" | "ageMin" | "ageMax" | "notes">;

export class ValidationError extends Error {}

const MAX_TEXT = 500;

function optionalText(value: unknown, field: string, max = MAX_TEXT): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new ValidationError(`${field} must be text`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new ValidationError(`${field} must be at most ${max} characters`);
  return trimmed === "" ? null : trimmed;
}

function optionalAge(value: unknown, field: string): number | null {
  if (value === undefined || value === null || value === "") return null;
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 18) {
    throw new ValidationError(`${field} must be a whole number from 0 to 18`);
  }
  return n;
}

/** Validates a full or partial book payload. Partial payloads are merged over `base`. */
export function parseBookInput(body: unknown, base?: Partial<BookInput>): BookInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ValidationError("Body must be a JSON object");
  }
  const b = body as Record<string, unknown>;
  const merged: Record<string, unknown> = { ...(base ?? {}), ...b };

  const title = optionalText(merged.title, "title", 200);
  if (!title) throw new ValidationError("title is required");

  const language = merged.language;
  if (language !== "en" && language !== "es") throw new ValidationError('language must be "en" or "es"');

  const ageMin = optionalAge(merged.ageMin, "ageMin");
  const ageMax = optionalAge(merged.ageMax, "ageMax");
  if (ageMin !== null && ageMax !== null && ageMin > ageMax) {
    throw new ValidationError("ageMin cannot be greater than ageMax");
  }

  return {
    title,
    author: optionalText(merged.author, "author", 200),
    language,
    ageMin,
    ageMax,
    notes: optionalText(merged.notes, "notes", 2000),
  };
}
