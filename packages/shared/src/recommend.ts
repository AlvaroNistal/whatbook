import type { Child } from "./child.js";
import { oneOf, TRAITS, type Theme, type Topic, type Trait } from "./dna.js";
import type { Edition, Language, Work } from "./index.js";
import { record, ValidationError } from "./validate.js";

export const RATINGS = ["loved", "liked", "ok", "notForUs"] as const;
export type Rating = (typeof RATINGS)[number];

export interface Feedback {
  childId: string;
  workId: string;
  saved: boolean;
  dismissed: boolean;
  rating: Rating | null;
}
export type FeedbackPatch = Partial<Pick<Feedback, "saved" | "dismissed" | "rating">>;

export function parseFeedbackPatch(body: unknown): FeedbackPatch {
  const b = record(body);
  const patch: FeedbackPatch = {};
  for (const key of ["saved", "dismissed"] as const) {
    if (b[key] === undefined) continue;
    if (typeof b[key] !== "boolean") throw new ValidationError("invalid", key);
    patch[key] = b[key];
  }
  if (b.rating !== undefined) patch.rating = b.rating === null ? null : oneOf(b.rating, RATINGS, "rating");
  return patch;
}

/** Why a book was suggested. Each reason is only emitted when the data supports it. */
export type Reason =
  | { kind: "interest"; topics: Topic[] }
  | { kind: "like"; workId: string; topics: Topic[]; themes: Theme[]; traits: Trait[] }
  | { kind: "style"; traits: Trait[] }
  | { kind: "author"; author: string }
  | { kind: "easyStart"; language: Language }
  | { kind: "fresh"; topics: Topic[] };

export type MatchLabel = "strong" | "explore" | "different";

export interface Recommendation {
  workId: string;
  editionId: string;
  label: MatchLabel;
  /** One entry per child; more than one only for books to read together. */
  because: { childId: string; reasons: Reason[] }[];
}

export const SECTIONS = ["forYou", "translation", "english", "spanish", "fresh", "atHome"] as const;
export type SectionKey = (typeof SECTIONS)[number] | "together";
export interface Section {
  key: SectionKey;
  items: Recommendation[];
}

const RATING_WEIGHT: Record<Rating, number> = { loved: 2, liked: 1, ok: 0, notForUs: -2 };
const PER_SECTION = 4;

interface Match {
  score: number;
  label: MatchLabel;
  reasons: Reason[];
  /** True when the book shares no topic with what we know the child likes. */
  fresh: boolean;
}

/** Scores one work for one child, or returns null when it should not be suggested at all. */
function match(child: Child, work: Work, works: Work[], feedback: Feedback[], year: number): Match | null {
  const dna = work.dna;
  if (!dna) return null;
  const age = year - child.birthYear;
  if ((work.ageMin !== null && age < work.ageMin - 1) || (work.ageMax !== null && age > work.ageMax + 1)) return null;

  const rated = new Map(feedback.filter((f) => f.childId === child.id && f.rating).map((f) => [f.workId, f.rating!]));
  // Favourites and ratings are explicit signals. Owning a book is not one.
  const signals = works
    .filter((w) => w.id !== work.id && w.dna)
    .map((w) => ({ w, weight: rated.has(w.id) ? RATING_WEIGHT[rated.get(w.id)!] : child.favouriteWorkIds.includes(w.id) ? 2 : 0 }))
    .filter((s) => s.weight !== 0);

  const reasons: Reason[] = [];
  let score = 0;

  const interests = dna.topics.filter((t) => child.interests.includes(t));
  if (interests.length) {
    reasons.push({ kind: "interest", topics: interests });
    score += interests.length * 3;
  }

  const styles = child.styles.filter((t) => dna.traits[t] >= 2);
  if (styles.length) {
    reasons.push({ kind: "style", traits: styles });
    score += styles.length * 2;
  }

  let closest: { overlap: number; reason: Reason } | null = null;
  const likedTopics = new Set<Topic>(child.interests);
  for (const { w, weight } of signals) {
    const topics = dna.topics.filter((t) => w.dna!.topics.includes(t));
    const themes = dna.themes.filter((t) => w.dna!.themes.includes(t));
    const traits = TRAITS.filter((t) => ["humour", "adventure", "rhyme", "repetition"].includes(t) && dna.traits[t] >= 2 && w.dna!.traits[t] >= 2);
    const overlap = topics.length + themes.length * 2 + traits.length;
    // Several favourites should not swamp everything else.
    score += (Math.sign(weight) * Math.min(overlap, 4)) / 2;
    if (weight > 0) {
      w.dna!.topics.forEach((t) => likedTopics.add(t));
      if ((themes.length || topics.length) && overlap > (closest?.overlap ?? 0)) {
        closest = { overlap, reason: { kind: "like", workId: w.id, topics, themes, traits } };
      }
    }
  }
  if (closest) reasons.push(closest.reason);

  if (work.author && child.favouriteAuthors.includes(work.author)) {
    reasons.push({ kind: "author", author: work.author });
    score += 3;
  }

  const fresh = dna.topics.length > 0 && !dna.topics.some((t) => likedTopics.has(t));
  // "Strong" needs both something the parent told us and a resemblance to a book the child liked.
  const stated = reasons.some((r) => r.kind === "interest" || r.kind === "author");
  const label: MatchLabel = fresh ? "different" : stated && closest && score >= 11 ? "strong" : "explore";
  // Most persuasive first: clients may show only the first couple.
  const order: Reason["kind"][] = ["like", "author", "interest", "style"];
  reasons.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return { score, label, reasons, fresh };
}

