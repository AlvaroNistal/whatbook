import { useEffect, useMemo, useRef, useState } from "react";
import { Ban, BookHeart, Bookmark, Check, ChevronDown, Plus, SlidersHorizontal, X, Globe } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ageOf, ANYTHING, explore, familiarBooks, fromQuery, nextWords, primaryEdition, setBook, setWord, STARTERS, toQuery,
  type Found, type Wish, type Work,
} from "@whatbook/shared";
import { TOPIC_HUES } from "@whatbook/shared/src/profile";
import { agesName, highlights, joinList, pointLines, wishName } from "@whatbook/shared/src/phrases";
import { Cover } from "../components/Cover";
import { ErrorNote } from "../components/ErrorNote";
import { AgeSheet, BooksSheet, LanguageSheet, WordsSheet, type Edit } from "../components/ExploreSheets";
import { WORD_ICONS } from "../components/icons";
import { Loading } from "../components/Loading";
import { Suggestion } from "../components/Suggestion";
import { Tile } from "../components/Tile";
import { TRAIT_ICONS } from "../components/TraitBars";
import { useAnswers } from "../components/useAnswers";
import { useFamily } from "../family";
import { useI18n } from "../i18n";
import { Flag } from "../components/Flag";

const BATCH = 12;
const NOTHING: Work[] = [];

