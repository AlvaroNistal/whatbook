import { useCallback, useEffect, useRef, useState } from "react";
import { Bookmark, Check, X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ageOf, primaryEdition, RATINGS,
  type Child, type DismissReason, type Edition, type Feedback, type FeedbackPatch, type Rating, type Reason, type Recommendation, type Section, type Work,
} from "@whatbook/shared";
import { api, ApiError } from "../api";
import { Cover } from "../components/Cover";
import { ErrorNote } from "../components/ErrorNote";
import { useI18n } from "../i18n";

interface Data {
  children: Child[];
  works: Work[];
  feedback: Feedback[];
  sections: Section[];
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
  const [notice, setNotice] = useState<{ text: string; undo: () => Promise<unknown> } | null>(null);

  const latest = useRef(0);
  const load = useCallback(async () => {
    // Only the last request counts: an earlier child's answer may arrive later.
    const mine = ++latest.current;
    try {
      const [children, works, feedback] = await Promise.all([api.listChildren(), api.listWorks(""), api.listFeedback()]);
      const childId = wanted === "juntos" && children.length > 1 ? null : (children.find((c) => c.id === wanted) ?? children[0])?.id;
      const sections = childId === undefined ? [] : await api.feed(childId);
      if (mine !== latest.current) return;
      setData({ children, works, feedback, sections, childId: childId ?? null });
      setError(null);
    } catch (err) {
      if (mine === latest.current) setError(err instanceof ApiError ? err : new ApiError("server"));
    }
  }, [wanted]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [notice]);

  const errorLine = error && <ErrorNote error={error} />;
  if (!data) return errorLine || <p className="muted">{t.loading}</p>;
  const { children, works, feedback, sections, childId } = data;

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
      const reasons = ["topic", "tooEasy", "tooHard", edition.language === "es" ? "languageEs" : "languageEn", "other"] as const;
      // A book with no topics gives us nothing to learn from that answer.
      const useful = reasons.filter((r) => r !== "topic" || workById.get(workId)!.dna?.topics.length);
      return { title: t.discover.whyNot, options: useful.map((r) => [t.discover.dismissReasons[r], () => dismiss(workId, r)]) };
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
              <button onClick={() => mark(id, patch)}>{label}</button>
            </li>
          ))}
        </ul>
      </>
    );

  return (
    <>
      <h1>{t.discover.title}</h1>
      <div className="chips" role="group" aria-label={t.discover.for}>
        {children.map((c) => (
          <button key={c.id} aria-pressed={childId === c.id} onClick={() => setParams({ para: c.id })}>{c.nickname}</button>
        ))}
        {children.length > 1 && (
          <button aria-pressed={childId === null} onClick={() => setParams({ para: "juntos" })}>{t.discover.together}</button>
        )}
      </div>
      {saved.length > 0 && (
        <button className="wanted" onClick={() => document.getElementById("wanted")?.scrollIntoView()}>
          <Bookmark size={16} aria-hidden="true" /> {t.discover.savedList} ({saved.length})
        </button>
      )}
      <p className="muted">{t.sample}</p>
      {errorLine}
      {sections.length === 0 && (
        <p className="empty">{childId && ageOf(children.find((c) => c.id === childId)!) > 8 ? t.discover.tooOld : t.discover.empty}</p>
      )}
      {sections.map((section) => (
        <section key={section.key}>
          <h2>{t.discover.sections[section.key]}</h2>
          <ul className="recs">{section.items.map(card)}</ul>
        </section>
      ))}
      {shelf(t.discover.savedList, saved, t.discover.unsave, { saved: false })}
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

/** A question answered with one tap, shown in place of a card's buttons. */
function Question(props: { title: string; options: [string, () => void][]; cancel: string; onCancel: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // The button they pressed is gone, so the question takes the focus.
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div className="question" role="group" aria-label={props.title} tabIndex={-1} ref={ref}>
      <strong>{props.title}</strong>
      <button className="close" aria-label={props.cancel} onClick={props.onCancel}>
        <X size={18} aria-hidden="true" />
      </button>
      <div className="chips">
        {props.options.map(([label, choose]) => <button key={label} onClick={choose}>{label}</button>)}
      </div>
    </div>
  );
}
