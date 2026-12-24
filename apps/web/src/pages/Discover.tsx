import { useCallback, useEffect, useState } from "react";
import { Bookmark, X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  primaryEdition, RATINGS,
  type Child, type Feedback, type FeedbackPatch, type Rating, type Reason, type Recommendation, type Section, type Work,
} from "@whatbook/shared";
import { api, ApiError } from "../api";
import { Cover } from "../components/Cover";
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

  const load = useCallback(async () => {
    try {
      const [children, works, feedback] = await Promise.all([api.listChildren(), api.listWorks(""), api.listFeedback()]);
      const childId = wanted === "juntos" && children.length > 1 ? null : (children.find((c) => c.id === wanted) ?? children[0])?.id;
      const sections = childId === undefined ? [] : await api.feed(childId);
      setData({ children, works, feedback, sections, childId: childId ?? null });
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
    }
  }, [wanted]);

  useEffect(() => {
    load();
  }, [load]);

  const errorLine = error && <p className="error" role="alert">{t.errors[error.code]}</p>;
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
  const targets = childId ? [childId] : children.map((c) => c.id);

  function sentence(reason: Reason, name: string): string {
    switch (reason.kind) {
      case "interest": return t.reasons.interest(name, list(reason.topics.map((v) => t.topics[v])));
      case "style": return t.reasons.style(name, list(reason.traits.map((v) => t.traits[v])));
      case "author": return t.reasons.author(name, reason.author);
      case "easyStart": return t.reasons.easyStart(t.bookLanguage[reason.language]);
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
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
    }
  }
  const mark = (workId: string, patch: FeedbackPatch) =>
    act(() => Promise.all(targets.map((id) => api.setFeedback(id, workId, patch))));

  const marked = (key: "saved" | "dismissed") => [
    ...new Set(feedback.filter((f) => targets.includes(f.childId) && f[key] && workById.has(f.workId)).map((f) => f.workId)),
  ];
  const saved = marked("saved");
  const dismissed = marked("dismissed");

  function card(item: Recommendation) {
    const work = workById.get(item.workId)!;
    const edition = work.editions.find((e) => e.id === item.editionId);
    if (!edition) return null;
    const other = work.editions.find((e) => e.owned && e.language !== edition.language);
    const isSaved = saved.includes(work.id);
    return (
      <li key={work.id} className="card rec">
        <Link to={`/biblioteca/${work.id}`} className="rec-cover" tabIndex={-1} aria-hidden="true">
          <Cover edition={edition} author={work.author} />
        </Link>
        <div className="rec-body">
          <span className={`label ${item.label}`}>{t.discover.labels[item.label]}</span>
          <h3><Link to={`/biblioteca/${work.id}`} lang={edition.language}>{edition.title}</Link></h3>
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
          <div className="actions">
            <button className="icon" aria-pressed={isSaved} aria-label={`${t.discover.save}: ${edition.title}`} title={t.discover.save}
              onClick={() => mark(work.id, { saved: !isSaved })}>
              <Bookmark size={18} fill={isSaved ? "currentColor" : "none"} aria-hidden="true" />
            </button>
            <button className="icon" aria-label={`${t.discover.dismiss}: ${edition.title}`} title={t.discover.dismiss}
              onClick={() => mark(work.id, { dismissed: true })}>
              <X size={18} aria-hidden="true" />
            </button>
            {(childId || !edition.owned) && (
              <select aria-label={`${t.discover.known}: ${edition.title}`} value=""
                onChange={(e) =>
                  e.target.value === "own"
                    ? act(() => api.updateEdition(work.id, edition.id, { ...edition, owned: true }))
                    : mark(work.id, { rating: e.target.value as Rating })
                }>
                <option value="" disabled>{t.discover.known}</option>
                {!edition.owned && <option value="own">{t.discover.own}</option>}
                {childId && RATINGS.map((r) => <option key={r} value={r}>{t.ratings[r]}</option>)}
              </select>
            )}
          </div>
        </div>
      </li>
    );
  }

  const shelf = (heading: string, ids: string[], label: string, patch: FeedbackPatch) =>
    ids.length > 0 && (
      <>
        <h2>{heading}</h2>
        <ul className="list">
          {ids.map((id) => (
            <li key={id}>
              <Link to={`/biblioteca/${id}`}>{titleOf(id)}</Link>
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
      <p className="muted">{t.sample}</p>
      {errorLine}
      {sections.length === 0 && <p className="empty">{t.discover.empty}</p>}
      {sections.map((section) => (
        <section key={section.key}>
          <h2>{t.discover.sections[section.key]}</h2>
          <ul className="recs">{section.items.map(card)}</ul>
        </section>
      ))}
      {shelf(t.discover.savedList, saved, t.discover.unsave, { saved: false })}
      {shelf(t.discover.dismissedList, dismissed, t.discover.restore, { dismissed: false })}
    </>
  );
}