/** Describing the book they would like by tapping words. Everything is in the address, so coming back from a book finds the same. */
export function Explore() {
  const { t, locale } = useI18n();
  const x = t.explore;
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState<"words" | "books" | "age" | "language" | null>(null);
  const summary = useRef<HTMLDivElement>(null);
  const { family, error: unreachable } = useFamily();
  const works = family?.works ?? NOTHING;
  const wanted = params.get("para");
  const readers = useMemo(() => {
    const children = family?.children ?? [];
    const one = children.find((c) => c.id === wanted) ?? children[0];
    return wanted === "juntos" ? children : one ? [one] : [];
  }, [family, wanted]);
  const together = readers.length > 1;
  const choices = useMemo(() => fromQuery((k) => params.get(k), works), [params, works]);
  /** Two quick taps must both count, though the page has not caught up with the first. */
  const latest = useRef(choices);
  useEffect(() => void (latest.current = choices), [choices]);
  const found = useMemo(() => explore(works, choices, readers, family?.feedback ?? []), [works, choices, readers, family]);
  const { error, want, unwant, refuse, know, canTell, question, notice } = useAnswers(readers);

  if (!family) return unreachable ? <ErrorNote error={unreachable} /> : <Loading />;
  if (!readers.length) {
    return (
      <section className="soon">
        <h1>{t.nav.explore}</h1>
        <p>{t.discover.noChildren}</p>
        <Link className="button primary" to="/familia/nuevo">{t.discover.createProfile}</Link>
      </section>
    );
  }

  const byId = new Map(works.map((w) => [w.id, w]));
  const titleOf = (id: string) => primaryEdition(byId.get(id)!, locale).title;
  const own = readers.map((c) => ageOf(c));
  const whose = wanted ? { para: wanted } : undefined;
  const change = (edit: Edit) => {
    latest.current = edit(latest.current);
    setParams({ ...whose, ...toQuery(latest.current) }, { replace: true, preventScrollReset: true });
  };
  /** What was tapped has gone from the page: the focus stays with the choices. */
  const tap = (edit: Edit) => {
    change(edit);
    summary.current?.focus({ preventScroll: true });
  };
  const close = () => {
    setOpen(null);
    // Seen from the start, the new list makes sense.
    window.scrollTo(0, 0);
  };

  const wishes: Wish[] = [...choices.yes.map((word) => ({ word, wanted: true })), ...choices.no.map((word) => ({ word, wanted: false }))];
  const books = [...choices.like.map((id) => ({ id, alike: true })), ...choices.unlike.map((id) => ({ id, alike: false }))];
  const begun = wishes.length + books.length > 0;
  const next = begun ? nextWords(found, choices) : [];
  const batches = Math.max(1, Number(params.get("mas")) || 1);
  const { exact, near } = found;

  /** One book opened up has its own place in the address, so the phone's back gesture closes it. */
  const opened = params.get("libro");
  const here = new URLSearchParams(params);
  here.delete("libro");
  const from = `/explorar?${here}`;
  const including = (key: string, value: string) => {
    const search = new URLSearchParams(here);
    search.set(key, value);
    return search;
  };
  const more = (id: string) => ({ to: { search: `?${including("libro", id)}` }, state: { opened: true } });
  const shut = () => (location.state?.opened ? navigate(-1) : setParams(here, { replace: true }));
  const isWanted = (id: string) => readers.every((c) => family.feedback.some((f) => f.childId === c.id && f.workId === id && f.saved));

  const lines = (f: Found, met: boolean) => pointLines(met ? f.hits : f.misses, met, f, t, locale, titleOf);
  const detail = (f: Found) => {
    const has = lines(f, true);
    const lacks = lines(f, false);
    const then = (action: () => void) => () => {
      shut();
      action();
    };
    const saved = isWanted(f.work.id);
    return (
      <Suggestion key={f.work.id} item={{ workId: f.work.id, editionId: f.edition.id, label: "explore", because: [] }} works={works} readers={readers} from={from} wanted={saved}
        why={begun && (
          <>
            <h3>{x.asked}</h3>
            <ul className="points asked">
              {has.map((l) => <li key={l}><Check size={19} aria-hidden="true" /><span>{l}</span></li>)}
              {lacks.map((l) => <li key={l} className="missing"><X size={19} aria-hidden="true" /><span>{l}</span></li>)}
            </ul>
          </>
        )}
        onClose={shut} onWant={then(() => (saved ? unwant : want)(f.work.id))} onRefuse={then(() => refuse(f.work, f.edition))}
        onKnow={canTell(f.edition) ? then(() => know(f.work, f.edition)) : undefined} />
    );
  };

  const card = (f: Found) => {
    const { work, edition } = f;
    const saved = isWanted(work.id);
    const other = work.editions.find((e) => e.owned && e.language !== edition.language);
    const rating = !together && family.feedback.find((i) => i.workId === work.id && i.childId === readers[0].id)?.rating;
    const state = [edition.owned ? t.discover.atHome : other && t.discover.otherOwned(t.bookLanguage[other.language]), rating && t.ratings[rating]].filter(Boolean).join(" · ");
    const alike = f.hits.filter((p) => p.kind === "book" && p.alike);
    const lacks = lines(f, false);
    return (
      <li key={work.id} className="card rec found">
        <Link {...more(work.id)} className="rec-cover" tabIndex={-1} aria-hidden="true"><Cover edition={edition} author={work.author} /></Link>
        <div className="rec-body">
          <h3><Link {...more(work.id)} lang={edition.language}>{edition.title}</Link></h3>
          <p className="muted byline">{work.author} <Flag language={edition.language} label={t.bookLanguage[edition.language]} /></p>
          {state && <p className="muted at-home">{state}</p>}
          {lacks.length > 0 && <p className="lacks">{lacks.join(" · ")}</p>}
          {pointLines(alike, true, f, t, locale, titleOf).map((l) => <p key={l} className="why">{l}</p>)}
          <ul className="minis">
            {highlights(work.dna!, choices.yes).map((trait) => {
              const Icon = TRAIT_ICONS[trait];
              return <li key={trait}><Icon size={16} aria-hidden="true" /> {t.traitWords[trait]}</li>;
            })}
          </ul>
          <button className="save" aria-pressed={saved} aria-label={`${saved ? x.saved : t.discover.save}: ${edition.title}`} onClick={() => (saved ? unwant : want)(work.id)}>
            <Bookmark size={17} fill={saved ? "currentColor" : "none"} aria-hidden="true" /> {saved ? x.saved : t.discover.save}
          </button>
        </div>
      </li>
    );
  };

  const current = opened && [...exact, ...near].find((f) => f.work.id === opened);
  const left = exact.length - batches * BATCH;
  const changed = begun || choices.ages !== null || choices.language !== null;
  const avoided = found.avoided.map((v) => (v === "scary" ? t.build.scary : t.topics[v]).toLocaleLowerCase(locale));
  return (
    <>
      <h1>{t.nav.explore}</h1>
      {family.children.length > 1 && (
        <div className="chips slide who" role="group" aria-label={t.discover.for}>
          {[...family.children.map((c) => [c.id, c.nickname]), ["juntos", t.discover.together]].map(([id, name]) => (
            <button key={id} aria-pressed={id === "juntos" ? together : !together && readers[0].id === id} onClick={() => setParams({ para: id, ...toQuery(choices) }, { replace: true, preventScrollReset: true })}>
              {id !== "juntos" && <i aria-hidden="true">{name[0].toUpperCase()}</i>}{name}
            </button>
          ))}
        </div>
      )}
      <ErrorNote error={error ?? unreachable} />
      <div className="chosen-words" role="group" aria-label={x.chosen} tabIndex={-1} ref={summary}>
        <button aria-haspopup="dialog" onClick={() => setOpen("age")}>{agesName(choices.ages ?? own, t, locale)} <ChevronDown size={16} aria-hidden="true" /></button>
        <button aria-haspopup="dialog" aria-label={choices.language ? t.bookLanguage[choices.language] : x.anyLanguage} onClick={() => setOpen("language")}>{choices.language ? <Flag language={choices.language} label={t.bookLanguage[choices.language]} /> : <Globe size={18} aria-hidden="true" />} <ChevronDown size={16} aria-hidden="true" /></button>
        {wishes.map((w) => (
          <button key={w.word} className={w.wanted ? "yes" : "not"} aria-label={x.remove(wishName(w, t))} onClick={() => tap((c) => setWord(c, w.word, null))}>
            {!w.wanted && <Ban size={15} aria-hidden="true" />}<span>{wishName(w, t)}</span> <X size={16} aria-hidden="true" />
          </button>
        ))}
        {books.map(({ id, alike }) => {
          const name = (alike ? x.likeBook : x.unlikeBook)(titleOf(id));
          return (
            <button key={id} className={alike ? "yes" : "not"} aria-label={x.remove(name)} onClick={() => tap((c) => setBook(c, id, null))}>
              {!alike && <Ban size={15} aria-hidden="true" />}<span>{name}</span> <X size={16} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {!begun ? (
        <div className="tiles start" role="group" aria-label={x.start}>
          {STARTERS.map((w, i) => (
            <Tile key={w.word} on={false} icon={WORD_ICONS[w.word]} hue={TOPIC_HUES[w.word as keyof typeof TOPIC_HUES] ?? (i * 77 + 20) % 360} onClick={() => tap((c) => setWord(c, w.word, w.wanted))}>{wishName(w, t)}</Tile>
          ))}
        </div>
      ) : next.length > 0 && (
        <div className="chips slide next" role="group" aria-label={x.next}>
          {next.map((w) => (
            <button key={w.word} onClick={() => tap((c) => setWord(c, w.word, w.wanted))}><Plus size={16} aria-hidden="true" /> {wishName(w, t)}</button>
          ))}
        </div>
      )}
      <div className="more-ways">
        <button aria-haspopup="dialog" onClick={() => setOpen("words")}><SlidersHorizontal size={18} aria-hidden="true" /> {x.words}</button>
        <button aria-haspopup="dialog" onClick={() => setOpen("books")}><BookHeart size={18} aria-hidden="true" /> {x.like}</button>
      </div>
      <div className="found-head">
        <h2 role="status">{x.count(exact.length)}</h2>
        {changed && <button className="quiet" onClick={() => tap(() => ANYTHING)}>{x.clear}</button>}
      </div>
      <ul className="recs">{exact.slice(0, batches * BATCH).map(card)}</ul>
      {left > 0 && <button className="more" onClick={() => setParams(including("mas", String(batches + 1)), { replace: true, preventScrollReset: true })}>{x.more}</button>}
      {near.length > 0 && (
        <>
          <h2 className="near">{x.near}</h2>
          <ul className="recs">{near.map(card)}</ul>
        </>
      )}
      {(found.discarded > 0 || avoided.length > 0) && (
        <p className="muted small left-out">{[found.discarded > 0 && x.discarded(found.discarded), avoided.length > 0 && x.avoided(joinList(avoided, locale))].filter(Boolean).join(" ")}</p>
      )}
      {open === "words" && <WordsSheet choices={choices} count={exact.length} onChange={change} onClose={close} />}
      {open === "books" && <BooksSheet works={works} first={familiarBooks(works, readers, family.feedback)} choices={choices} onChange={change} onClose={close} />}
      {open === "age" && <AgeSheet readers={readers} own={own} choices={choices} onChange={change} onClose={close} />}
      {open === "language" && <LanguageSheet choices={choices} onChange={change} onClose={close} />}
      {current && detail(current)}
      {question}
      {notice}
    </>
  );
}
