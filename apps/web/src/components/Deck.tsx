import { useRef, useState, type PointerEvent } from "react";
import { Bookmark, Check, Undo2, X } from "lucide-react";
import { Link } from "react-router-dom";
import { RATINGS, type DeckItem, type DismissReason, type Edition, type Rating, type Recommendation, type Work } from "@whatbook/shared";
import { api, ApiError } from "../api";
import { useI18n } from "../i18n";
import { Cover } from "./Cover";
import { DnaLine } from "./DnaLine";
import { ErrorNote } from "./ErrorNote";
import { Question } from "./Question";

type Way = "want" | "no" | "known";
interface Decision {
  item: DeckItem;
  way: Way;
  text: string;
  undo: () => Promise<unknown>;
}
/** How far a card must travel to count, in pixels, and how far before we believe it is a swipe at all. */
const ENOUGH = 80;
const STARTED = 8;
const FLY_MS = 220;

/** Today's five books, one at a time: swipe, or use the buttons. */
export function Deck({ childId, name, items, works, from, reason, onChange, onMore }: {
  childId: string;
  name: string;
  items: DeckItem[];
  works: Map<string, Work>;
  from: string;
  reason: (item: Recommendation) => string;
  /** Something was saved, so the rest of the page is out of date. */
  onChange: () => void;
  onMore: () => void;
}) {
  const { t } = useI18n();
  /** Decided here; the server hears about it in the background, so the next card never waits. */
  const [gone, setGone] = useState<string[]>([]);
  const [last, setLast] = useState<Decision | null>(null);
  /** Tied to its book: the page may move on to another card while a question is open. */
  const [open, setAsking] = useState<{ workId: string; step: "have" | "opinion"; owned: boolean } | null>(null);
  const [leaving, setLeaving] = useState<Way | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const start = useRef<{ x: number; id: number } | null>(null);
  const swiped = useRef(false);
  /** One at a time and in order, so that an undo can never overtake what it undoes. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const left = items.filter((i) => !i.decided && !gone.includes(i.workId));
  const [current, next] = left;
  const total = items.length;
  const asking = open?.workId === current?.workId ? open : null;

  const send = (action: () => Promise<unknown>, failed: () => void) => {
    queue.current = queue.current.then(action).then(onChange, (err) => {
      setError(err instanceof ApiError ? err : new ApiError("server"));
      failed();
    });
  };
  const back = (id: string) => setGone((g) => g.filter((x) => x !== id));

  function decide(way: Way, text: string, action: () => Promise<unknown>, undo: () => Promise<unknown>) {
    if (!current || leaving) return;
    const item = current;
    setError(null);
    setAsking(null);
    setDrag(null);
    setLeaving(way);
    setTimeout(() => {
      setGone((g) => [...g, item.workId]);
      setLeaving(null);
      setLast({ item, way, text, undo });
    }, FLY_MS);
    // A card that could not be saved comes back.
    send(action, () => setTimeout(() => {
      back(item.workId);
      setLast((l) => (l?.item === item ? null : l));
    }, FLY_MS));
  }
  const feedback = (workId: string, patch: Parameters<typeof api.setFeedback>[2]) => api.setFeedback(childId, workId, patch);
  const want = () => decide("want", t.discover.savedNotice,
    () => feedback(current.workId, { saved: true }), () => feedback(current.workId, { saved: false }));
  const refuse = () => decide("no", t.deck.dismissed,
    () => feedback(current.workId, { dismissed: true, dismissReason: "other" }), () => feedback(current.workId, { dismissed: false }));
  function know(edition: Edition, owned: boolean, rating: Rating | null) {
    const own = (value: boolean) => api.updateEdition(edition.workId, edition.id, { ...edition, owned: value });
    decide("known", rating ? t.discover.noted(name, t.ratings[rating]) : t.discover.addedHome,
      async () => {
        if (owned) await own(true);
        if (rating) await feedback(edition.workId, { rating });
      },
      async () => {
        if (owned) await own(false);
        if (rating) await feedback(edition.workId, { rating: null });
      });
  }
  function undo() {
    const decision = last!;
    setLast(null);
    back(decision.item.workId);
    send(decision.undo, () => setGone((g) => [...g, decision.item.workId]));
  }
  function because(why: DismissReason) {
    const { item } = last!;
    setLast({ ...last!, way: "known", text: t.discover.learned[why] });
    send(() => feedback(item.workId, { dismissed: true, dismissReason: why }), () => {});
  }

  const release = () => {
    start.current = null;
    setDrag(null);
  };
  const pointer = {
    onPointerDown: (e: PointerEvent) => {
      swiped.current = false;
      if (e.button === 0 && !leaving && !asking) start.current = { x: e.clientX, id: e.pointerId };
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

  function question(edition: Edition): { title: string; options: [string, () => void][] } {
    if (asking!.step === "have") {
      const then = (owned: boolean) => () => setAsking({ workId: edition.workId, step: "opinion", owned });
      return { title: t.discover.haveIt, options: [[t.discover.yesHome, then(true)], [t.discover.notHome, then(false)]] };
    }
    const options: [string, () => void][] = RATINGS.map((r) => [t.ratings[r], () => know(edition, asking!.owned, r)]);
    if (asking!.owned) options.push([t.discover.unread, () => know(edition, true, null)]);
    return { title: t.discover.opinion(name), options };
  }

  const find = (item: DeckItem) => {
    const work = works.get(item.workId)!;
    return { work, edition: work.editions.find((e) => e.id === item.editionId)! };
  };
  const card = (item: DeckItem, top: boolean) => {
    const { work, edition } = find(item);
    const by = top ? drag ?? 0 : 0;
    return (
      <article key={item.workId} className={["deck-card", top ? "front" : "behind", top && leaving ? `go-${leaving}` : "", top && drag !== null ? "dragging" : ""].join(" ")}
        // Out of reach until it is on top. This version of React only knows "inert" as plain text.
        {...(top ? {} : { inert: "" })}
        style={by ? { transform: `translateX(${by}px) rotate(${by / 22}deg)` } : undefined} {...(top ? pointer : {})}>
        <span className="stamp yes" aria-hidden="true" style={{ opacity: Math.min(1, Math.max(0, by / ENOUGH)) }}>{t.discover.save}</span>
        <span className="stamp no" aria-hidden="true" style={{ opacity: Math.min(1, Math.max(0, -by / ENOUGH)) }}>{t.deck.no}</span>
        <Link to={`/biblioteca/${work.id}`} state={{ from }} draggable={false}>
          <Cover edition={edition} author={work.author} />
          <h2 lang={edition.language}>{edition.title}</h2>
        </Link>
        <p className="muted">{[work.author, t.bookLanguage[edition.language]].filter(Boolean).join(" · ")}</p>
        <p className="why">{reason(item)}</p>
        {work.dna && <DnaLine dna={work.dna} />}
      </article>
    );
  };

  const count = items.filter((i) => gone.includes(i.workId) || i.decided).length;
  if (!total) return null;
  return (
    <section className="deck" aria-label={t.deck.title(name)}>
      <div className="deck-head">
        <h1>{t.deck.title(name)}</h1>
        <span className="deck-dots" role="img" aria-label={t.deck.progress(count, total)}>
          {items.map((i, n) => <i key={i.workId} className={n < count ? "on" : ""} />)}
        </span>
      </div>
      <div className="deck-stack">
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
      {current && (asking
        ? <Question key={asking.step} {...question(find(current).edition)} cancel={t.form.cancel} onCancel={() => setAsking(null)} />
        : (
          <div className="deck-buttons">
            <button onClick={refuse}><X size={20} aria-hidden="true" /> {t.deck.no}</button>
            <button onClick={() => !leaving && setAsking({ workId: current.workId, step: "have", owned: false })}><Check size={20} aria-hidden="true" /> {t.discover.known}</button>
            <button className="primary" onClick={want}><Bookmark size={20} aria-hidden="true" /> {t.discover.save}</button>
          </div>
        ))}
      <ErrorNote error={error} />
      <div className="deck-last" role="status">
        {last && !asking && (
          <>
            <span><strong>{find(last.item).edition.title}</strong> · {last.text}</span>
            <button onClick={undo}><Undo2 size={16} aria-hidden="true" /> {t.discover.undo}</button>
            {last.way === "no" && (
              <div className="chips">
                <span className="muted">{t.discover.whyNot}</span>
                {whyNot(find(last.item)).map((r) => <button key={r} onClick={() => because(r)}>{t.discover.dismissReasons[r]}</button>)}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** Reasons that can teach us something about this book. */
export const whyNot = ({ work, edition }: { work: Work; edition: Edition }): DismissReason[] => [
  ...(work.dna?.topics.length ? ["topic" as const] : []), "tooEasy", "tooHard", edition.language === "es" ? "languageEs" : "languageEn",
];