/** The edition to offer, skipping languages the child has no contact with. */
function pickEdition(child: Child, work: Work, language?: Language): Edition | null {
  const usable = work.editions.filter(
    (e) => child.languages[e.language].exposure !== "none" && (!language || e.language === language),
  );
  const rank = (e: Edition) => (child.languages[e.language].exposure === "dominant" ? 0 : 1);
  return usable.sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** In a second language, short and repetitive books are easier to start with. */
function easyStart(child: Child, work: Work, edition: Edition): Reason[] {
  const { exposure, reading } = child.languages[edition.language];
  const d = work.dna!;
  return exposure !== "dominant" && reading !== "confident" && d.traits.textDensity <= 1 && (d.traits.repetition >= 2 || d.traits.rhyme >= 2)
    ? [{ kind: "easyStart", language: edition.language }]
    : [];
}

export function buildFeed(child: Child, works: Work[], feedback: Feedback[], year = new Date().getFullYear()): Section[] {
  const mine = new Map(feedback.filter((f) => f.childId === child.id).map((f) => [f.workId, f]));
  const scored = works
    .filter((w) => !mine.get(w.id)?.dismissed && !mine.get(w.id)?.rating)
    .map((work) => ({ work, match: match(child, work, works, feedback, year) }))
    .filter((s): s is { work: Work; match: Match } => s.match !== null)
    .sort((a, b) => b.match.score - a.match.score || a.work.id.localeCompare(b.work.id));

  const used = new Set<string>();
  function take(
    key: SectionKey,
    pool: typeof scored,
    edition: (w: Work) => Edition | null,
  ): Section {
    const items: Recommendation[] = [];
    for (const { work, match: m } of pool) {
      if (items.length === PER_SECTION) break;
      const chosen = used.has(work.id) ? null : edition(work);
      if (!chosen) continue;
      const reasons = [...m.reasons, ...easyStart(child, work, chosen)];
      if (key === "fresh") reasons.unshift({ kind: "fresh", topics: work.dna!.topics });
      if (!reasons.length) continue;
      used.add(work.id);
      items.push({ workId: work.id, editionId: chosen.id, label: m.label, because: [{ childId: child.id, reasons }] });
    }
    return { key, items };
  }

  const notFavourite = scored.filter((s) => !child.favouriteWorkIds.includes(s.work.id));
  const newBooks = notFavourite.filter((s) => !s.work.editions.some((e) => e.owned));
  const relevant = notFavourite.filter((s) => s.match.score > 0);

  // Order here decides which section claims a book; SECTIONS decides display order.
  const sections = [
    // The same story in another language: favourites are exactly the books worth offering.
    take("translation", scored.filter((s) => s.work.editions.some((e) => e.owned) && s.match.score >= 0), (w) => {
      const other = pickEdition(child, { ...w, editions: w.editions.filter((e) => !e.owned && !w.editions.some((o) => o.owned && o.language === e.language)) });
      return other;
    }),
    take("forYou", newBooks.filter((s) => s.match.score > 0 && !s.match.fresh), (w) => pickEdition(child, w)),
    take("fresh", notFavourite.filter((s) => s.match.fresh && !s.work.editions.some((e) => e.owned)), (w) => pickEdition(child, w)),
    take("english", relevant, (w) => pickEdition(child, w, "en")),
    take("spanish", relevant, (w) => pickEdition(child, w, "es")),
    take("atHome", relevant, (w) => pickEdition(child, { ...w, editions: w.editions.filter((e) => e.owned) })),
  ];
  return SECTIONS.map((key) => sections.find((s) => s.key === key)!).filter((s) => s.items.length);
}

/** Books that work for every child at once, ranked by the child they suit least. */
export function buildTogether(children: Child[], works: Work[], feedback: Feedback[], year = new Date().getFullYear()): Section[] {
  if (children.length < 2) return [];
  const items = works
    .filter((w) => !feedback.some((f) => f.workId === w.id && (f.dismissed || f.rating === "notForUs")))
    .map((work) => ({ work, matches: children.map((c) => match(c, work, works, feedback, year)) }))
    .filter((s): s is { work: Work; matches: Match[] } => s.matches.every((m) => m !== null && m.score > 0 && m.reasons.length > 0))
    .map((s) => ({ ...s, edition: pickEdition(children[0], s.work), score: Math.min(...s.matches.map((m) => m.score)) }))
    .filter((s) => s.edition && children.every((c) => c.languages[s.edition!.language].exposure !== "none"))
    // Books not yet at home first, then by score.
    .sort((a, b) => Number(a.edition!.owned) - Number(b.edition!.owned) || b.score - a.score || a.work.id.localeCompare(b.work.id))
    .slice(0, PER_SECTION * 2)
    .map(({ work, edition, matches }): Recommendation => ({
      workId: work.id,
      editionId: edition!.id,
      label: matches.every((m) => m.label === "strong") ? "strong" : "explore",
      because: children.map((c, i) => ({ childId: c.id, reasons: matches[i].reasons })),
    }));
  return items.length ? [{ key: "together", items }] : [];
}
