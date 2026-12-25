import { useEffect, useMemo, useState } from "react";
import { Bookmark, Check, ChevronRight, GalleryHorizontalEnd, List, RotateCcw, X } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ageOf, primaryEdition, RATINGS,
  type DismissReason, type Edition, type FeedbackPatch, type Rating, type Recommendation,
} from "@whatbook/shared";
import { shortReason } from "@whatbook/shared/src/phrases";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { feedFor } from "@whatbook/shared/src/store";
import { api, store } from "../api";
import { Cover } from "../components/Cover";
import { Deck, whyNot } from "../components/Deck";
import { ErrorNote } from "../components/ErrorNote";
import { IconButton } from "../components/IconButton";
import { GiftList } from "../components/GiftList";
import { LibraryLink } from "../components/LibraryLink";
import { Question, type Option } from "../components/Question";
import { Suggestion } from "../components/Suggestion";
import { Loading } from "../components/Loading";
import { useFamily } from "../family";
import { useI18n } from "../i18n";

const VIEW = "whatbook:ver";
const preferred = () => {
  try {
    return localStorage.getItem(VIEW);
  } catch {
    return null;
  }
};

export function Discover() {
  const { t, locale } = useI18n();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const wanted = params.get("para");
  const [error, setError] = useState<ApiError | null>(null);
  /** The card showing a quick question instead of its buttons. "owned" is the answer to the first one. */
  const [asking, setAsking] = useState<{ workId: string; step: "whyNot" | "have" | "opinion"; owned?: boolean } | null>(null);
  /** The day's five one at a time, or everything at once. In the address, so that coming back from a book finds the same, and remembered on this device. */
  const list = (params.get("ver") ?? preferred()) === "lista";
  const show = (view: "tarjetas" | "lista") => {
    try {
      localStorage.setItem(VIEW, view);
    } catch {
      // Private windows may refuse; the address still has it.
    }
    setParams({ ...(wanted ? { para: wanted } : {}), ver: view }, { replace: true, preventScrollReset: true });
  };
  const [notice, setNotice] = useState<{ text: string; undo: () => Promise<unknown> } | null>(null);

  const { family, error: unreachable } = useFamily({ decks: true });
  const child = family && (family.children.find((c) => c.id === wanted) ?? family.children[0]);
  /** Null for all of them together. */
  const childId = wanted === "juntos" && family && family.children.length > 1 ? null : child?.id ?? null;
  const sections = useMemo(() => (family ? feedFor(family, childId) : []), [family, childId]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [notice]);

  const shown = error ?? unreachable;
  const errorLine = shown && <ErrorNote error={shown} />;
  if (!family) return errorLine || <Loading />;
  const { children, works, feedback } = family;
  /** Null until today's books arrive. */
  const deck = childId ? store.deck(family, childId) : [];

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
  const nameOf = (id: string) => children.find((c) => c.id === id)!.nickname;
  const here = { from: `/?${params}` };
  /** One recommendation opened up has its own place in the address, so the phone's back gesture closes it. */
  const opened = params.get("libro");
  const more = (workId: string) => {
    const search = new URLSearchParams(params);
    search.set("libro", workId);
    return { to: { search: `?${search}` }, state: { opened: true } };
  };
  const close = () => {
    if (location.state?.opened) return navigate(-1);
    const rest = new URLSearchParams(params);
    rest.delete("libro");
    setParams(rest, { replace: true });
  };
  const suggestion = (item: Recommendation | undefined, answers: { want: () => void; no: () => void; known?: () => void }) => {
    if (!item?.because.length) return null;
    const then = (action: () => void) => () => {
      close();
      action();
    };
    return (
      <Suggestion key={item.workId} item={item} works={works} readers={children.filter((c) => targets.includes(c.id))} from={here.from} onClose={close}
        onWant={then(answers.want)} onRefuse={then(answers.no)} onKnow={answers.known && then(answers.known)} />
    );
  };
  const targets = childId ? [childId] : children.map((c) => c.id);

  const act = (action: () => Promise<unknown>) => {
    setError(null);
    return action().then(() => true, (err) => {
      setError(toApiError(err));
      return false;
    });
  };
  const mark = (workId: string, patch: FeedbackPatch) =>
    act(() => setAll(workId, patch));

  /** Applies an answer from a card at once and offers to undo it. If it cannot be saved, the card comes back. */
  async function answer(action: () => Promise<unknown>, text: string, undo: () => Promise<unknown>) {
    setAsking(null);
    const offer = { text, undo };
    setNotice(offer);
    if (!(await act(action))) setNotice((n) => (n === offer ? null : n));
  }
  const setAll = (workId: string, patch: FeedbackPatch) =>
    Promise.all(targets.map((id) => api.setFeedback(id, workId, patch)));
  const want = (workId: string) =>
    answer(() => setAll(workId, { saved: true }), t.discover.savedNotice, () => setAll(workId, { saved: false }));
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
      () => Promise.all([newlyOwned && own(true), rating && setAll(edition.workId, { rating })]),
      rating && childId ? t.discover.noted(nameOf(childId), t.ratings[rating]) : t.discover.addedHome,
      () => Promise.all([newlyOwned && own(false), rating && setAll(edition.workId, { rating: null })]),
    );
  };

  const marked = (key: "saved" | "dismissed") => [
    ...new Set(feedback.filter((f) => targets.includes(f.childId) && f[key] && workById.has(f.workId)).map((f) => f.workId)),
  ];
  const reasonFor = (workId: string) => feedback.find((f) => f.workId === workId && f.dismissed && targets.includes(f.childId))?.dismissReason;
  // Once it is at home, it is no longer on the list of books to get.
  const saved = marked("saved").filter((id) => !workById.get(id)!.editions.some((e) => e.owned));
  const dismissed = marked("dismissed");

  function question(edition: Edition): { title: string; options: Option[] } {
    const { workId, step, owned = false } = asking!;
    if (step === "whyNot") {
      const reasons: DismissReason[] = [...whyNot({ work: workById.get(workId)!, edition }), "other"];
      return { title: t.discover.whyNot, options: reasons.map((r) => [r, t.discover.dismissReasons[r], () => dismiss(workId, r)]) };
    }
    if (step === "have") {
      // An opinion belongs to one child, so the shared view only records owning.
      if (!childId) return { title: t.discover.haveIt, options: [["yesHome", t.discover.yesHome, () => know(edition, true, null)]] };
      const next = (value: boolean) => () => setAsking({ workId, step: "opinion", owned: value });
      return { title: t.discover.haveIt, options: [["yesHome", t.discover.yesHome, next(true)], ["notHome", t.discover.notHome, next(false)]] };
    }
    const options: Option[] = RATINGS.map((r) => [r, t.ratings[r], () => know(edition, owned, r)]);
    if (owned && !edition.owned) options.push(["unread", t.discover.unread, () => know(edition, true, null)]);
    return { title: t.discover.opinion(nameOf(childId!)), options };
  }

  function card(item: Recommendation) {
    const work = workById.get(item.workId)!;
    const edition = work.editions.find((e) => e.id === item.editionId);
    if (!edition) return null;
    const other = work.editions.find((e) => e.owned && e.language !== edition.language);
    return (
      <li key={work.id} className="card rec">
        <Link {...more(work.id)} className="rec-cover" tabIndex={-1} aria-hidden="true">
          <Cover edition={edition} author={work.author} />
        </Link>
        <div className="rec-body">
          {/* Only the two ends of the scale are worth a label. */}
          {item.label !== "explore" && <span className={`label ${item.label}`}>{t.discover.labels[item.label]}</span>}
          <h3><Link {...more(work.id)} lang={edition.language}>{edition.title}</Link></h3>
          <p className="muted">
            {[work.author, t.bookLanguage[edition.language]].filter(Boolean).join(" · ")}
            {(edition.owned || other) && (
              <><br />{edition.owned ? t.discover.atHome : t.discover.otherOwned(t.bookLanguage[other!.language])}</>
            )}
          </p>
          {item.because.map((b) => (
            <p key={b.childId} className="why">
              {item.because.length > 1 && <strong>{nameOf(b.childId)}: </strong>}
              <Link {...more(work.id)} aria-label={`${shortReason(b.reasons[0], t, locale, titleOf)}. ${t.suggestion.open(edition.title)}`}>
                {shortReason(b.reasons[0], t, locale, titleOf)}<ChevronRight size={17} aria-hidden="true" />
              </Link>
            </p>
          ))}
        </div>
        {asking?.workId === work.id ? (
          <Question key={asking.step} {...question(edition)} cancel={t.form.cancel} onCancel={() => setAsking(null)} />
        ) : (
          <div className="actions">
            <button onClick={() => setAsking({ workId: work.id, step: "whyNot" })}>
              <X size={16} aria-hidden="true" /> {t.discover.dismiss}
            </button>
            {(childId || !edition.owned) && (
              <button onClick={() => setAsking({ workId: work.id, step: edition.owned ? "opinion" : "have", owned: edition.owned })}>
                <Check size={16} aria-hidden="true" /> {t.discover.known}
              </button>
            )}
            <button onClick={() => want(work.id)}>
              <Bookmark size={16} aria-hidden="true" /> {t.discover.save}
            </button>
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
                <IconButton icon={patch.saved === false ? X : RotateCcw} label={`${label}: ${titleOf(id)}`} onClick={() => mark(id, patch)} />
              </span>
            </li>
          ))}
        </ul>
      </>
    );

  const choose = (who: string) => setParams({ para: who, ...(params.has("ver") ? { ver: params.get("ver")! } : {}) });
  /** Together, or with nothing for today, there is only the list. */
  const views = childId && (deck === null || deck.length > 0) && (
    <div className="views" role="group" aria-label={t.deck.view}>
      <button aria-pressed={!list} aria-label={t.deck.cards} title={t.deck.cards} onClick={() => show("tarjetas")}><GalleryHorizontalEnd size={20} aria-hidden="true" /></button>
      <button aria-pressed={list} aria-label={t.deck.list} title={t.deck.list} onClick={() => show("lista")}><List size={20} aria-hidden="true" /></button>
    </div>
  );
  const asList = list || !views;
  const openInList = (workId: string) => {
    const item = sections.flatMap((s) => s.items).find((i) => i.workId === workId);
    const edition = item && workById.get(workId)!.editions.find((e) => e.id === item.editionId)!;
    return suggestion(item, {
      want: () => want(workId),
      no: () => setAsking({ workId, step: "whyNot" }),
      known: childId || !edition?.owned ? () => setAsking({ workId, step: edition?.owned ? "opinion" : "have", owned: edition?.owned }) : undefined,
    });
  };

  return (
    <>
      {!childId && <h1>{t.discover.title}</h1>}
      <div className="chips slide who" role="group" aria-label={t.discover.for}>
        {children.map((c) => (
          <button key={c.id} aria-pressed={childId === c.id} onClick={() => choose(c.id)}><i aria-hidden="true">{c.nickname[0].toUpperCase()}</i>{c.nickname}</button>
        ))}
        {children.length > 1 && (
          <button aria-pressed={childId === null} onClick={() => choose("juntos")}>{t.discover.together}</button>
        )}
      </div>
      {errorLine}
      {childId && asList && <div className="deck-head"><h1>{t.deck.listTitle(nameOf(childId))}</h1>{views}</div>}
      {!asList && !deck && !unreachable && <Loading />}
      {childId && deck && !asList && (
        <Deck key={childId} childId={childId} name={nameOf(childId)} works={workById} items={deck}
          reason={(item) => shortReason(item.because[0].reasons[0], t, locale, titleOf)}
          views={views} onMore={() => show("lista")} more={more}
          opened={(answers) => opened && suggestion(deck.find((i) => i.workId === opened && !i.decided && i === deck.find((d) => !d.decided)), answers)} />
      )}
      {saved.length > 0 && (
        <button className="wanted" onClick={() => document.getElementById("wanted")?.scrollIntoView()}>
          <Bookmark size={16} aria-hidden="true" /> {t.discover.savedList} ({saved.length})
        </button>
      )}
      {sections.length === 0 && (
        <p className="empty">{childId && ageOf(children.find((c) => c.id === childId)!) > 8 ? t.discover.tooOld : t.discover.empty}</p>
      )}
      {(asList || (!deck && unreachable)) && sections.map((section) => (
        <section key={section.key}>
          <h2>{t.discover.sections[section.key]}</h2>
          <ul className="recs">{section.items.map(card)}</ul>
        </section>
      ))}
      {asList && opened && openInList(opened)}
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
