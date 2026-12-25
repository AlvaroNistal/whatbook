import { optionalText, record, ValidationError } from "./validate.js";

/** Controlled vocabularies, so books and children can be compared. Clients translate the keys. */
export const TOPICS = [
  "animals", "dinosaurs", "science", "space", "nature", "sea", "family", "school",
  "food", "bedtime", "monsters", "magic", "colours", "books",
] as const;
export const THEMES = [
  "friendship", "courage", "emotions", "love", "imagination", "identity",
  "perseverance", "curiosity", "growingUp", "kindness", "cleverness",
] as const;
/** Each trait is rated 0 (none) to 3 (a lot). */
export const TRAITS = [
  "humour", "adventure", "rhyme", "repetition", "vocabulary",
  "textDensity", "complexity", "visual", "intensity",
] as const;
export const GENRES = ["story", "rhymingStory", "nonfiction", "concept"] as const;
export const FORMATS = ["readAloud", "interactive", "earlyReader"] as const;

export type Topic = (typeof TOPICS)[number];
export type Theme = (typeof THEMES)[number];
export type Trait = (typeof TRAITS)[number];

/** Who wrote it: us, the language model or the family. */
export const SOURCES = ["estimate", "ai", "parent"] as const;

export interface BookDna {
  genre: (typeof GENRES)[number];
  format: (typeof FORMATS)[number];
  topics: Topic[];
  themes: Theme[];
  traits: Record<Trait, number>;
  /** "estimate" is our editorial guess, "ai" a language model's; "parent" means someone in the family edited it. */
  source: (typeof SOURCES)[number];
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (!allowed.includes(value as T)) throw new ValidationError("invalid", field);
  return value as T;
}

export function listOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new ValidationError("invalid", field);
  return [...new Set(value.map((v) => oneOf(v, allowed, field)))];
}

export function textList(value: unknown, field: string, most = 200): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > most) throw new ValidationError("invalid", field);
  return [...new Set(value.map((v) => optionalText(v, field)).filter((v): v is string => v !== null))];
}

export function parseDna(body: unknown): BookDna {
  const b = record(body);
  const traits = record(b.traits ?? {});
  return {
    genre: oneOf(b.genre, GENRES, "genre"),
    format: oneOf(b.format, FORMATS, "format"),
    topics: listOf(b.topics, TOPICS, "topics"),
    themes: listOf(b.themes, THEMES, "themes"),
    traits: Object.fromEntries(
      TRAITS.map((t) => {
        const v = traits[t] ?? 0;
        if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 3) throw new ValidationError("invalid", t);
        return [t, v];
      }),
    ) as Record<Trait, number>,
    source: oneOf(b.source ?? "parent", SOURCES, "source"),
  };
}
