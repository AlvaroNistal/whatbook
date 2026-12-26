import { ageOf, yearNow, type Child } from "./child.js";
import { oneOf, THEMES, TOPICS, type BookDna, type Theme, type Topic, type Trait } from "./dna.js";
import { words, type Edition, type Language, type Work } from "./index.js";
import { record, ValidationError } from "./validate.js";

export const RATINGS = ["loved", "liked", "ok", "notForUs"] as const;
export type Rating = (typeof RATINGS)[number];

/** Why a suggestion was dismissed. Each one except "other" changes later suggestions. */
export const DISMISS_REASONS = ["topic", "tooEasy", "tooHard", "languageEs", "languageEn", "other"] as const;
export type DismissReason = (typeof DISMISS_REASONS)[number];

export interface Feedback {
  childId: string;
  workId: string;
  saved: boolean;
  dismissed: boolean;
  dismissReason: DismissReason | null;
  rating: Rating | null;
}
export type FeedbackPatch = Partial<Pick<Feedback, "saved" | "dismissed" | "dismissReason" | "rating">>;

/** Merges a change; restoring a book also forgets why it was dismissed. */
export function applyFeedback(childId: string, workId: string, current: Feedback | undefined, patch: FeedbackPatch): Feedback {
  const next = { saved: false, dismissed: false, dismissReason: null, rating: null, ...current, ...patch, childId, workId };
  return next.dismissed ? next : { ...next, dismissReason: null };
}

export function parseFeedbackPatch(body: unknown): FeedbackPatch {
  const b = record(body);
  const patch: FeedbackPatch = {};
  for (const key of ["saved", "dismissed"] as const) {
    if (b[key] === undefined) continue;
    if (typeof b[key] !== "boolean") throw new ValidationError("invalid", key);
    patch[key] = b[key];
  }
  if (b.dismissReason !== undefined) {
    patch.dismissReason = b.dismissReason === null ? null : oneOf(b.dismissReason, DISMISS_REASONS, "dismissReason");
  }
  if (b.rating !== undefined) patch.rating = b.rating === null ? null : oneOf(b.rating, RATINGS, "rating");
  return patch;
}

/** Why a book was suggested. Each reason is only emitted when the data supports it. */
export type Reason =
  | { kind: "interest"; topics: Topic[] }
  | { kind: "like"; workId: string; topics: Topic[]; themes: Theme[]; traits: Trait[] }
  /** Like a book they want but have not read, so we cannot say the child likes it. */
  | { kind: "wanted"; workId: string; topics: Topic[]; themes: Theme[]; traits: Trait[] }
  | { kind: "style"; traits: Trait[] }
  | { kind: "author"; author: string }
  | { kind: "easyStart"; language: Language }
  | { kind: "fresh"; topics: Topic[] }
  /** They already like this story, in another language. */
  | { kind: "known" }
  /** All we can say when we know little about the child. */
  | { kind: "age" };

export type MatchLabel = "strong" | "explore" | "different";

export interface Recommendation {
  workId: string;
  editionId: string;
  label: MatchLabel;
  /** One entry per child; more than one only for books to read together. */
  because: { childId: string; reasons: Reason[] }[];
}

export const SECTIONS = ["forYou", "start", "translation", "english", "spanish", "fresh", "atHome"] as const;
export type SectionKey = (typeof SECTIONS)[number] | "together";
export interface Section {
  key: SectionKey;
  items: Recommendation[];
}

const RATING_WEIGHT: Record<Rating, number> = { loved: 2, liked: 1, ok: 0, notForUs: -2 };
/** Wanting a book says something about taste, but less than having loved it. */
const WANTED_WEIGHT = 1;
const PER_SECTION = 4;
/** Variety matters more than one author's fifth-best match. */
const PER_AUTHOR = 2;

interface Match {
  score: number;
  label: MatchLabel;
  reasons: Reason[];
  /** True when the book shares no topic with what we know the child likes. */
  fresh: boolean;
  /** Within the ages the book is meant for. */
  rightAge: boolean;
  /** Years from the middle of those ages: at 7, a book for 5 to 9 comes before one for 3 to 7. */
  fromMiddle: number;
}

