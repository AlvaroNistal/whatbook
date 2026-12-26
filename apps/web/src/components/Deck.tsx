import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Bookmark, Check, X } from "lucide-react";
import { Link, type LinkProps } from "react-router-dom";
import { RATINGS, plotIn, type DeckItem, type DismissReason, type Edition, type Rating, type Recommendation, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { useI18n } from "../i18n";
import { Versions } from "./Versions";
import { Cover } from "./Cover";
import { DnaLine } from "./DnaLine";
import { ErrorNote } from "./ErrorNote";
import { Question, type Option } from "./Question";

type Way = "want" | "no" | "known";
interface Decision {
  item: DeckItem;
  way: Way;
  text: string;
  undo: () => Promise<unknown>;
  /** Whether we still have to ask why it was refused. */
  why: boolean;
}
/** How far a card must travel to count, in pixels, and how far before we believe it is a swipe at all. */
const ENOUGH = 80;
const STARTED = 8;
const FLY_MS = 220;

/** Today's five books, one at a time: swipe, or use the buttons. */
export function Deck({ childId, name, items, works, corner, readable, onMore, more, opened }: {
  childId: string;
  name: string;
  items: DeckItem[];
  works: Map<string, Work>;
  /** Whose books these are, drawn over the card. */
  corner?: ReactNode;
  /** Whether this child takes books in that language at all. */
  readable: (language: Edition["language"]) => boolean;
  onMore: () => void;
  /** Where one recommendation opens up. */
  more: (workId: string) => LinkProps;
  /** The opened one, given what each of its answers does. */
  opened: (answers: Record<Way, () => void>, editionId: string) => ReactNode;
}) {
  const { t, locale } = useI18n();
  const [last, setLast] = useState<Decision | null>(null);
  /** Tied to its book: the page may move on to another card while a question is open. */
  const [open, setAsking] = useState<{ workId: string; step: "have" | "opinion"; owned: boolean } | null>(null);
  /** Already decided, and on its way out: it stays on top until it has gone. */
  const [leaving, setLeaving] = useState<{ item: DeckItem; way: Way } | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const start = useRef<{ x: number; id: number } | null>(null);
  const swiped = useRef(false);

  /** The version each card is showing, where it was switched. Looking records nothing. */
  const [shown, setShown] = useState<Record<string, string>>({});
  /** Answered for the other version than the one dealt, which the day's books do not notice by themselves. */
  const [handled, setHandled] = useState<string[]>([]);
  const left = items.map((i) => (i.workId === leaving?.item.workId ? leaving.item : handled.includes(i.workId) ? { ...i, decided: true } : i)).filter((i) => !i.decided);
  const [current, next] = left;
  const total = items.length;
  const asking = open?.workId === current?.workId ? open : null;

  /** The last answer is on show until the next one, or for a while. While we ask about it, it waits. */
  const settled = last && !last.why;
  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(() => setLast(null), 5000);
    return () => clearTimeout(timer);
  }, [last, settled]);

  const send = (action: () => Promise<unknown>, failed: () => void) => {
    action().catch((err) => {
      setError(toApiError(err));
      failed();
    });
  };

  function decide(way: Way, text: string, action: () => Promise<unknown>, undo: () => Promise<unknown>) {
    if (!current || leaving) return;
    const item = current;
    setError(null);
    setAsking(null);
    setDrag(null);
    setLeaving({ item, way });
    setTimeout(() => {
      setLeaving(null);
      setLast({ item, way, text, undo, why: way === "no" });
    }, FLY_MS);
    // A card that could not be saved comes back by itself.
    send(action, () => setTimeout(() => setLast((l) => (l?.item === item ? null : l)), FLY_MS));
  }
  const feedback = (workId: string, patch: Parameters<typeof api.setFeedback>[2]) => api.setFeedback(childId, workId, patch);
  const want = () => decide("want", t.discover.savedNotice,
    () => feedback(current.workId, { saved: true }), () => feedback(current.workId, { saved: false }));
  const refuse = () => decide("no", t.deck.dismissed,
    () => feedback(current.workId, { dismissed: true, dismissReason: "other" }), () => feedback(current.workId, { dismissed: false }));
  function know(edition: Edition, owned: boolean, rating: Rating | null) {
    const own = (value: boolean) => api.updateEdition(edition.workId, edition.id, { ...edition, owned: value });
    if (!rating && edition.id !== current.editionId) setHandled((h) => [...h, edition.workId]);
    decide("known", rating ? t.discover.noted(name, t.ratings[rating]) : t.discover.addedHome,
      () => Promise.all([owned && own(true), rating && feedback(edition.workId, { rating })]),
      () => Promise.all([owned && own(false), rating && feedback(edition.workId, { rating: null })]));
  }
  const ask = () => !leaving && setAsking({ workId: current.workId, step: "have", owned: false });
  function undo() {
    const decision = last!;
    setLast(null);
    setHandled((h) => h.filter((id) => id !== decision.item.workId));
    send(decision.undo, () => {});
  }
  function because(why: DismissReason) {
    const { item } = last!;
    setLast({ ...last!, why: false, text: t.discover.learned[why] });
    send(() => feedback(item.workId, { dismissed: true, dismissReason: why }), () => {});
  }

  const release = () => {
    start.current = null;
    setDrag(null);
  };
  const pointer = {
    onPointerDown: (e: PointerEvent) => {
      swiped.current = false;
      if (e.button === 0 && !leaving) start.current = { x: e.clientX, id: e.pointerId };
    },
    onPointerMove: (e: PointerEvent) => {
      if (start.current?.id !== e.pointerId) return;
      const by = e.clientX - start.current.x;
      if (drag === null && Math.abs(by) < STARTED) return;
      if (drag === null) e.currentTarget.setPointerCapture(e.pointerId);
      swiped.current = true;
      setDrag(by);
    },
    onPointerUp: (e: PointerEvent) => {
      if (start.current?.id !== e.pointerId) return;
      const by = drag ?? 0;
      release();
      if (by > ENOUGH) want();
      else if (by < -ENOUGH) refuse();
    },
    // The page took the gesture over, for example to scroll.
    onPointerCancel: release,
    // Letting go over the cover must not open the book.
    onClickCapture: (e: { preventDefault: () => void; stopPropagation: () => void }) => {
      if (!swiped.current) return;
      swiped.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };

  function question(edition: Edition): { title: string; options: Option[] } {
    if (asking!.step === "have") {
      const then = (owned: boolean) => () => setAsking({ workId: edition.workId, step: "opinion", owned });
      return { title: t.discover.haveIt, options: [["yesHome", t.discover.yesHome, then(true)], ["notHome", t.discover.notHome, then(false)]] };
    }
    const options: Option[] = RATINGS.map((r) => [r, t.ratings[r], () => know(edition, asking!.owned, r)]);
    if (asking!.owned) options.push(["unread", t.discover.unread, () => know(edition, true, null)]);
    return { title: t.discover.opinion(name), options };
  }

  const find = (item: DeckItem) => {
    const work = works.get(item.workId)!;
    const edition = work.editions.find((e) => e.id === shown[item.workId]) ?? work.editions.find((e) => e.id === item.editionId)!;
    return { work, edition };
  };
  const card = (item: DeckItem, top: boolean) => {
    const { work, edition } = find(item);
    const by = top ? drag ?? 0 : 0;
    // One for each language, the one showing first among its own.
    const versions = (["es", "en"] as const).flatMap((l) => (edition.language === l ? [edition]
      : readable(l) ? work.editions.filter((e) => e.language === l).sort((a, b) => Number(b.owned) - Number(a.owned)).slice(0, 1) : []));
    return (
      <article key={item.workId} className={["deck-card", top ? "front" : "behind", top && leaving ? `go-${leaving.way}` : "", top && drag !== null ? "dragging" : ""].join(" ")}
        // Out of reach until it is on top. This version of React only knows "inert" as plain text.
        {...(top ? {} : { inert: "" })}
        style={by ? { transform: `translateX(${by}px) rotate(${by / 22}deg)` } : undefined} {...(top ? pointer : {})}>
        <span className="stamp yes" aria-hidden="true" style={{ opacity: Math.min(1, Math.max(0, by / ENOUGH)) }}>{t.discover.save}</span>
        <span className="stamp no" aria-hidden="true" style={{ opacity: Math.min(1, Math.max(0, -by / ENOUGH)) }}>{t.deck.no}</span>
        {/* The whole card opens the book: the link stretches over it. */}
        <Link className="deck-open" {...more(work.id)} aria-label={t.suggestion.open(edition.title)} draggable={false}>
          {/* The cover takes whatever height the words leave. */}
          <span className="art"><Cover edition={edition} author={work.author} /></span>
        </Link>
        <div className="deck-name">
          <h2 lang={edition.language}>{edition.title}</h2>
          <Versions editions={versions} shown={edition} show={(id) => setShown((s) => ({ ...s, [work.id]: id }))} />
        </div>
        {work.dna ? <DnaLine dna={work.dna} plot={plotIn(work, locale)} /> : work.plot && <p className="plot" lang={plotIn(work, locale)!.language}>{plotIn(work, locale)!.text}</p>}
      </article>
    );
  };

  const done = last && works.has(last.item.workId) ? last : null;
  const count = items.filter((i) => i.decided).length;
  if (!total) return null;
  return (
    <section className="deck" aria-label={t.deck.title(name)}>
      <div role="status" className="deck-notice">
        {done && !done.why && !asking && (
          <div className="notice">
            <span><strong>{find(done.item).edition.title}</strong> · {done.text}</span>
            <button onClick={undo}>{t.discover.undo}</button>
          </div>
        )}
      </div>
      <header className="deck-top"><h1>{t.nav.discover}</h1>{corner}</header>
      <div className="deck-stack">
        <span className="sr-only">{t.deck.progress(count, total)}</span>
        {/* The next card is drawn first, so it lies underneath. */}
        {next && card(next, false)}
        {current ? card(current, true) : (
          <div className="deck-end">
            <Check size={36} aria-hidden="true" />
            <h2>{t.deck.done}</h2>
            <p className="muted">{t.deck.tomorrow}</p>
            <button onClick={onMore}>{t.deck.more}</button>
          </div>
        )}
      </div>
      {current && (
        <div className="deck-buttons card-answers">
          <button onClick={refuse}><X size={22} aria-hidden="true" />{t.deck.no}</button>
          <button onClick={ask}><Check size={22} aria-hidden="true" />{t.discover.known}</button>
          <button className="primary" onClick={want}><Bookmark size={22} aria-hidden="true" />{t.discover.save}</button>
        </div>
      )}
      {asking && <Question {...question(find(current).edition)} about={find(current).edition.title} cancel={t.form.cancel} onCancel={() => setAsking(null)} />}
      {/* It is already discarded: closing the question only means not telling us why. */}
      {done?.why && (
        <Question title={t.discover.whyNot} about={find(done.item).edition.title} cancel={t.phone.close} onCancel={() => setLast({ ...done, why: false })}
          options={[...whyNot(find(done.item)), "other" as const].map((r) => [r, t.discover.dismissReasons[r], () => because(r)])} />
      )}
      {current && !leaving && opened({ want, no: refuse, known: ask }, find(current).edition.id)}
      <ErrorNote error={error} />
    </section>
  );
}

/** Reasons that can teach us something about this book. */
export const whyNot = ({ work, edition }: { work: Work; edition: Edition }): DismissReason[] => [
  ...(work.dna?.topics.length ? ["topic" as const] : []), "tooEasy", "tooHard", edition.language === "es" ? "languageEs" : "languageEn",
];
