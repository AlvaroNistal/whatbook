import type { Child } from "./child.js";
import { toApiError, type Api, type ApiError } from "./client.js";
import type { EditionInput, Work } from "./index.js";
import { primaryEdition } from "./index.js";
import { applyFeedback, buildDeck, buildFeed, buildTogether, offered, type DeckEntry, type DeckItem, type Feedback, type Section } from "./recommend.js";

export interface Family {
  children: Child[];
  works: Work[];
  feedback: Feedback[];
  /** Whether to offer, in the other language, a story they already have. Null until they are asked. */
  otherLanguage: boolean | null;
}
type Decks = Record<string, { day: string; dealt: DeckEntry[] }>;
interface Known { family: Family; decks: Decks }

export interface View {
  /** Null until the first answer. */
  family: Family | null;
  /** Why the last refresh failed; what we already had is still there. */
  error: ApiError | null;
  /** Goes up with each complete refresh, so that a page can tell "not there" from "not there yet". */
  refreshed: number;
}

const replace = <T>(list: T[], item: T, same: (x: T) => boolean) => (list.some(same) ? list.map((x) => (same(x) ? item : x)) : [...list, item]);
const inOrder = (works: Work[]) => [...works].sort((a, b) => primaryEdition(a).title.localeCompare(primaryEdition(b).title, "es"));
const withWork = (f: Family, work: Work): Family => ({ ...f, works: inOrder(replace(f.works, work, (w) => w.id === work.id)) });
const withChild = (f: Family, child: Child): Family => ({ ...f, children: replace(f.children, child, (c) => c.id === child.id) });
const withFeedback = (f: Family, item: Feedback): Family => ({ ...f, feedback: replace(f.feedback, item, (x) => x.childId === item.childId && x.workId === item.workId) });

/** Feedback, children and books are asked for one after another, so one may name something another no longer has. */
const whole = (f: Family): Family => {
  const works = new Set(f.works.map((w) => w.id));
  const children = new Set(f.children.map((c) => c.id));
  return { ...f, feedback: f.feedback.filter((x) => works.has(x.workId) && children.has(x.childId)) };
};

/**
 * Everything the family has, kept in memory while the app is open, on the web and on the phone. Pages show it at once and
 * it is refreshed behind them. Answers about a book change it straight away, and are taken back if they cannot be saved.
 * The recommendations are worked out here, with the same rules as the server.
 */
