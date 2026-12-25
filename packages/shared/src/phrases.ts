import { words, type Edition, type Language, type Work } from "./index.js";
import { TRAITS, type BookDna, type Trait } from "./dna.js";
import type { Messages } from "./messages.js";
import type { Caution, Reason } from "./recommend.js";

/** "a, b y c". Phones' JavaScript lacks the standard way to do this. */
export function joinList(items: string[], locale: Language): string {
  if (typeof Intl.ListFormat === "function") return new Intl.ListFormat(locale).format(items);
  if (items.length < 2) return items.join("");
  const last = items[items.length - 1];
  const start = items.slice(0, -1).join(", ");
  if (locale === "en") return `${start}${items.length > 2 ? "," : ""} and ${last}`;
  return `${start} ${/^h?i(?!e)/i.test(last) ? "e" : "y"} ${last}`;
}

/** The three things most worth knowing: what stands out, and always whether it stirs strong feelings. */
export function highlights({ traits }: Pick<BookDna, "traits">): Trait[] {
  const standOut = TRAITS.filter((v) => traits[v] >= 2).sort((a, b) => traits[b] - traits[a]);
  const first = standOut.slice(0, 3);
  return standOut.includes("intensity") && !first.includes("intensity") ? [...first.slice(0, 2), "intensity"] : first;
}

/** What a book is about, in one sentence. */
export function dnaSentence(dna: BookDna, t: Messages, locale: Language): string {
  const about = [...dna.topics.slice(0, 1).map((v) => t.about[v]), ...dna.themes.map((v) => t.about[v]), ...dna.topics.slice(1).map((v) => t.about[v])].slice(0, 2);
  return t.dnaSentence(t.genreNouns[dna.genre], joinList(about, locale));
}

/** The headline version of a reason: two traits at most. */
export function shortReason(reason: Reason, t: Messages, locale: Language, titleOf: (workId: string) => string): string {
  const two = (items: string[]) => joinList(items.slice(0, 2).map((i) => i.toLocaleLowerCase(locale)), locale);
  switch (reason.kind) {
    case "interest": return t.shortReasons.interest(two(reason.topics.map((v) => t.topics[v])));
    case "style": return t.shortReasons.style(two(reason.traits.map((v) => t.traits[v])));
    case "author": return t.shortReasons.author(reason.author);
    case "easyStart": return t.shortReasons.easyStart(t.bookLanguage[reason.language]);
    case "known": return t.shortReasons.known;
    case "age": return t.shortReasons.age;
    case "fresh": return t.shortReasons.fresh(two(reason.topics.map((v) => t.topics[v])));
    case "wanted": return t.shortReasons.wanted(titleOf(reason.workId));
    case "like":
      return t.shortReasons.like(titleOf(reason.workId), two([
        ...reason.themes.map((v) => t.themes[v]),
        ...reason.topics.map((v) => t.topics[v]),
        ...reason.traits.map((v) => t.traits[v]),
      ]));
  }
}

export function cautionText(caution: Caution, t: Messages, nameOf: (childId: string) => string): string {
  const c = t.suggestion.cautions;
  switch (caution.kind) {
    case "intense": return c.intense;
    case "longText": return c.longText;
    case "complex": return c.complex;
    case "tooYoung": return c.tooYoung(nameOf(caution.childId), caution.from);
    case "tooOld": return c.tooOld(nameOf(caution.childId), caution.to);
    case "hardWords": return c.hardWords(nameOf(caution.childId), t.bookLanguage[caution.language]);
  }
}

/** The whole reason, naming the child. */
export function fullReason(reason: Reason, name: string, t: Messages, locale: Language, titleOf: (workId: string) => string): string {
  const list = (items: string[]) => joinList(items.map((i) => i.toLocaleLowerCase(locale)), locale);
  switch (reason.kind) {
    case "interest": return t.reasons.interest(name, list(reason.topics.map((v) => t.topics[v])));
    case "style": return t.reasons.style(name, list(reason.traits.map((v) => t.traits[v])));
    case "author": return t.reasons.author(name, reason.author);
    case "easyStart": return t.reasons.easyStart(t.bookLanguage[reason.language]);
    case "known": return t.reasons.known(name);
    case "age": return t.reasons.age(name);
    case "fresh": return t.reasons.fresh(list(reason.topics.map((v) => t.topics[v])));
    case "like":
    case "wanted":
      return t.reasons[reason.kind](titleOf(reason.workId), list([
        ...reason.topics.map((v) => t.topics[v]),
        ...reason.themes.map((v) => t.themes[v]),
        ...reason.traits.map((v) => t.traits[v]),
      ]));
  }
}

const CATALOGUE = "https://www.juntadeandalucia.es/cultura/absys/abnopac/abnetcl.cgi";

/** What of a book's description was made with AI, if anything. */
export function aiNote({ plot, dna }: Work, t: Messages): string | null {
  if (plot?.source === "ai") return dna?.source === "ai" ? t.plot.allAi : t.plot.ai;
  return dna?.source === "ai" ? t.dna.ai : null;
}

/** Someone reading it aloud, to judge it by eye and ear. A search and not a video: we have not seen any of them. */
export function readAloudUrl(work: Work, edition: Edition): string {
  const query = [edition.title, work.author, edition.language === "es" ? "cuento leído" : "read aloud"].filter(Boolean).join(" ");
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

/**
 * The affiliate tracking ids from afiliados.amazon.es, like "something-21". They are public: every link carries one.
 * While one is empty, nothing about Amazon is shown there. Amazon approves phone apps separately,
 * so that one stays empty until it has approved ours.
 */
export const AMAZON_TAG: string = "whatbook06-21";
export const AMAZON_APP_TAG: string = "";

/** A search and not a product page: Amazon may not stock the edition our ISBN is of. Null without a tag. */
export function amazonUrl(work: Pick<Work, "author">, edition: Pick<Edition, "title">, tag: string): string | null {
  if (!tag) return null;
  const query = [edition.title, work.author].filter(Boolean).join(" ");
  return `https://www.amazon.es/s?k=${encodeURIComponent(query)}&i=stripbooks&tag=${encodeURIComponent(tag)}`;
}

/** A search in the public libraries of Andalusia, which needs no login. */
export function publicLibraryUrl(work: Work, edition: Edition): string {
  const surname = words(work.author ?? "").split(" ").at(-1);
  // Every word has to match, so a few are enough for a long title.
  const query = [...words(edition.title).split(" ").slice(0, 6), surname].filter(Boolean).join(" ");
  return `${CATALOGUE}?ACC=131&START=1&FORM=1&xmismo=on&xsqf01=${encodeURIComponent(query)}`;
}
