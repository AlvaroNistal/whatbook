/*
 * Adds books from JSON files to src/more.json, the later part of the shared catalogue:
 *   node --import tsx scripts/merge-books.mts [--check] first.json second.json …
 * With --check it only reports. What is already in more.json stays, with its id, and only gains what it was missing.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { LANGUAGES, normalizeIsbn, record, titleWords, words, type Language } from "@whatbook/shared";
import { BOOKS, moreWork, ROWS, slug, type MoreBook } from "../src/books.js";
import { starterBooks } from "../src/seed.js";
import type { NewWork } from "../src/works.js";

const FILE = new URL("../src/more.json", import.meta.url);
const PLOT_LENGTH = [60, 220];

export interface Report {
  /** Not usable, and why. */
  invalid: string[];
  /** Another entry was the same book. */
  joined: string[];
  /** Already in the app, with anything the new entry knows and ours does not. */
  known: string[];
  /** Kept, but something was removed from it. */
  cleaned: string[];
  /** Kept, for a person to look at. */
  doubts: string[];
}
type Known = { author: string | null; titles: Record<Language, string | null>; isbn: Record<Language, string | null> };

const name = (b: Pick<MoreBook, "es" | "en" | "author">) => `${[b.es, b.en].filter(Boolean).join(" / ")} (${b.author})`;
const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** The entry with every value checked by the app's own parsers. Throws if it cannot be used. */
function check(raw: unknown, notes: string[]): Omit<MoreBook, "id"> & { id?: string } {
  const r = record(raw) as Partial<Record<keyof MoreBook, any>>;
  if (!/^[0-3]{9}$/.test(r.traits)) throw new Error("traits must be nine digits from 0 to 3");
  if (!Array.isArray(r.ages) || r.ages.length !== 2 || !(r.ages[0] < r.ages[1])) throw new Error("ages must be [from, to]");
  if (!r.plot?.es || !r.plot?.en) throw new Error("the plot is missing in one language");
  const label = name(r as MoreBook);
  const each = <T,>(value: (l: Language) => T | null) => Object.fromEntries(LANGUAGES.map((l) => [l, r[l] ? value(l) : null])) as Record<Language, T | null>;
  const isbn = each((l) => {
    try {
      return normalizeIsbn(r.isbn?.[l]);
    } catch {
      notes.push(`${label}: ISBN ${r.isbn[l]} is not valid`);
      return null;
    }
  });
  const cover = each((l) => {
    const id = r.cover?.[l] ?? null;
    if (id === null || (Number.isInteger(id) && id > 0)) return id as number | null;
    notes.push(`${label}: cover ${id} is not a number`);
    return null;
  });
  const work = moreWork({ ...r, isbn, cover } as MoreBook);
  if (!work.author || !work.editions.length) throw new Error("it needs an author and a title");
  const title = (l: Language) => work.editions.find((e) => e.language === l)?.title ?? null;
  const { genre, format, topics, themes } = work.dna!;
  return {
    id: r.id, es: title("es"), en: title("en"), original: work.originalLanguage, author: work.author, illustrator: work.illustrator,
    ages: [work.ageMin!, work.ageMax!], genre, format, topics, themes, traits: r.traits, plot: { es: work.plot!.es!, en: work.plot!.en! }, isbn, cover,
  };
}