const effort = (w: Work) => w.dna!.traits.textDensity + w.dna!.traits.complexity;

/** Everything we know about one child's taste, worked out once rather than for every book. */
function understand(child: Child, works: Work[], feedback: Feedback[], year: number) {
  const mine = new Map(feedback.filter((f) => f.childId === child.id).map((f) => [f.workId, f]));
  const signals: { work: Work; marks: number; weight: number; wanted: boolean }[] = [];
  const dismissals: { work: Work; reason: DismissReason | null; blamed: Topic[] }[] = [];
  const penalties: Record<Language, number> = { es: 0, en: 0 };
  const likedTopics = new Set<Topic>(child.interests);
  const wantedTopics = new Set<Topic>();
  for (const { dismissed, dismissReason } of mine.values()) {
    if (dismissed && dismissReason === "languageEs") penalties.es += 3;
    if (dismissed && dismissReason === "languageEn") penalties.en += 3;
  }
  for (const work of works) {
    if (!work.dna) continue;
    const f = mine.get(work.id);
    // Favourites, ratings and wanted books are explicit signals. Owning a book is not one.
    const weight = f?.rating ? RATING_WEIGHT[f.rating] : child.favouriteWorkIds.includes(work.id) ? 2 : 0;
    if (weight) signals.push({ work, marks: marksOf(work.dna), weight, wanted: false });
    else if (f?.saved && !f.rating && !f.dismissed) {
      signals.push({ work, marks: marksOf(work.dna), weight: WANTED_WEIGHT, wanted: true });
      work.dna.topics.forEach((t) => wantedTopics.add(t));
    }
    if (weight > 0) work.dna.topics.forEach((t) => likedTopics.add(t));
    if (f?.dismissed) {
      // Blame the topics the parent did not list as interests, if there are any.
      const unlisted = work.dna.topics.filter((t) => !child.interests.includes(t));
      dismissals.push({ work, reason: f.dismissReason, blamed: unlisted.length ? unlisted : work.dna.topics });
    }
  }
  const authors = child.favouriteAuthors.map((a) => words(a).split(" ").filter((w) => w.length > 1)).filter((a) => a.length);
  return { child, age: ageOf(child, year), mine, signals, dismissals, penalties, likedTopics, wantedTopics, authors };
}
type Known = ReturnType<typeof understand>;

/** How much dismissed books count against this one, by the reason the parent gave. */
function dismissalPenalty(known: Known, work: Work): number {
  let penalty = 0;
  for (const { work: other, reason, blamed } of known.dismissals) {
    if (other.id === work.id) continue;
    if (reason === "topic") penalty += 3 * work.dna!.topics.filter((t) => blamed.includes(t)).length;
    if (reason === "tooEasy" && effort(work) <= effort(other)) penalty += 4;
    if (reason === "tooHard" && effort(work) >= effort(other)) penalty += 4;
  }
  return penalty;
}

/** The favourite author or illustrator behind this book. A surname is enough. */
function favouriteAuthor({ authors }: Known, work: Work): string | null {
  if (!authors.length) return null;
  return [work.author, work.illustrator].find((person) => {
    const names = person ? words(person).split(" ") : [];
    return authors.some((a) => a.every((w) => names.includes(w)));
  }) ?? null;
}

const LIKENESS = ["humour", "adventure", "rhyme", "repetition"] as const satisfies Trait[];
/** All of that as one bit each, because every book is compared with everything the child has an opinion on. */
const marksOf = (d: BookDna) => {
  let marks = 0;
  THEMES.forEach((t, i) => { if (d.themes.includes(t)) marks |= 1 << i; });
  TOPICS.forEach((t, i) => { if (d.topics.includes(t)) marks |= 1 << (THEMES.length + i); });
  LIKENESS.forEach((t, i) => { if (d.traits[t] >= 2) marks |= 1 << (THEMES.length + TOPICS.length + i); });
  return marks;
};
/** How much two books share. Themes say more about a story than its topics do. */
function overlapOf(a: number, b: number): number {
  let sum = 0;
  for (let shared = a & b; shared; shared &= shared - 1) sum += (shared & -shared) < 1 << THEMES.length ? 2 : 1;
  return sum;
}

