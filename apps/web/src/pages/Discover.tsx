import { useCallback, useEffect, useRef, useState } from "react";
import { Bookmark, Check, X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ageOf, primaryEdition, RATINGS,
  type Child, type DeckItem, type DismissReason, type Edition, type Feedback, type FeedbackPatch, type Rating, type Reason, type Recommendation, type Section, type Work,
} from "@whatbook/shared";
import { api, ApiError } from "../api";
import { Cover } from "../components/Cover";
import { Deck, whyNot } from "../components/Deck";
import { ErrorNote } from "../components/ErrorNote";
import { GiftList } from "../components/GiftList";
import { LibraryLink } from "../components/LibraryLink";
import { Question } from "../components/Question";
import { useI18n } from "../i18n";

interface Data {
  children: Child[];
  works: Work[];
  feedback: Feedback[];
  sections: Section[];
  /** Today's books; none when looking for everyone at once. */
  deck: DeckItem[];
  /** The child these sections are for; null means all of them together. */
  childId: string | null;
}

export function Discover() {
  const { t, locale } = useI18n();
  const [params, setParams] = useSearchParams();
  const wanted = params.get("para");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  /** The card showing a quick question instead of its buttons. "owned" is the answer to the first one. */
  const [asking, setAsking] = useState<{ workId: string; step: "whyNot" | "have" | "opinion"; owned?: boolean } | null>(null);
  /** The long list stays folded: the day's five come first. In the address, so that coming back from a book finds it open. */
  const all = params.has("todo");
  const showAll = (on: boolean) => setParams({ ...(wanted ? { para: wanted } : {}), ...(on ? { todo: "1" } : {}) }, { replace: true, preventScrollReset: true });
  const [notice, setNotice] = useState<{ text: string; undo: () => Promise<unknown> } | null>(null);

  const latest = useRef(0);
  const load = useCallback(async () => {
    // Only the last request counts: an earlier child's answer may arrive later.
    const mine = ++latest.current;
    try {
      const [children, works, feedback] = await Promise.all([api.listChildren(), api.listWorks(""), api.listFeedback()]);
      const childId = wanted === "juntos" && children.length > 1 ? null : (children.find((c) => c.id === wanted) ?? children[0])?.id;
      const [sections, deck] = await Promise.all([childId === undefined ? [] : api.feed(childId), childId ? api.today(childId) : []]);
      if (mine !== latest.current) return;
      // A book added or deleted from another phone in between may be missing from one of the answers.
      const known = new Set(works.map((w) => w.id));
      const whole = (r: Recommendation) => known.has(r.workId) && r.because.every((b) => b.reasons.every((x) => x.kind !== "like" || known.has(x.workId)));
      setData({
        children, works, feedback, childId: childId ?? null, deck: deck.filter(whole),
        sections: sections.map((s) => ({ ...s, items: s.items.filter(whole) })).filter((s) => s.items.length),
      });
      setError(null);
    } catch (err) {
      if (mine === latest.current) setError(err instanceof ApiError ? err : new ApiError("server"));
    }
  }, [wanted]);

  useEffect(() => {
    load();
    // Phones keep pages open for days, and there are new books every morning.
    const back = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [notice]);

  const errorLine = error && <ErrorNote error={error} />;
  if (!data) return errorLine || <p className="muted">{t.loading}</p>;
  const { children, works, feedback, sections, deck, childId } = data;

  if (!children.length) {
    return (
      <section className="soon">
        <h1>{t.discover.title}</h1>
        <p>{t.discover.noChildren}</p>
        <Link className="button primary" to="/familia/nuevo">{t.discover.createProfile}</Link>
      </section>
    );
  }

  const workById = new Map(works.map((w) => [w.id, w]));
  const titleOf = (id: string) => primaryEdition(workById.get(id)!).title;
  const list = (items: string[]) => new Intl.ListFormat(locale).format(items.map((i) => i.toLocaleLowerCase(locale)));
  const nameOf = (id: string) => children.find((c) => c.id === id)!.nickname;
  const here = { from: `/?${params}` };
  const targets = childId ? [childId] : children.map((c) => c.id);

  function sentence(reason: Reason, name: string): string {
    switch (reason.kind) {
      case "interest": return t.reasons.interest(name, list(reason.topics.map((v) => t.topics[v])));
      case "style": return t.reasons.style(name, list(reason.traits.map((v) => t.traits[v])));
      case "author": return t.reasons.author(name, reason.author);
      case "easyStart": return t.reasons.easyStart(t.bookLanguage[reason.language]);
      case "known": return t.reasons.known(name);
      case "age": return t.reasons.age(name);
      case "fresh": return t.reasons.fresh(list(reason.topics.map((v) => t.topics[v])));
      case "like":
        return t.reasons.like(titleOf(reason.workId), list([
          ...reason.topics.map((v) => t.topics[v]),
          ...reason.themes.map((v) => t.themes[v]),
          ...reason.traits.map((v) => t.traits[v]),
        ]));
    }
  }

  /** The headline version of a reason: two traits at most. */
  function shortReason(reason: Reason): string {
    const two = (items: string[]) => list(items.slice(0, 2));
    switch (reason.kind) {
      case "interest": return t.shortReasons.interest(two(reason.topics.map((v) => t.topics[v])));
      case "style": return t.shortReasons.style(two(reason.traits.map((v) => t.traits[v])));
      case "author": return t.shortReasons.author(reason.author);
      case "easyStart": return t.shortReasons.easyStart(t.bookLanguage[reason.language]);
      case "known": return t.shortReasons.known;
      case "age": return t.shortReasons.age;
      case "fresh": return t.shortReasons.fresh(two(reason.topics.map((v) => t.topics[v])));
      case "like":
        return t.shortReasons.like(titleOf(reason.workId), two([
          ...reason.themes.map((v) => t.themes[v]),
          ...reason.topics.map((v) => t.topics[v]),
          ...reason.traits.map((v) => t.traits[v]),
        ]));
    }
  }

  async function act(action: () => Promise<unknown>) {
    try {
      await action();
      await load();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
      return false;
    }
  }
  const mark = (workId: string, patch: FeedbackPatch) =>
    act(() => setAll(workId, patch));

  /** Applies an answer from a card and offers to undo it. */
  async function answer(action: () => Promise<unknown>, text: string, undo: () => Promise<unknown>) {
    setAsking(null);
    if (await act(action)) setNotice({ text, undo });
  }
  const setAll = (workId: string, patch: FeedbackPatch) =>
    Promise.all(targets.map((id) => api.setFeedback(id, workId, patch)));
  const dismiss = (workId: string, dismissReason: DismissReason) =>
    answer(
      () => setAll(workId, { dismissed: true, dismissReason }),
      t.discover.learned[dismissReason],
      () => setAll(workId, { dismissed: false }),
    );
  /** Records owning and an opinion together, so neither answer hides the card before the other. */
  const know = (edition: Edition, owned: boolean, rating: Rating | null) => {
    const own = (value: boolean) => api.updateEdition(edition.workId, edition.id, { ...edition, owned: value });
    const newlyOwned = owned && !edition.owned;
    return answer(
      async () => {
        if (newlyOwned) await own(true);
        if (rating) await setAll(edition.workId, { rating });
      },
      rating && childId ? t.discover.noted(nameOf(childId), t.ratings[rating]) : t.discover.addedHome,
      async () => {
        if (newlyOwned) await own(false);
        if (rating) await setAll(edition.workId, { rating: null });
      },
    );
  };

  const marked = (key: "saved" | "dismissed") => [
    ...new Set(feedback.filter((f) => targets.includes(f.childId) && f[key] && workById.has(f.workId)).map((f) => f.workId)),
  ];
  const reasonFor = (workId: string) => feedback.find((f) => f.workId === workId && f.dismissed && targets.includes(f.childId))?.dismissReason;
  // Once it is at home, it is no longer on the list of books to get.
  const saved = marked("saved").filter((id) => !workById.get(id)!.editions.some((e) => e.owned));
  const dismissed = marked("dismissed");

  function question(edition: Edition): { title: string; options: [string, () => void][] } {
    const { workId, step, owned = false } = asking!;
    if (step === "whyNot") {
      const reasons: DismissReason[] = [...whyNot({ work: workById.get(workId)!, edition }), "other"];
      return { title: t.discover.whyNot, options: reasons.map((r) => [t.discover.dismissReasons[r], () => dismiss(workId, r)]) };
    }
    if (step === "have") {
      // An opinion belongs to one child, so the shared view only records owning.
      if (!childId) return { title: t.discover.haveIt, options: [[t.discover.yesHome, () => know(edition, true, null)]] };
      const next = (value: boolean) => () => setAsking({ workId, step: "opinion", owned: value });
      return { title: t.discover.haveIt, options: [[t.discover.yesHome, next(true)], [t.discover.notHome, next(false)]] };
    }
    const options: [string, () => void][] = RATINGS.map((r) => [t.ratings[r], () => know(edition, owned, r)]);
    if (owned && !edition.owned) options.push([t.discover.unread, () => know(edition, true, null)]);
    return { title: t.discover.opinion(nameOf(childId!)), options };
  }

  function card(item: Recommendation) {
    const work = workById.get(item.workId)!;
    const edition = work.editions.find((e) => e.id === item.editionId);
    if (!edition) return null;
    const other = work.editions.find((e) => e.owned && e.language !== edition.language);
    return (
      <li key={work.id} className="card rec">
        <Link to={`/biblioteca/${work.id}`} state={here} className="rec-cover" tabIndex={-1} aria-hidden="true">
          <Cover edition={edition} author={work.author} />
        </Link>
        <div className="rec-body">
          {/* Only the two ends of the scale are worth a label. */}
          {item.label !== "explore" && <span className={`label ${item.label}`}>{t.discover.labels[item.label]}</span>}
          <h3><Link to={`/biblioteca/${work.id}`} state={here} lang={edition.language}>{edition.title}</Link></h3>
          <p className="muted">
            {[work.author, t.bookLanguage[edition.language]].filter(Boolean).join(" · ")}
            {(edition.owned || other) && (
              <><br />{edition.owned ? t.discover.atHome : t.discover.otherOwned(t.bookLanguage[other!.language])}</>
            )}
          </p>
          {item.because.map((b) => (
            <p key={b.childId} className="why">
              {item.because.length > 1 && <strong>{nameOf(b.childId)}: </strong>}
              {shortReason(b.reasons[0])}
            </p>
          ))}
          {item.because.some((b) => b.reasons.length > 1) && (
            <details>
              <summary>{t.discover.why}</summary>
              {item.because.map((b) => b.reasons.map((r) => <p key={b.childId + r.kind}>{sentence(r, nameOf(b.childId))}</p>))}
            </details>
          )}
        </div>
        {asking?.workId === work.id ? (
          <Question key={asking.step} {...question(edition)} cancel={t.form.cancel} onCancel={() => setAsking(null)} />
        ) : (
          <div className="actions">
            <button onClick={() => answer(
              () => setAll(work.id, { saved: true }),
              t.discover.savedNotice,
              () => setAll(work.id, { saved: false }),
            )}>
              <Bookmark size={16} aria-hidden="true" /> {t.discover.save}
            </button>
            <button onClick={() => setAsking({ workId: work.id, step: "whyNot" })}>
              <X size={16} aria-hidden="true" /> {t.discover.dismiss}
            </button>
            {(childId || !edition.owned) && (
              <button onClick={() => setAsking({ workId: work.id, step: edition.owned ? "opinion" : "have", owned: edition.owned })}>
                <Check size={16} aria-hidden="true" /> {t.discover.known}
              </button>
            )}
          </div>
        )}
      </li>
    );
  }

  const shelf = (heading: string, ids: string[], label: string, patch: FeedbackPatch) =>
    ids.length > 0 && (
      <>
        <h2 id={patch.saved === false ? "wanted" : undefined}>{heading}</h2>
        <ul className="list">
          {ids.map((id) => (
            <li key={id}>
              <span>
                <Link to={`/biblioteca/${id}`} state={here}>{titleOf(id)}</Link>
                {patch.dismissed === false && reasonFor(id) && <span className="muted"> · {t.discover.dismissReasons[reasonFor(id)!]}</span>}
              </span>
              <span className="row-actions">
                {patch.saved === false && <LibraryLink work={workById.get(id)!} short />}
                <button onClick={() => mark(id, patch)}>{label}</button>
              </span>
            </li>
          ))}
        </ul>
      </>
    );

  return (
    <>
      {!childId && <h1>{t.discover.title}</h1>}
      <div className="chips slide who" role="group" aria-label={t.discover.for}>
        {children.map((c) => (
          <button key={c.id} aria-pressed={childId === c.id} onClick={() => setParams({ para: c.id })}><i aria-hidden="true">{c.nickname[0].toUpperCase()}</i>{c.nickname}</button>
        ))}
        {children.length > 1 && (
          <button aria-pressed={childId === null} onClick={() => setParams({ para: "juntos" })}>{t.discover.together}</button>
        )}
      </div>
      {errorLine}
      {childId && (
        <Deck key={childId} childId={childId} name={nameOf(childId)} works={workById} from={here.from} onChange={load}
          // The day's books and the list of works arrive separately, and one may have just been deleted.
          items={deck.filter((d) => workById.get(d.workId)?.editions.some((e) => e.id === d.editionId))}
          reason={(item) => shortReason(item.because[0].reasons[0])}
          onMore={() => showAll(true)} />
      )}
      {saved.length > 0 && (
        <button className="wanted" onClick={() => document.getElementById("wanted")?.scrollIntoView()}>
          <Bookmark size={16} aria-hidden="true" /> {t.discover.savedList} ({saved.length})
        </button>
      )}
      {deck.length > 0 && sections.length > 0 && (
        <button className="more" aria-expanded={all} onClick={() => showAll(!all)}>{all ? t.deck.less : t.deck.more}</button>
      )}
      {sections.length === 0 && (
        <p className="empty">{childId && ageOf(children.find((c) => c.id === childId)!) > 8 ? t.discover.tooOld : t.discover.empty}</p>
      )}
      {(all || !deck.length) && sections.map((section) => (
        <section key={section.key}>
          <h2>{t.discover.sections[section.key]}</h2>
          <ul className="recs">{section.items.map(card)}</ul>
        </section>
      ))}
      {shelf(t.discover.savedList, saved, t.discover.unsave, { saved: false })}
      {childId && <GiftList key={`gift-${childId}`} childId={childId} name={nameOf(childId)} empty={!saved.length} />}
      <p className="muted small">{t.sample}</p>
      {shelf(t.discover.dismissedList, dismissed, t.discover.restore, { dismissed: false })}
      {notice && (
        <div className="notice" role="status">
          {notice.text}
          <button onClick={() => {
            setNotice(null);
            act(notice.undo);
          }}>{t.discover.undo}</button>
        </div>
      )}
    </>
  );
}
