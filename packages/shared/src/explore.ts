import { ageOf, yearNow, type Avoid, type Child } from "./child.js";
import { THEMES, TOPICS, TRAITS, type BookDna, type Theme, type Topic, type Trait } from "./dna.js";
import { LANGUAGES, type Edition, type Language, type Work } from "./index.js";
import { common, type Feedback } from "./recommend.js";

/** What can be said about the kind of book. Rhymes are a trait, and nearly every book is for reading aloud. */
export const KINDS = ["story", "nonfiction", "concept", "interactive", "earlyReader"] as const;
export type Kind = (typeof KINDS)[number];
/** Every word a book can be described with. No word is in two of the lists. */
export const WORDS = [...TOPICS, ...THEMES, ...TRAITS, ...KINDS] as const;
export type Word = Topic | Theme | Trait | Kind;

/** The book someone has in mind. Plain data, whether it comes from taps or, one day, from a sentence. */
export interface Choices {
  yes: Word[];
  no: Word[];
  /** Books it should resemble, by id. */
  like: string[];
  /** Books it should have nothing to do with. */
  unlike: string[];
  /** It must suit all of them. Null for the ages of whoever it is for; empty for any age. */
  ages: number[] | null;
  /** Null for any language they know. */
  language: Language | null;
}
export const ANYTHING: Choices = { yes: [], no: [], like: [], unlike: [], ages: null, language: null };
export interface Wish { word: Word; wanted: boolean }

/** A few good ways to begin. */
export const STARTERS: Wish[] = [
  { word: "humour", wanted: true }, { word: "adventure", wanted: true }, { word: "rhyme", wanted: true },
  { word: "animals", wanted: true }, { word: "magic", wanted: true }, { word: "bedtime", wanted: true },
  { word: "emotions", wanted: true }, { word: "intensity", wanted: false }, { word: "textDensity", wanted: false },
];

const isKind = (word: Word): word is Kind => (KINDS as readonly string[]).includes(word);
const isTrait = (word: Word): word is Trait => (TRAITS as readonly string[]).includes(word);
/** A book has only one of these. */
const GENRE_WORDS: readonly Word[] = ["story", "nonfiction", "concept"];

/** Wants a word, does not want it, or forgets it (null). */
export function setWord(choices: Choices, word: Word, wanted: boolean | null): Choices {
  const rest = (list: Word[]) => list.filter((w) => w !== word);
  const yes = rest(choices.yes).filter((w) => !(wanted && GENRE_WORDS.includes(word) && GENRE_WORDS.includes(w)));
  const no = rest(choices.no);
  return { ...choices, yes: wanted === true ? [...yes, word] : yes, no: wanted === false ? [...no, word] : no };
}
export function setBook(choices: Choices, id: string, alike: boolean | null): Choices {
  const [like, unlike] = [choices.like, choices.unlike].map((list) => list.filter((x) => x !== id));
  return { ...choices, like: alike === true ? [...like, id] : like, unlike: alike === false ? [...unlike, id] : unlike };
}

/** As a web address, in few letters. What is not said is left out. */
export function toQuery(choices: Choices): Record<string, string> {
  const query: Record<string, string> = {};
  const lists = { si: choices.yes, no: choices.no, como: choices.like, distinto: choices.unlike };
  for (const [key, list] of Object.entries(lists)) if (list.length) query[key] = list.join(",");
  if (choices.ages) query.edad = choices.ages.join(",") || "todas";
  if (choices.language) query.idioma = choices.language;
  return query;
}
/** Anything unknown is dropped: addresses get cut short, and books get deleted. */
export function fromQuery(get: (key: string) => string | null, works: Work[]): Choices {
  const list = (key: string) => [...new Set((get(key) ?? "").split(",").filter(Boolean))];
  const known = (key: string) => list(key).filter((w): w is Word => (WORDS as readonly string[]).includes(w));
  const books = (key: string) => list(key).filter((id) => works.some((w) => w.id === id && w.dna));
  const [yes, like] = [known("si"), books("como")];
  const ages = list("edad").map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 18);
  return {
    yes, like,
    no: known("no").filter((w) => !yes.includes(w)),
    unlike: books("distinto").filter((id) => !like.includes(id)),
    ages: get("edad") === "todas" ? [] : ages.length ? ages : null,
    language: LANGUAGES.find((l) => l === get("idioma")) ?? null,
  };
}

/** One thing that was asked for. The same words serve for what a book has and for what it does not. */
export type Point =
  | { kind: "word"; word: Word; wanted: boolean }
  | { kind: "age" }
  | { kind: "language" }
  | { kind: "book"; workId: string; alike: boolean; topics: Topic[]; themes: Theme[]; traits: Trait[] };