/** What two books share. */
export function common(a: BookDna, b: BookDna) {
  return {
    topics: a.topics.filter((t) => b.topics.includes(t)),
    themes: a.themes.filter((t) => b.themes.includes(t)),
    traits: LIKENESS.filter((t) => a.traits[t] >= 2 && b.traits[t] >= 2),
    overlap: overlapOf(marksOf(a), marksOf(b)),
  };
}

/** Books at home that resemble this one, closest first. They must share a subject: being funny is not enough. */
export function similarAtHome(work: Work, works: Work[], most = 3): Work[] {
  if (!work.dna) return [];
  return works
    .filter((w) => w.id !== work.id && w.dna && w.editions.some((e) => e.owned))
    .map((w) => ({ w, ...common(work.dna!, w.dna!) }))
    .filter((s) => s.overlap >= 2 && s.topics.length + s.themes.length > 0)
    .sort((a, b) => b.overlap - a.overlap || a.w.id.localeCompare(b.w.id))
    .slice(0, most)
    .map((s) => s.w);
}

/** What a parent may want to know before choosing it. Only what the data says; silence is not a promise. */
export type Caution =
  | { kind: "intense" }
  | { kind: "longText" }
  | { kind: "complex" }
  | { kind: "tooYoung"; childId: string; from: number }
  | { kind: "tooOld"; childId: string; to: number }
  | { kind: "hardWords"; childId: string; language: Language };

export function cautions(children: Child[], work: Work, edition: Edition, year = yearNow()): Caution[] {
  if (!work.dna) return [];
  const { traits } = work.dna;
  const list: Caution[] = [];
  for (const child of children) {
    const age = ageOf(child, year);
    if (work.ageMin !== null && age < work.ageMin) list.push({ kind: "tooYoung", childId: child.id, from: work.ageMin });
    if (work.ageMax !== null && age > work.ageMax) list.push({ kind: "tooOld", childId: child.id, to: work.ageMax });
  }
  if (traits.intensity >= 2) list.push({ kind: "intense" });
  if (traits.textDensity >= 3) list.push({ kind: "longText" });
  if (traits.complexity >= 3) list.push({ kind: "complex" });
  for (const child of children) {
    if (traits.vocabulary >= 2 && child.languages[edition.language].exposure !== "dominant") list.push({ kind: "hardWords", childId: child.id, language: edition.language });
  }
  return list;
}

