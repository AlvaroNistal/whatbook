import { primaryEdition, type Edition, type Work } from "./index.js";

/*
 * A family's library is the books every family can see, which change rarely and are fetched once, plus what is the
 * family's own, which is fetched each time. The server and the apps put them together with the same rules.
 */

/** A book every family can see, as it is sent: everything but the ids, which differ for each family. */
export interface SharedBook {
  id: string;
  /** What it is listed under. */
  title: string;
  work: Omit<Work, "id" | "editions">;
  /** In the order they are listed; "n" names the edition within the book. */
  editions: (Omit<Edition, "id" | "workId"> & { n: number })[];
}
/** All of them, in the order they are listed. */
export interface SharedList { version: string; books: SharedBook[] }
/** What is one family's own. */
export interface Library {
  /** Of the shared list it goes with. Empty where nothing is shared. */
  version: string;
  /** Added to a shared book's id to make this family's id for it. */
  suffix: string;
  /** The books with rows of their own. */
  own: Work[];
  /** Shared books not to show: the family has them among its own, or removed them. */
  gone: string[];
}

export function sharedAs({ id, work, editions }: SharedBook, suffix: string): Work {
  const mine = id + suffix;
  return { id: mine, ...work, editions: editions.map(({ n, ...e }) => ({ id: `${mine}-${n}`, workId: mine, ...e })) };
}

/** Everything the family sees, by title. */
export function mergeLibrary(own: Work[], shared: Iterable<SharedBook>, gone: Iterable<string>, suffix: string): Work[] {
  const { compare } = new Intl.Collator("es");
  const titled = own.map((work) => ({ work, title: primaryEdition(work).title })).sort((a, b) => compare(a.title, b.title));
  const hidden = new Set(gone);
  // The shared ones are already in order, so the two only need putting together.
  const all: Work[] = [];
  let next = 0;
  for (const book of shared) {
    if (hidden.has(book.id)) continue;
    while (next < titled.length && compare(titled[next].title, book.title) <= 0) all.push(titled[next++].work);
    all.push(sharedAs(book, suffix));
  }
  while (next < titled.length) all.push(titled[next++].work);
  return all;
}