export interface Found {
  work: Work;
  /** The one to show: in the language asked for, or in the one they know best. */
  edition: Edition;
  hits: Point[];
  misses: Point[];
}
export interface Explored {
  /** Everything that was asked for. */
  exact: Found[];
  /** Only when those are few: the closest to it. */
  near: Found[];
  /** What is left out although it has everything: books they turned down, and what they avoid with a child. */
  discarded: number;
  avoided: Avoid[];
}

/** Below this many, the closest ones are offered too. */
const FEW = 8;
const NEAR = 12;
/** What two books must share to be alike: a couple of ideas, not only that both are funny. All of it, when a book has less to share. */
const ALIKE = 4;

/** Whether a book is what the word says. Traits count from "quite a bit", as in the rest of the app. */
export function has(dna: BookDna, word: Word): boolean {
  if (isTrait(word)) return dna.traits[word] >= 2;
  if (word === "story") return dna.genre === "story" || dna.genre === "rhymingStory";
  if (isKind(word)) return dna.genre === word || dna.format === word;
  return (dna.topics as Word[]).includes(word) || (dna.themes as Word[]).includes(word);
}
/** From 0 to 1: a book about animals and nothing else is more about animals. */
function strength(dna: BookDna, word: Word): number {
  if (isTrait(word)) return dna.traits[word] / 3;
  const list: Word[] = (dna.topics as Word[]).includes(word) ? dna.topics : dna.themes;
  return isKind(word) ? 1 : 1 / Math.max(1, list.length);
}
/** From 0 to 1, how close two books are in tone, length and difficulty. */
const tone = (a: BookDna, b: BookDna) => 1 - TRAITS.reduce((sum, v) => sum + Math.abs(a.traits[v] - b.traits[v]), 0) / (3 * TRAITS.length);

/** Everything they have in that language or, if they said none, in one they all know. Their main one first. */
function editionFor(work: Work, language: Language | null, readers: Child[]): { edition: Edition; right: boolean } {
  const strange = (e: Edition) => readers.filter((c) => c.languages[e.language].exposure !== "dominant").length;
  const right = (e: Edition) => (language ? e.language === language : readers.every((c) => c.languages[e.language].exposure !== "none"));
  const rank = (e: Edition) => (right(e) ? 0 : 100) + strange(e) * 2 + (e.owned ? 0 : 1);
  const edition = [...work.editions].sort((a, b) => rank(a) - rank(b))[0];
  return { edition, right: right(edition) };
}

/**
 * The books that are as described, best first, and the closest ones when those are few.
 * What they do not want never appears among the closest, unless there is nothing else.
 */