/** Scores one work for one child, or returns null when it should not be suggested at all. */
function match(known: Known, work: Work): Match | null {
  const { child, age, likedTopics, wantedTopics } = known;
  const dna = work.dna;
  if (!dna) return null;
  const outside = Math.max((work.ageMin ?? 0) - age, age - (work.ageMax ?? 99), 0);
  if (outside > 1) return null;
  // What a parent asked us to avoid is a promise, not a preference to weigh up.
  if (child.avoid?.some((v) => (v === "scary" ? dna.traits.intensity >= 2 : dna.topics.includes(v)))) return null;

  const fromMiddle = work.ageMin !== null && work.ageMax !== null ? Math.abs(age - (work.ageMin + work.ageMax) / 2) : 0;
  const reasons: Reason[] = [];
  let score = -3 * outside;

  const interests = dna.topics.filter((t) => child.interests.includes(t));
  if (interests.length) {
    reasons.push({ kind: "interest", topics: interests });
    // A book about animals says more than one where they also appear.
    score += interests.length * 3 + interests.length / dna.topics.length;
  }

  const styles = child.styles.filter((t) => dna.traits[t] >= 2);
  if (styles.length) {
    reasons.push({ kind: "style", traits: styles });
    score += styles.length * 2;
  }

  type Closest = { overlap: number; reason: Reason } | null;
  let closest = null as Closest;
  let closestWanted = null as Closest;
  const marks = marksOf(dna);
  for (const { work: w, marks: theirs, weight, wanted } of known.signals) {
    if (w.id === work.id) continue;
    const overlap = overlapOf(marks, theirs);
    // Several favourites should not swamp everything else.
    score += (weight * Math.min(overlap, 4)) / 4;
    if (weight < 0 || overlap <= ((wanted ? closestWanted : closest)?.overlap ?? 0)) continue;
    const shared = common(dna, w.dna!);
    if (!shared.themes.length && !shared.topics.length) continue;
    if (wanted) closestWanted = { overlap, reason: { kind: "wanted", workId: w.id, ...shared } };
    else closest = { overlap, reason: { kind: "like", workId: w.id, ...shared } };
  }
  if (closest) reasons.push(closest.reason);
  else if (closestWanted) reasons.push(closestWanted.reason);

  const author = favouriteAuthor(known, work);
  if (author) {
    reasons.push({ kind: "author", author });
    score += 3;
  }

  score -= dismissalPenalty(known, work);

  // Nothing is "different" for a child whose tastes we do not know yet.
  const fresh = likedTopics.size > 0 && !author && dna.topics.length > 0 && !dna.topics.some((t) => likedTopics.has(t) || wantedTopics.has(t));
  // "Strong" needs both something the parent told us and a resemblance to a book the child liked.
  const stated = interests.length > 0 || author !== null;
  const label: MatchLabel = fresh ? "different" : stated && closest && !outside && score >= 11 ? "strong" : "explore";
  // Most persuasive first: clients may show only the first couple.
  const order: Reason["kind"][] = ["like", "author", "interest", "wanted", "style"];
  reasons.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return { score, label, reasons, fresh, rightAge: outside === 0 && (work.ageMin !== null || work.ageMax !== null), fromMiddle };
}

