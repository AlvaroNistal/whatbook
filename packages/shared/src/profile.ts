import { ageOf, birthYearFor, bestMatch, fold, LANGUAGES, primaryEdition, type Avoid, type Child, type ChildInput, type HeardLanguage, type HeardProfile, type Language, type Topic, type Work } from "./index.js";
import type { Api } from "./client.js";
import type { Messages } from "./messages.js";

export const TOPIC_HUES: Record<Topic, number> = {
  animals: 28, dinosaurs: 85, science: 175, space: 245, nature: 125, sea: 205, family: 10, school: 45,
  food: 340, bedtime: 225, monsters: 275, magic: 300, colours: 55, books: 155,
};

/** The buttons go from "2 or less" to "8 or more"; an exact age outside that can be typed or said. */
export const YOUNGEST = 2;
export const OLDEST = 8;
/** Where the buttons start when no age has been typed. */
export const FIRST_AGE = 5;

/** Favourite books come early: with those we can already recommend. */
export const STEPS = ["name", "age", "books", "listens", "reads", "interests", "styles", "more"] as const;
export type Step = (typeof STEPS)[number];
/** Without these there is nothing to recommend from. */
export const REQUIRED: readonly Step[] = ["name", "age", "listens"];

/** The id it will have in the library, so that trying again never adds it twice. */
type NewBook = HeardProfile["books"][number] & { id: string };
/** A profile being created or edited. */
export interface Draft extends Omit<ChildInput, "birthYear" | "languages" | "notes" | "avoid"> {
  avoid: Avoid[];
  birthYear: number | null;
  languages: Record<Language, HeardLanguage>;
  /** Favourites they mentioned that are not in the library yet; added when saving. */
  newBooks: NewBook[];
  notes: string;
}

export const EMPTY: Draft = {
  nickname: "", birthYear: null, languages: { es: { exposure: null, reading: null }, en: { exposure: null, reading: null } },
  interests: [], styles: [], avoid: [], favouriteWorkIds: [], favouriteAuthors: [], newBooks: [], notes: "",
};
export const toDraft = ({ id, ...child }: Child): Draft => ({ ...child, avoid: child.avoid ?? [], newBooks: [], notes: child.notes ?? "" });

/** Until they say otherwise: Spanish at home, English at a bilingual school. Shown as an assumption. */
const ASSUMED = { es: "dominant", en: "regular" } as const;
export const exposure = (d: Draft, l: Language) => d.languages[l].exposure ?? ASSUMED[l];
export const assumed = (d: Draft) => LANGUAGES.some((l) => !d.languages[l].exposure);
export const spoken = (d: Draft) => LANGUAGES.filter((l) => exposure(d, l) !== "none");
/** Moving on from the languages accepts them as they stand. */
export const acceptLanguages = (d: Draft): Draft =>
  ({ ...d, languages: { es: { ...d.languages.es, exposure: exposure(d, "es") }, en: { ...d.languages.en, exposure: exposure(d, "en") } } });

export const done: Record<Step, (d: Draft) => boolean> = {
  name: (d) => d.nickname.trim() !== "",
  age: (d) => d.birthYear !== null,
  listens: (d) => spoken(d).length > 0,
  reads: (d) => spoken(d).every((l) => d.languages[l].reading),
  interests: (d) => d.interests.length > 0,
  styles: (d) => d.styles.length > 0,
  books: (d) => d.favouriteWorkIds.length + d.newBooks.length > 0,
  more: (d) => d.avoid.length > 0 || d.favouriteAuthors.length > 0 || d.notes.trim() !== "",
};
export const missing = (d: Draft) => STEPS.filter((s) => s !== "more" && !done[s](d));
/** From the favourites on, a new profile can be left for later and go straight to the first books. */
export const enoughAt = (d: Draft, step: Step) => STEPS.indexOf(step) >= STEPS.indexOf("books") && done.books(d) && REQUIRED.every((s) => done[s](d));

const union = <T,>(a: T[], b: T[]) => [...new Set([...a, ...b])];
export const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

/** Adds what a message says to what we already know. New single answers win; lists grow. */
export function merge(d: Draft, heard: HeardProfile, works: Work[], newId: () => string): Draft {
  const editions = works.flatMap((w) => w.editions.map((e) => ({ ...e, author: w.author })));
  const favourites = new Set(d.favouriteWorkIds);
  const newBooks = [...d.newBooks];
  for (const book of heard.books) {
    // Any language will do: it is the same story.
    const match = bestMatch({ ...book, language: null }, editions);
    if (match) favourites.add(match.workId);
    else if (!newBooks.some((b) => fold(b.title) === fold(book.title))) newBooks.push({ ...book, id: newId() });
  }
  const language = (l: Language): HeardLanguage => ({
    exposure: heard.languages[l].exposure ?? d.languages[l].exposure,
    reading: heard.languages[l].reading ?? d.languages[l].reading,
  });
  return {
    nickname: heard.nickname ?? d.nickname,
    birthYear: heard.age === null ? d.birthYear : birthYearFor(heard.age),
    languages: { es: language("es"), en: language("en") },
    // The latest message wins where one says "loves" and the other "avoid".
    interests: union(d.interests, heard.interests).filter((v) => !heard.avoid.includes(v)),
    styles: union(d.styles, heard.styles),
    avoid: union(d.avoid, heard.avoid).filter((v) => v === "scary" || !heard.interests.includes(v)),
    favouriteWorkIds: [...favourites],
    favouriteAuthors: union(d.favouriteAuthors, heard.authors),
    newBooks,
    notes: heard.notes && !d.notes.includes(heard.notes) ? [d.notes, heard.notes].filter(Boolean).join("\n") : d.notes,
  };
}

