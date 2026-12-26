import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Bookmark, Check, ChevronRight, X } from "lucide-react";
import { Link } from "react-router-dom";
import { cautions, plotIn, primaryEdition, similarAtHome, type Child, type Recommendation, type Work } from "@whatbook/shared";
import { AMAZON_TAG, aiNote, cautionText, dnaSentence, fullReason } from "@whatbook/shared/src/phrases";
import { useI18n } from "../i18n";
import { AmazonLink, AmazonNotice } from "./AmazonLink";
import { Cover } from "./Cover";
import { REASON_ICONS } from "./icons";
import { IconButton } from "./IconButton";
import { LibraryLink } from "./LibraryLink";
import { ReadAloud } from "./ReadAloud";
import { Traits } from "./Traits";
import { Flag } from "./Flag";

/** One recommendation opened up: why, what to know first, what it is like, and the same three answers. */
export function Suggestion({ item, works, readers, from, why, wanted = false, onClose, onWant, onRefuse, onKnow }: {
  item: Recommendation;
  works: Work[];
  /** Who it is for. */
  readers: Child[];
  from: string;
  /** In place of the reasons, when it was looked for rather than recommended. */
  why?: ReactNode;
  /** Already on their list: the main button takes it off. */
  wanted?: boolean;
  onClose: () => void;
  onWant: () => void;
  onRefuse: () => void;
  /** Missing when there is nothing to tell: together, a book already at home. */
  onKnow?: () => void;
}) {
  const { t, locale } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    // Closing it, and not only taking it away, gives the focus back to what opened it.
    return () => dialog.close();
  }, []);

  const work = works.find((w) => w.id === item.workId)!;
  const edition = work.editions.find((e) => e.id === item.editionId)!;
  const other = work.editions.find((e) => e.owned && e.language !== edition.language);
  const nameOf = (id: string) => readers.find((c) => c.id === id)!.nickname;
  const titleOf = (id: string) => primaryEdition(works.find((w) => w.id === id)!).title;
  const warnings = cautions(readers, work, edition);
  const similar = similarAtHome(work, works);
  const plot = plotIn(work, locale);
  const note = aiNote(work, t);
  /** Closed first, so that a question asked by the answer can take the focus afterwards. */
  const answer = (then: () => void) => () => {
    ref.current!.close();
    then();
  };

  return (
    <dialog className="sheet" ref={ref} aria-label={edition.title} onCancel={(e) => { e.preventDefault(); onClose(); }}
      // Only the dimmed page around it belongs to the dialog itself.
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-body">
        <div className="sheet-head">
          <Cover edition={edition} author={work.author} />
          <div>
            <h2 lang={edition.language}>{edition.title}</h2>
            <p className="muted byline">{work.author} <Flag language={edition.language} label={t.bookLanguage[edition.language]} /></p>
            {(work.ageMin !== null || work.ageMax !== null) && <p className="muted">{t.book.ages(work.ageMin, work.ageMax)}</p>}
            {(edition.owned || other) && <p className="muted">{edition.owned ? t.discover.atHome : t.discover.otherOwned(t.bookLanguage[other!.language])}</p>}
          </div>
          <IconButton icon={X} label={t.phone.close} onClick={onClose} />
        </div>

        {plot && <p className="sheet-plot" lang={plot.language}>{plot.text}</p>}
        <ReadAloud work={work} edition={edition} />
        {why ?? (
          <>
            <h3>{readers.length > 1 ? t.suggestion.whyAll : t.suggestion.why(readers[0].nickname)}</h3>
            <ul className="points">
              {item.because.flatMap((b) => b.reasons.map((r) => {
                const Icon = REASON_ICONS[r.kind];
                return <li key={b.childId + r.kind}><Icon size={19} aria-hidden="true" /><span>{fullReason(r, nameOf(b.childId), t, locale, titleOf)}</span></li>;
              }))}
            </ul>
          </>
        )}

        {warnings.length > 0 && (
          <>
            <h3>{t.suggestion.before}</h3>
            <ul className="points before">
              {warnings.map((c) => <li key={c.kind + ("childId" in c ? c.childId : "")}><i aria-hidden="true" /><span>{cautionText(c, t, nameOf)}</span></li>)}
            </ul>
          </>
        )}

        <h3>{t.suggestion.about}</h3>
        <p>{dnaSentence(work.dna!, t, locale)}</p>
        <Traits dna={work.dna!} />
        {note && <p className="muted small">{note}</p>}

        {similar.length > 0 && (
          <>
            <h3>{t.suggestion.similar}</h3>
            <ul className="alike">
              {similar.map((w) => {
                const main = primaryEdition(w);
                return <li key={w.id}><Link to={`/biblioteca/${w.id}`} state={{ from }}><Cover edition={main} author={w.author} /><span>{main.title}</span></Link></li>;
              })}
            </ul>
          </>
        )}
        {/* Never buying alone: borrowing it is free, and comes first. */}
        {AMAZON_TAG && !edition.owned && (
          <>
            <div className="get"><LibraryLink work={work} edition={edition} short /><AmazonLink work={work} edition={edition} /></div>
            <AmazonNotice />
          </>
        )}
        <Link className="sheet-full" to={`/biblioteca/${work.id}`} state={{ from }}>{t.suggestion.full} <ChevronRight size={18} aria-hidden="true" /></Link>
      </div>
      <div className="deck-buttons">
        <button onClick={answer(onRefuse)}><X size={20} aria-hidden="true" /> {t.deck.no}</button>
        {onKnow && <button onClick={answer(onKnow)}><Check size={20} aria-hidden="true" /> {t.discover.known}</button>}
        <button className="primary" onClick={answer(onWant)}><Bookmark size={20} fill={wanted ? "currentColor" : "none"} aria-hidden="true" /> {wanted ? t.explore.saved : t.discover.save}</button>
      </div>
    </dialog>
  );
}