/** The edition to offer: never a language every child has no contact with, and rather not one they turned down. */
function pickEdition(family: Known[], editions: Edition[], language?: Language): Edition | null {
  const rank = (e: Edition) =>
    family.reduce((sum, k) => sum + (k.child.languages[e.language].exposure === "dominant" ? 0 : 1) + k.penalties[e.language], 0);
  return editions
    .filter((e) => (!language || e.language === language) && family.every((k) => k.child.languages[e.language].exposure !== "none"))
    .sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** Children starting to read alone do better with little text; confident readers want more. */
function readingFit({ child }: Known, work: Work, { language }: Edition): number {
  const { reading } = child.languages[language];
  const text = work.dna!.traits.textDensity;
  return (reading === "starting" && text <= 1) || (reading === "confident" && text >= 2) ? 1.5 : 0;
}

/** In a second language, short and repetitive books are easier to start with. */
function easyStart(child: Child, work: Work, edition: Edition): Reason[] {
  const { exposure, reading } = child.languages[edition.language];
  const d = work.dna!;
  return exposure !== "dominant" && reading !== "confident" && d.traits.textDensity <= 1 && (d.traits.repetition >= 2 || d.traits.rhyme >= 2)
    ? [{ kind: "easyStart", language: edition.language }]
    : [];
}

export function buildFeed(child: Child, works: Work[], feedback: Feedback[], year = yearNow()): Section[] {
  const known = understand(child, works, feedback, year);
  const likes = (w: Work) => child.favouriteWorkIds.includes(w.id) || (RATING_WEIGHT[known.mine.get(w.id)?.rating ?? "ok"] > 0);
  const possible = works
    .filter((w) => !known.mine.get(w.id)?.saved && !known.mine.get(w.id)?.dismissed)
    .map((work) => ({ work, match: match(known, work) }))
    .filter((s): s is { work: Work; match: Match } => s.match !== null);
  // Anything already read leaves the feed, except as the same story in another language.
  const scored = possible.filter((s) => !known.mine.get(s.work.id)?.rating);

  const used = new Set<string>();
  function take(
    key: SectionKey,
    pool: typeof scored,
    edition: (w: Work) => Edition | null,
    extra: (w: Work) => Reason[] = () => [],
    perAuthor = PER_AUTHOR,
  ): Section {
    const items: Recommendation[] = [];
    const byAuthor = new Map<string, number>();
    const candidates = pool
      .filter((s) => !used.has(s.work.id))
      .map((s) => ({ ...s, chosen: edition(s.work) }))
      .filter((s): s is typeof s & { chosen: Edition } => s.chosen !== null)
      // Without a language penalty the pool's own threshold already applies.
      .filter((s) => known.penalties[s.chosen.language] === 0 || s.match.score > known.penalties[s.chosen.language])
      .map((s) => ({ ...s, total: s.match.score - known.penalties[s.chosen.language] + readingFit(known, s.work, s.chosen) - s.match.fromMiddle / 4 }))
      .sort((a, b) => b.total - a.total || a.work.id.localeCompare(b.work.id));
    for (const { work, match: m, chosen } of candidates) {
      if (items.length === PER_SECTION) break;
      const reasons = [...extra(work), ...m.reasons, ...easyStart(child, work, chosen)];
      if (!reasons.length) continue;
      const author = work.author ?? work.id;
      if ((byAuthor.get(author) ?? 0) >= perAuthor) continue;
      byAuthor.set(author, (byAuthor.get(author) ?? 0) + 1);
      used.add(work.id);
      items.push({ workId: work.id, editionId: chosen.id, label: m.label, because: [{ childId: child.id, reasons }] });
    }
    return { key, items };
  }

  const pick = (language?: Language) => (w: Work) => pickEdition([known], w.editions, language);
  const notFavourite = scored.filter((s) => !child.favouriteWorkIds.includes(s.work.id));
  const newBooks = notFavourite.filter((s) => !s.work.editions.some((e) => e.owned));
  const relevant = notFavourite.filter((s) => s.match.score > 0);

  // Order here decides which section claims a book; SECTIONS decides display order.
  const sections = [
    // The same story in another language: books they already love are exactly the ones worth offering.
    take(
      "translation",
      possible.filter((s) => s.work.editions.some((e) => e.owned) && (likes(s.work) || (s.match.score >= 0 && !known.mine.get(s.work.id)?.rating))),
      (w) => pickEdition([known], w.editions.filter((e) => !e.owned && !w.editions.some((o) => o.owned && o.language === e.language))),
      (w) => (likes(w) ? [{ kind: "known" }] : []),
    ),
    take("forYou", newBooks.filter((s) => s.match.score > 0 && !s.match.fresh), pick()),
    take("start", known.likedTopics.size || child.styles.length ? [] : newBooks.filter((s) => s.match.score >= 0 && s.match.rightAge), pick(), () => [{ kind: "age" }], 1),
    take("fresh", newBooks.filter((s) => s.match.fresh && s.match.score >= 0), pick(), (w) => [{ kind: "fresh", topics: w.dna!.topics }], 1),
    take("english", relevant, pick("en")),
    take("spanish", relevant, pick("es")),
    take("atHome", relevant, (w) => pickEdition([known], w.editions.filter((e) => e.owned))),
  ];
  return SECTIONS.map((key) => sections.find((s) => s.key === key)!).filter((s) => s.items.length);
}

/** A family that does not want a story twice is only offered the version it has. */
export const offered = (works: Work[], otherLanguage: boolean | null): Work[] => (otherLanguage !== false ? works
  : works.map((w) => (w.editions.some((e) => e.owned) ? { ...w, editions: w.editions.filter((e) => e.owned) } : w)));

/** Books that work for every child at once, ranked by the child they suit least. */
export function buildTogether(children: Child[], works: Work[], feedback: Feedback[], year = yearNow()): Section[] {
  if (children.length < 2) return [];
  const family = children.map((c) => understand(c, works, feedback, year));
  const items = works
    .filter((w) => !family.some(({ mine }) => mine.get(w.id)?.saved || mine.get(w.id)?.dismissed || mine.get(w.id)?.rating === "notForUs"))
    // Nothing new for anyone if they have all read it.
    .filter((w) => !family.every(({ mine, child }) => mine.get(w.id)?.rating || child.favouriteWorkIds.includes(w.id)))
    .map((work) => ({ work, matches: family.map((k) => match(k, work)), edition: pickEdition(family, work.editions) }))
    .filter((s): s is { work: Work; matches: Match[]; edition: Edition } =>
      s.edition !== null && s.matches.every((m, i) => m !== null && m.reasons.length > 0 && m.score > family[i].penalties[s.edition!.language]))
    .map((s) => ({ ...s, score: Math.min(...s.matches.map((m) => m.score)) }))
    // Books not yet at home first, then by score.
    .sort((a, b) => Number(a.edition.owned) - Number(b.edition.owned) || b.score - a.score || a.work.id.localeCompare(b.work.id))
    .slice(0, PER_SECTION * 2)
    .map(({ work, edition, matches }): Recommendation => ({
      workId: work.id,
      editionId: edition.id,
      label: matches.every((m) => m.label === "strong") ? "strong" : "explore",
      because: children.map((c, i) => ({ childId: c.id, reasons: matches[i].reasons })),
    }));
  return items.length ? [{ key: "together", items }] : [];
}

export const DECK_SIZE = 5;
export type DeckEntry = Pick<Recommendation, "workId" | "editionId">;
/** One of today's books. Decided ones still count towards the day's five. */
export type DeckItem = Recommendation & { decided: boolean };

/** Today's few books for one child: those already dealt today that still make sense, and new ones up to five. */
export function buildDeck(child: Child, works: Work[], feedback: Feedback[], dealt: DeckEntry[], year = yearNow()): DeckItem[] {
  const known = understand(child, works, feedback, year);
  const byId = new Map(works.map((w) => [w.id, w]));

  const deck = dealt.flatMap(({ workId, editionId }): DeckItem[] => {
    const work = byId.get(workId);
    const edition = work?.editions.find((e) => e.id === editionId);
    if (!work || !edition) return [];
    const f = known.mine.get(workId);
    if (f?.saved || f?.dismissed || f?.rating || edition.owned) return [{ workId, editionId, label: "explore", because: [], decided: true }];
    // The profile may have changed since this morning, above all what to avoid.
    const m = match(known, work);
    if (!m || child.languages[edition.language].exposure === "none") return [];
    const reasons: Reason[] = [
      ...(child.favouriteWorkIds.includes(workId) ? [{ kind: "known" } as const] : []),
      ...(m.fresh ? [{ kind: "fresh", topics: work.dna!.topics } as const] : []),
      ...m.reasons,
      ...easyStart(child, work, edition),
    ];
    return [{ workId, editionId, label: m.label, because: [{ childId: child.id, reasons: reasons.length ? reasons : [{ kind: "age" }] }], decided: false }];
  });
  if (deck.length >= DECK_SIZE) return deck;

  const sections = buildFeed(child, works, feedback, year);
  const from = (...keys: SectionKey[]) => keys.flatMap((k) => sections.find((s) => s.key === k)?.items ?? []);
  const [main, translation, fresh] = [from("forYou", "start"), from("translation"), from("fresh")];
  // Mostly sure bets, with one familiar story in the other language and one change of subject.
  const wishes = [main[0], translation[0], main[1], fresh[0], main[2], ...main.slice(3), ...from("english", "spanish"), ...translation.slice(1), ...fresh.slice(1)]
    // The same story again, once rated, belongs in the list: here it would count as already decided.
    .filter((r) => r && !known.mine.get(r.workId)?.rating && !byId.get(r.workId)!.editions.some((e) => e.id === r.editionId && e.owned));
  const authorOf = (id: string) => byId.get(id)!.author ?? id;
  // A different author each time, unless that leaves too few.
  for (const repeat of [false, true]) {
    for (const r of wishes) {
      if (deck.length === DECK_SIZE) return deck;
      if (deck.some((d) => d.workId === r.workId || (!repeat && authorOf(d.workId) === authorOf(r.workId)))) continue;
      deck.push({ ...r, decided: false });
    }
  }
  return deck;
}