const people = (author: string | null) => words(author ?? "").split(" ").filter((w) => w.length > 2);
const sameAuthor = (a: string | null, b: string | null) => people(a).some((p) => people(b).includes(p));
const titlesOf = (t: Record<Language, string | null>, form: (s: string) => string) => LANGUAGES.flatMap((l) => (t[l] ? [form(t[l])] : []));
const share = (a: string[], b: string[]) => a.some((x) => b.includes(x));
const short = (s: string) => titleWords(s.split(/[:.(]/)[0]);

const toKnown = (w: NewWork): Known => {
  const each = (key: "title" | "isbn") => Object.fromEntries(LANGUAGES.map((l) => [l, w.editions.find((e) => e.language === l)?.[key] ?? null])) as Record<Language, string | null>;
  return { author: w.author, titles: each("title"), isbn: each("isbn") };
};
/** The books written into the app itself, which this script never changes. */
const builtIn = () => [...starterBooks(), ...BOOKS.slice(0, ROWS.length).map((b) => b.work)].map(toKnown);

/** Fills the gaps of a book with what another entry for it knows. An ISBN or cover only counts for the same title. */
function join(into: MoreBook, from: Omit<MoreBook, "id">): string[] {
  const gained: string[] = [];
  for (const l of LANGUAGES) {
    if (!into[l] && from[l]) {
      into[l] = from[l];
      gained.push(`${l} title`);
    }
    if (!into[l] || !from[l] || titleWords(into[l]) !== titleWords(from[l])) continue;
    for (const key of ["isbn", "cover"] as const) {
      if (into[key][l] || !from[key][l]) continue;
      (into[key][l] as string | number | null) = from[key][l];
      gained.push(`${l} ${key}`);
    }
  }
  for (const key of ["illustrator", "original"] as const) {
    if (into[key] || !from[key]) continue;
    (into[key] as string | null) = from[key];
    gained.push(key);
  }
  return gained;
}

export function merge(current: unknown[], inputs: { from: string; books: unknown[] }[], existing = builtIn(), takenIds = BOOKS.slice(0, ROWS.length).map((b) => b.id)) {
  const report: Report = { invalid: [], joined: [], known: [], cleaned: [], doubts: [] };
  const kept: (Omit<MoreBook, "id"> & { id?: string })[] = [];
  for (const { from, books } of [{ from: "more.json", books: current }, ...inputs]) {
    for (const [i, raw] of books.entries()) {
      let book;
      try {
        book = check(raw, report.cleaned);
      } catch (err) {
        const { es, en } = (raw ?? {}) as Partial<MoreBook>;
        report.invalid.push(`${from} #${i + 1} ${es ?? en ?? "without a title"}: ${messageOf(err)}`);
        continue;
      }
      // Only our own file decides ids.
      if (from !== "more.json") delete book.id;
      const titles = titlesOf(book, titleWords);
      const ours = existing.find((k) => sameAuthor(k.author, book.author) && share(titlesOf(k.titles, titleWords), titles));
      if (ours) {
        const news = LANGUAGES.flatMap((l) => [
          ...(book[l] && !ours.titles[l] ? [`${l} title «${book[l]}»`] : []),
          ...(book.isbn[l] && !ours.isbn[l] ? [`${l} ISBN ${book.isbn[l]}`] : []),
        ]);
        report.known.push(`${name(book)} from ${from}${news.length ? `. Ours lacks: ${news.join(", ")}` : ""}`);
        continue;
      }
      const same = kept.filter((k) => sameAuthor(k.author, book.author) && share(titlesOf(k, titleWords), titles));
      if (!same.length) {
        kept.push(book);
        continue;
      }
      // One entry with both titles can join two that seemed to be different books. One that has an id already keeps it.
      const [first, ...rest] = same;
      const gained = [book, ...rest].flatMap((b) => join(first as MoreBook, b));
      for (const r of rest) kept.splice(kept.indexOf(r), 1);
      report.joined.push(`${name(book)} from ${from}${rest.length ? `, and ${rest.map(name).join(", ")}` : ""}, into ${name(first)}${gained.length ? `. Gained: ${gained.join(", ")}` : ""}`);
    }
  }

  // The same number on two books means that at least one is wrong, and nothing here says which.
  const everyIsbn = [...existing.flatMap((k) => Object.values(k.isbn)), ...kept.flatMap((b) => Object.values(b.isbn))];
  const everyCover = kept.flatMap((b) => Object.values(b.cover));
  for (const b of kept) {
    for (const l of LANGUAGES) {
      for (const [key, all] of [["isbn", everyIsbn], ["cover", everyCover]] as const) {
        const value = b[key][l];
        if (value === null || (all as (string | number | null)[]).filter((v) => v === value).length < 2) continue;
        report.cleaned.push(`${name(b)}: ${l} ${key} ${value} is also on another edition`);
        b[key][l] = null;
      }
    }
    if (b.isbn.en?.startsWith("97884")) report.doubts.push(`${name(b)}: the English ISBN ${b.isbn.en} is from Spain`);
    for (const l of LANGUAGES) {
      if (b.plot[l].length < PLOT_LENGTH[0] || b.plot[l].length > PLOT_LENGTH[1]) report.doubts.push(`${name(b)}: the ${l} plot has ${b.plot[l].length} characters`);
    }
  }

  const added = kept.map((b): Known => ({ author: b.author, titles: b, isbn: b.isbn }));
  const all = [...existing, ...added];
  const show = (k: Known) => name({ ...k.titles, author: k.author ?? "" });
  for (const [i, b] of added.entries()) {
    const near = all.slice(0, existing.length + i).find((a) => sameAuthor(a.author, b.author) && share(titlesOf(a.titles, short), titlesOf(b.titles, short)));
    if (near) report.doubts.push(`Nearly the same title: ${show(near)} and ${show(b)}`);
  }
  // Nothing in the titles says that these are the same book, so a person has to.
  for (const author of [...new Set(added.map((b) => words(b.author!)))].sort()) {
    const theirs = all.filter((k) => words(k.author ?? "") === author);
    const only = (l: Language) => theirs.filter((k) => !k.titles[l === "es" ? "en" : "es"]).map((k) => k.titles[l]);
    if (only("es").length && only("en").length) report.doubts.push(`${theirs[0].author}, is any of these the same book? Only in Spanish: ${only("es").join(", ")}. Only in English: ${only("en").join(", ")}`);
  }

  const taken = new Set([...takenIds, ...kept.flatMap((b) => b.id ?? [])]);
  const books = kept.map((b): MoreBook => {
    if (b.id) return b as MoreBook;
    const plain = slug(moreWork(b as MoreBook));
    // Different books can share a title.
    const id = [plain, `${plain}-${words(b.author).replaceAll(" ", "-")}`].find((v) => !taken.has(v));
    if (!id) throw new Error(`No free id for ${name(b)}`);
    taken.add(id);
    return { ...b, id };
  }).sort((a, b) => (a.id < b.id ? -1 : 1));
  return { books, report };
}

const KEYS = ["id", "es", "en", "original", "author", "illustrator", "ages", "genre", "format", "topics", "themes", "traits", "plot", "isbn", "cover"] as const;
export const toFile = (books: MoreBook[]) => `[\n${books.map((b) => JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, b[k]])))).join(",\n")}\n]\n`;

function main(args: string[]) {
  const files = args.filter((a) => a !== "--check");
  if (!files.length) throw new Error("Give one or more JSON files");
  const list = (path: string | URL): unknown[] => {
    const value = JSON.parse(readFileSync(path, "utf8"));
    if (!Array.isArray(value)) throw new Error(`${path} is not a list of books`);
    return value;
  };
  const current = list(FILE);
  const inputs = files.map((from) => ({ from, books: list(from) }));
  const { books, report } = merge(current, inputs);
  const headings: Record<keyof Report, string> = {
    invalid: "Dropped, not valid", known: "Dropped, already in the app", joined: "Dropped, the same book as another entry",
    cleaned: "Kept without a value that was wrong", doubts: "Kept, please look at these",
  };
  for (const [key, heading] of Object.entries(headings) as [keyof Report, string][]) {
    if (report[key].length) console.log(`\n${heading} (${report[key].length})\n${report[key].map((l) => `  ${l}`).join("\n")}`);
  }
  const lost = current.length - current.filter((c) => books.some((b) => b.id === (c as MoreBook).id)).length;
  const count = (has: (b: MoreBook) => unknown) => books.filter(has).length;
  console.log(`\nRead ${inputs.reduce((sum, i) => sum + i.books.length, 0)}. more.json: ${current.length} before, ${books.length} now, ${lost} of the old ones lost.`);
  console.log(`With a Spanish title ${count((b) => b.es)}, English ${count((b) => b.en)}, both ${count((b) => b.es && b.en)}; with an ISBN ${count((b) => b.isbn.es || b.isbn.en)}, a cover ${count((b) => b.cover.es || b.cover.en)}.`);
  if (args.includes("--check")) return;
  // Families may already have them, and their id is how we know.
  if (lost) throw new Error("Nothing written: books already in more.json would be lost");
  writeFileSync(FILE, toFile(books));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