/** What we know so far, in words, for each question. */
export function factsOf(d: Draft, works: Work[], t: Messages): Record<Step, string[]> {
  const age = d.birthYear === null ? null : ageOf({ birthYear: d.birthYear });
  const name = d.nickname.trim();
  const notes = d.notes.trim();
  return {
    name: name ? [name] : [],
    age: age === null ? [] : [t.build.ageRange[age] ?? t.family.age(age)],
    listens: LANGUAGES.map((l) => `${t.bookLanguage[l]}: ${t.build.exposures[exposure(d, l)].toLowerCase()}`),
    reads: spoken(d).flatMap((l) => { const v = d.languages[l].reading; return v ? [`${t.bookLanguage[l]}: ${t.family.readings[v].toLowerCase()}`] : []; }),
    interests: d.interests.map((v) => t.topics[v]),
    styles: d.styles.map((v) => t.traits[v]),
    books: [...works.filter((w) => d.favouriteWorkIds.includes(w.id)).map((w) => primaryEdition(w).title), ...d.newBooks.map((b) => b.title)],
    more: [...(d.avoid.length ? [t.build.avoiding(d.avoid.map((v) => (v === "scary" ? t.build.scary : t.topics[v]).toLowerCase()).join(", "))] : []), ...d.favouriteAuthors, ...(notes ? [notes] : [])],
  };
}

/** The books to pick favourites from. Without a search, only the likeliest: those in "first", then those for the child's age. */
export function booksToPick(d: Draft, works: Work[], query: string, first: string[]): { shown: Work[]; exact: boolean } {
  const q = fold(query.trim());
  const age = d.birthYear === null ? null : ageOf({ birthYear: d.birthYear });
  const suits = (w: Work) => age === null || ((w.ageMin ?? 0) <= age + 1 && age - 1 <= (w.ageMax ?? 99));
  const shown = q
    ? works.filter((w) => [w.author, ...w.editions.map((e) => e.title)].some((v) => v && fold(v).includes(q)))
    : [...works.filter((w) => first.includes(w.id)), ...works.filter((w) => !first.includes(w.id) && suits(w)).slice(0, 30)];
  return { shown, exact: shown.some((w) => w.editions.some((e) => fold(e.title) === q)) };
}
/** A favourite that is not in the library, by its title. */
export const withNewBook = (d: Draft, title: string, newId: () => string): Pick<Draft, "newBooks"> =>
  ({ newBooks: d.newBooks.some((b) => fold(b.title) === fold(title.trim())) ? d.newBooks : [...d.newBooks, { id: newId(), title: title.trim(), author: null, language: null }] });

/** Adds the new favourites to the library, one by one, and gives the profile ready to save. */
export async function finish(d: Draft, api: Pick<Api, "createWork">, onAdded: (work: Work, change: Partial<Draft>) => void): Promise<ChildInput> {
  let favouriteWorkIds = d.favouriteWorkIds;
  for (const [i, book] of d.newBooks.entries()) {
    const work = await api.createWork({
      id: book.id, author: book.author, illustrator: null, originalLanguage: null, ageMin: null, ageMax: null, notes: null, dna: null, plot: null,
      edition: { title: book.title, language: book.language ?? "es", publisher: null, translator: null, isbn: null, coverUrl: null, owned: false },
    });
    favouriteWorkIds = [...favouriteWorkIds, work.id];
    // If a later step fails, trying again must not add this book twice.
    onAdded(work, { favouriteWorkIds, newBooks: d.newBooks.slice(i + 1) });
  }
  const language = (l: Language) => {
    const heard = exposure(d, l);
    return { exposure: heard, reading: heard === "none" ? "notYet" as const : d.languages[l].reading ?? "notYet" };
  };
  return {
    nickname: d.nickname.trim(), birthYear: d.birthYear!, languages: { es: language("es"), en: language("en") },
    interests: d.interests, styles: d.styles, avoid: d.avoid, favouriteWorkIds, favouriteAuthors: d.favouriteAuthors, notes: d.notes.trim() || null,
  };
}