export function explore(works: Work[], choices: Choices, readers: Child[], feedback: Feedback[], year = yearNow()): Explored {
  const ages = choices.ages ?? readers.map((c) => ageOf(c, year));
  const byId = new Map(works.map((w) => [w.id, w]));
  const chosen = [...choices.like.map((id) => ({ id, alike: true })), ...choices.unlike.map((id) => ({ id, alike: false }))]
    .flatMap(({ id, alike }) => (byId.get(id)?.dna ? [{ book: byId.get(id)!, alike }] : []));
  /** Asking for something by name counts for more than what the profile says. */
  const avoid = [...new Set(readers.flatMap((c) => c.avoid ?? []))].filter((v) => !choices.yes.includes(v === "scary" ? "intensity" : v));
  const ids = new Set(readers.map((c) => c.id));
  const discarded = new Set<string>();
  const read = new Map<string, number>();
  for (const f of feedback) {
    if (!ids.has(f.childId)) continue;
    if (f.dismissed || f.rating === "notForUs") discarded.add(f.workId);
    if (f.rating) read.set(f.workId, (read.get(f.workId) ?? 0) + 1);
  }

  type Scored = Found & { score: number; far: number; unwanted: boolean; known: boolean };
  const scored: Scored[] = [];
  let discardedHere = 0;
  const avoided = new Set<Avoid>();
  for (const work of works) {
    const { dna } = work;
    if (!dna || !work.editions.length || chosen.some((c) => c.book.id === work.id)) continue;
    const hits: Point[] = [];
    const misses: Point[] = [];
    let score = 0;
    let far = 0;
    let unwanted = false;
    const check = (point: Point, met: boolean, weight: number) => {
      (met ? hits : misses).push(point);
      if (!met) far += weight;
    };

    for (const word of choices.yes) {
      const met = has(dna, word);
      check({ kind: "word", word, wanted: true }, met, 2);
      if (met) score += 2 * strength(dna, word);
    }
    for (const word of choices.no) {
      const met = !has(dna, word);
      check({ kind: "word", word, wanted: false }, met, 3);
      if (!met) unwanted = true;
      // Free of it is better than a little of it.
      else if (isTrait(word)) score -= dna.traits[word];
    }
    for (const { book, alike } of chosen) {
      const { overlap, ...shared } = common(work.dna!, book.dna!);
      const subjects = shared.topics.length + shared.themes.length;
      const sameAuthor = work.author !== null && work.author === book.author;
      const point: Point = { kind: "book", workId: book.id, alike, ...shared };
      if (alike) {
        // A book with much to it needs more in common, or half the shelf would be like it.
        const all = common(book.dna!, book.dna!).overlap;
        check(point, subjects > 0 && overlap >= Math.min(all, Math.max(ALIKE, Math.ceil(all / 2))), subjects ? 2 : 3);
        score += overlap + 2 * tone(dna, book.dna!) + (sameAuthor ? 0.5 : 0);
      } else {
        const met = !subjects && !sameAuthor;
        check(point, met, 3);
        if (!met) unwanted = true;
        score -= overlap + 2 * tone(dna, book.dna!);
      }
    }
    if (ages.length && (work.ageMin !== null || work.ageMax !== null)) {
      const outside = Math.max(...ages.map((a) => Math.max((work.ageMin ?? 0) - a, a - (work.ageMax ?? 99), 0)));
      check({ kind: "age" }, outside === 0, Math.min(outside, 4));
      // At 7, a book for 5 to 9 comes before one for 3 to 7.
      if (work.ageMin !== null && work.ageMax !== null) score -= Math.max(...ages.map((a) => Math.abs(a - (work.ageMin! + work.ageMax!) / 2))) / 4;
    }
    const { edition, right } = editionFor(work, choices.language, readers);
    // Between two that are as good, the one in the language they live in.
    if (!choices.language && readers.some((c) => c.languages[edition.language].exposure !== "dominant")) score -= 0.75;
    if (choices.language || !right) check({ kind: "language" }, right, 3);

    const reasons = avoid.filter((v) => has(dna, v === "scary" ? "intensity" : v));
    if (discarded.has(work.id) || reasons.length) {
      if (misses.length) continue;
      if (discarded.has(work.id)) discardedHere++;
      else reasons.forEach((v) => avoided.add(v));
      continue;
    }
    const known = work.editions.some((e) => e.owned) || (readers.length > 0 && read.get(work.id) === readers.length);
    scored.push({ work, edition, hits, misses, score, far, unwanted, known });
  }

  // One author's fifth-best book says less than someone else's first.
  const byAuthor = new Map<string, number>();
  scored.sort((a, b) => b.score - a.score || a.work.id.localeCompare(b.work.id));
  for (const s of scored) {
    const author = s.work.author ?? s.work.id;
    const before = byAuthor.get(author) ?? 0;
    byAuthor.set(author, before + 1);
    s.score -= before * 0.4;
  }
  // Books that would be new to them come before those they already have or have read.
  scored.sort((a, b) => a.far - b.far || Number(a.known) - Number(b.known) || b.score - a.score || a.work.id.localeCompare(b.work.id));

  const found = ({ work, edition, hits, misses }: Scored): Found => ({ work, edition, hits, misses });
  const exact = scored.filter((s) => !s.misses.length);
  const rest = scored.filter((s) => s.misses.length);
  const clean = rest.filter((s) => !s.unwanted);
  const near = exact.length >= FEW ? [] : clean.length ? clean : exact.length ? [] : rest;
  return { exact: exact.map(found), near: near.slice(0, NEAR).map(found), discarded: discardedHere, avoided: [...avoided] };
}

/** Words that would shorten a long list without emptying it: the usual ones first, then those that leave about a third. */
export function nextWords({ exact }: Pick<Explored, "exact">, { yes, no }: Choices, most = 8): Wish[] {
  if (exact.length <= NEAR) return [];
  const counted = WORDS.filter((w) => !yes.includes(w) && !no.includes(w)).map((word) => ({ word, n: exact.filter((f) => has(f.work.dna!, word)).length }));
  const useful = ({ word, wanted }: Wish) => {
    const n = counted.find((c) => c.word === word)?.n;
    return n !== undefined && n > 0 && n < exact.length;
  };
  const away = (n: number) => Math.abs(n / exact.length - 1 / 3);
  const usual = STARTERS.filter(useful);
  const others = counted.filter((c) => useful({ word: c.word, wanted: true }) && !usual.some((u) => u.word === c.word)).sort((a, b) => away(a.n) - away(b.n));
  return [...usual, ...others.map(({ word }) => ({ word, wanted: true }))].slice(0, most);
}

/** Books they are likely to think of, to compare with: favourites, liked, at home and, if there is nothing else, some for that age. */
export function familiarBooks(works: Work[], readers: Child[], feedback: Feedback[], most = 6): Work[] {
  const liked = new Set(readers.flatMap((c) => [...c.favouriteWorkIds, ...feedback.filter((f) => f.childId === c.id && (f.rating === "loved" || f.rating === "liked")).map((f) => f.workId)]));
  const known = [...works.filter((w) => liked.has(w.id)), ...works.filter((w) => w.editions.some((e) => e.owned))].filter((w) => w.dna);
  return [...new Set([...known, ...explore(works, ANYTHING, readers, feedback).exact.map((f) => f.work)])].slice(0, most);
}