export function createStore(remote: Api) {
  let known: Known | null = null;
  let error: ApiError | null = null;
  let refreshed = 0;
  /** Changes on their way to the server, applied on top of what it last told us. */
  let pending: { apply: (f: Family) => Family }[] = [];
  let queue: Promise<unknown> = Promise.resolve();
  /** Counts finished changes: an answer asked for before one of them may not include it. */
  let settled = 0;
  /** Goes up when another family comes in, so that answers for the last one are ignored. */
  let round = 0;
  let refreshing: { decks: boolean; done: Promise<void> } | null = null;
  let view: View = { family: null, error: null, refreshed: 0 };
  const listeners = new Set<() => void>();
  const emit = () => {
    view = { family: known && pending.reduce((f, p) => p.apply(f), known.family), error, refreshed };
    listeners.forEach((l) => l());
  };
  const learn = (change: (f: Family) => Family) => {
    if (known) known = { ...known, family: change(known.family) };
  };
  const today = () => new Date().toDateString();

  async function load(decks: boolean): Promise<void> {
    const mine = round;
    for (let tries = 0; ; tries++) {
      const before = settled;
      const [children, works, feedback, { otherLanguage }] = await Promise.all([remote.listChildren(), remote.listWorks(""), remote.listFeedback(), remote.preferences()]);
      if (mine !== round) return;
      if (before !== settled && tries < 4) continue;
      known = { family: whole({ children, works, feedback, otherLanguage }), decks: known?.decks ?? {} };
      error = null;
      refreshed++;
      emit();
      break;
    }
    // Every child's, so that switching from one to another does not wait either.
    if (decks) {
      const day = today();
      await Promise.all(known!.family.children.map(async ({ id }) => {
        const dealt = await remote.today(id).catch((err) => {
          // Deleted meanwhile from another phone.
          if (toApiError(err).code === "notFound") return null;
          throw err;
        });
        if (mine !== round || !known || !dealt) return;
        known = { ...known, decks: { ...known.decks, [id]: { day, dealt: dealt.map(({ workId, editionId }) => ({ workId, editionId })) } } };
        emit();
      }));
    }
  }

  /** Never rejects: a failure is part of what is shown. Two pages asking at once share the answer. */
  function refresh(decks = false): Promise<void> {
    if (refreshing && (refreshing.decks || !decks)) return refreshing.done;
    const mine = round;
    const current = { decks, done: load(decks).catch((err) => {
      if (mine !== round) return;
      const latest = toApiError(err);
      // The same problem again is not news.
      if (error?.code !== latest.code) error = latest;
      emit();
    }).finally(() => {
      if (refreshing === current) refreshing = null;
    }) };
    refreshing = current;
    return current.done;
  }

  /** Shows the change now and saves it in the background, one at a time and in order. */
  function promptly<T>(apply: (f: Family) => Family, send: () => Promise<T>, learnt: (f: Family, result: T) => Family): Promise<T> {
    const mine = round;
    const change = { apply };
    pending = [...pending, change];
    emit();
    const result = queue.then(send).then(
      (value) => {
        if (mine === round) {
          settled++;
          learn((f) => learnt(f, value));
        }
        return value;
      },
    ).finally(() => {
      if (mine !== round) return;
      pending = pending.filter((p) => p !== change);
      emit();
    });
    queue = result.catch(() => {});
    return result;
  }
  /** For everything else: waits for the server, then remembers its answer. */
  const after = <A extends unknown[], T>(send: (...args: A) => Promise<T>, learnt: (f: Family, result: T, ...args: A) => Family) =>
    async (...args: A): Promise<T> => {
      const mine = round;
      const value = await send(...args);
      if (mine === round) {
        settled++;
        learn((f) => learnt(f, value, ...args));
        emit();
      }
      return value;
    };

  const api: Api = {
    ...remote,
    setFeedback: (childId, workId, patch) => promptly(
      (f) => withFeedback(f, applyFeedback(childId, workId, f.feedback.find((x) => x.childId === childId && x.workId === workId), patch)),
      () => remote.setFeedback(childId, workId, patch), withFeedback),
    setOtherLanguage: (otherLanguage) => promptly(
      (f) => ({ ...f, otherLanguage }),
      () => remote.setOtherLanguage(otherLanguage), (f) => ({ ...f, otherLanguage })),
    updateEdition: (workId: string, editionId: string, input: EditionInput) => promptly(
      (f) => ({ ...f, works: f.works.map((w) => (w.id !== workId ? w : { ...w, editions: w.editions.map((e) => (e.id === editionId ? { ...e, ...input, id: e.id, workId } : e)) })) }),
      () => remote.updateEdition(workId, editionId, input), withWork),
    reportPlot: (id, problem) => promptly(
      (f) => ({ ...f, works: f.works.map((w) => (w.id === id && w.plot ? { ...w, plot: { ...w.plot, problem } } : w)) }),
      () => remote.reportPlot(id, problem), withWork),
    createWork: after(remote.createWork, withWork),
    updateWork: after(remote.updateWork, withWork),
    describeWork: after(remote.describeWork, withWork),
    addEdition: after(remote.addEdition, withWork),
    deleteEdition: after(remote.deleteEdition, withWork),
    deleteWork: after(remote.deleteWork, (f, _, id) => whole({
      ...f, works: f.works.filter((w) => w.id !== id),
      children: f.children.map((c) => ({ ...c, favouriteWorkIds: c.favouriteWorkIds.filter((w) => w !== id) })),
    })),
    createChild: after(remote.createChild, withChild),
    updateChild: after(remote.updateChild, withChild),
    deleteChild: after(remote.deleteChild, (f, _, id) => whole({ ...f, children: f.children.filter((c) => c.id !== id) })),
  };

  return {
    api,
    refresh,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    get: () => view,
    /** Another family, or none, must not find anything of the last one. */
    clear: () => {
      round++;
      known = null;
      error = null;
      pending = [];
      refreshing = null;
      emit();
    },
    /** Today's books for a child, or null while the server has not dealt them. */
    deck: ({ children, works, feedback, otherLanguage }: Family, childId: string): DeckItem[] | null => {
      const child = children.find((c) => c.id === childId);
      const deck = known?.decks[childId];
      return child && deck?.day === today() ? buildDeck(child, offered(works, otherLanguage), feedback, deck.dealt) : null;
    },
  };
}
export type Store = ReturnType<typeof createStore>;

/** The whole list for one child, or for everyone together. */
export const feedFor = ({ children, works: all, feedback, otherLanguage }: Family, childId: string | null): Section[] => {
  const works = offered(all, otherLanguage);
  const child = children.find((c) => c.id === childId);
  return child ? buildFeed(child, works, feedback) : children.length ? buildTogether(children, works, feedback) : [];
};
