export type ErrorCode = "required" | "invalid" | "tooLong" | "age" | "ageOrder" | "isbn" | "notFound" | "lastEdition" | "lookup" | "aiOff" | "aiLimit" | "aiUnknown" | "photo" | "audio" | "noSpeech" | "login" | "link" | "consent" | "admin" | "setup";

/** Carries a code and field so each client can show the message in its own language. */
export class ValidationError extends Error {
  constructor(
    public code: ErrorCode,
    public field?: string,
  ) {
    super(field ? `${code}: ${field}` : code);
  }
}

export function record(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new ValidationError("invalid", "body");
  return body as Record<string, unknown>;
}

export function optionalText(value: unknown, field: string, max = 200): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new ValidationError("invalid", field);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new ValidationError("tooLong", field);
  return trimmed === "" ? null : trimmed;
}

export function optionalAge(value: unknown, field: string): number | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 18) {
    throw new ValidationError("age", field);
  }
  return value;
}

