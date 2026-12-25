import { listOf, oneOf, textList, TOPICS, type BookDna, type Theme, type Topic, type Trait } from "./dna.js";
import { optionalText, record, ValidationError } from "./validate.js";

/** How much a child hears and uses a language. Separate from being able to read it. */
export const EXPOSURES = ["dominant", "regular", "occasional", "none"] as const;
/** What the child can read alone. Not inferred from age. */
export const READING_LEVELS = ["notYet", "starting", "confident"] as const;
/** Story traits a parent can say their child enjoys. */
export const STYLES = ["humour", "adventure", "rhyme", "repetition", "visual"] as const satisfies readonly Trait[];

/** What a parent would rather not see recommended: a topic, or anything scary, sad or tense. */
export const AVOIDS = ["scary", ...TOPICS] as const;
export type Avoid = (typeof AVOIDS)[number];

const round = (n: number) => Math.round(n * 100) / 100;
/** The date as a year with decimals: 1 July 2026 is about 2026.5. */
export const yearNow = (now = new Date()) =>
  round(now.getFullYear() + (now.getTime() - new Date(now.getFullYear(), 0, 1).getTime()) / (366 * 86_400_000));
/** We only ask for the age, so assume the middle of that year: children do not all turn a year older on 1 January. */
export const birthYearFor = (age: number, now = yearNow()) => round(now - age - 0.5);
export const ageOf = (child: { birthYear: number }, now = yearNow()) => Math.max(0, Math.floor(round(now - child.birthYear)));

export interface LanguageProfile {
  exposure: (typeof EXPOSURES)[number];
  reading: (typeof READING_LEVELS)[number];
}

export interface Child {
  id: string;
  /** A nickname is enough; we do not ask for surnames or full birth dates. */
  nickname: string;
  /** Approximate, with decimals. */
  birthYear: number;
  languages: { es: LanguageProfile; en: LanguageProfile };
  interests: Topic[];
  styles: (typeof STYLES)[number][];
  /** Missing in profiles saved before this existed. */
  avoid?: Avoid[];
  favouriteWorkIds: string[];
  favouriteAuthors: string[];
  notes: string | null;
}

export type ChildInput = Omit<Child, "id">;

export interface HeardLanguage {
  exposure: LanguageProfile["exposure"] | null;
  reading: LanguageProfile["reading"] | null;
}
/** What we understood from a parent's message. Null or empty means they did not say. */
export interface HeardProfile {
  /** Their words, so that they can check them. */
  text: string;
  nickname: string | null;
  age: number | null;
  languages: { es: HeardLanguage; en: HeardLanguage };
  interests: Topic[];
  styles: Child["styles"];
  avoid: Avoid[];
  books: { title: string; author: string | null; language: "es" | "en" | null }[];
  authors: string[];
  notes: string | null;
}

export function parseChildInput(body: unknown, base?: ChildInput, now = new Date()): ChildInput {
  const b: Record<string, unknown> = { ...base, ...record(body) };
  const nickname = optionalText(b.nickname, "nickname", 40);
  if (!nickname) throw new ValidationError("required", "nickname");
  const year = yearNow(now);
  if (typeof b.birthYear !== "number" || !(b.birthYear >= Math.floor(year) - 19 && b.birthYear <= year)) {
    throw new ValidationError("invalid", "birthYear");
  }
  const languages = record(b.languages);
  const language = (value: unknown, field: string): LanguageProfile => {
    const l = record(value);
    return { exposure: oneOf(l.exposure, EXPOSURES, field), reading: oneOf(l.reading, READING_LEVELS, field) };
  };
  return {
    nickname,
    birthYear: b.birthYear,
    languages: { es: language(languages.es, "es"), en: language(languages.en, "en") },
    interests: listOf(b.interests, TOPICS, "interests"),
    styles: listOf(b.styles, STYLES, "styles"),
    avoid: listOf(b.avoid, AVOIDS, "avoid"),
    favouriteWorkIds: textList(b.favouriteWorkIds, "favouriteWorkIds"),
    favouriteAuthors: textList(b.favouriteAuthors, "favouriteAuthors"),
    notes: optionalText(b.notes, "notes", 2000),
  };
}

export interface FavouriteSummary {
  books: number;
  topics: Topic[];
  themes: Theme[];
  traits: Trait[];
}

/**
 * What a child's marked favourites have in common. Only explicit favourites count:
 * owning a book says nothing about liking it. With fewer than two books there is no pattern.
 */
export function summarizeFavourites(dnas: (BookDna | null)[]): FavouriteSummary {
  const known = dnas.filter((d): d is BookDna => d !== null);
  const summary: FavouriteSummary = { books: known.length, topics: [], themes: [], traits: [] };
  if (known.length < 2) return summary;
  const repeated = <T,>(values: T[]) => {
    const counts = new Map<T, number>();
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
    return [...counts].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([v]) => v);
  };
  summary.topics = repeated(known.flatMap((d) => d.topics)).slice(0, 4);
  summary.themes = repeated(known.flatMap((d) => d.themes)).slice(0, 4);
  summary.traits = STYLES.filter((t) => known.reduce((sum, d) => sum + d.traits[t], 0) / known.length >= 2);
  return summary;
}
