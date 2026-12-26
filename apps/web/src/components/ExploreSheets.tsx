import { useState } from "react";
import { Ban, Check, Globe } from "lucide-react";
import {
  KINDS, LANGUAGES, primaryEdition, searchWorks, setBook, setWord, THEMES, TOPICS, TRAITS,
  type Child, type Choices, type Work,
} from "@whatbook/shared";
import { agesName, wordName } from "@whatbook/shared/src/phrases";
import { useI18n } from "../i18n";
import { Cover } from "./Cover";
import { WORD_ICONS } from "./icons";
import { Sheet } from "./Sheet";
import { Flag } from "./Flag";

export type Edit = (choices: Choices) => Choices;
interface Props { choices: Choices; onChange: (edit: Edit) => void; onClose: () => void }

/** Whether what is tapped next is wanted or not. */
function Mode({ wanted, labels, onChange, className = "" }: { className?: string; wanted: boolean; labels: [yes: string, no: string]; onChange: (wanted: boolean) => void }) {
  return (
    <div className={`mode ${className}`}>
      <button type="button" aria-pressed={wanted} onClick={() => onChange(true)}><Check size={18} aria-hidden="true" /> {labels[0]}</button>
      <button type="button" className="not" aria-pressed={!wanted} onClick={() => onChange(false)}><Ban size={17} aria-hidden="true" /> {labels[1]}</button>
    </div>
  );
}

const GROUPS = { topics: TOPICS, traits: [...TRAITS, ...KINDS], themes: THEMES } as const;

/** Every word, wanted or unwanted, with the number of books they leave. */
export function WordsSheet({ choices, count, onChange, onClose }: Props & { count: number }) {
  const { t } = useI18n();
  const [wanted, setWanted] = useState(true);
  const [group, setGroup] = useState<keyof typeof GROUPS>("topics");
  const names = { topics: t.dna.topics, traits: t.explore.traitsTab, themes: t.explore.themesTab };
  return (
    <Sheet title={t.explore.start} onClose={onClose} footer={<button className="primary" onClick={onClose}><span aria-live="polite">{t.explore.see(count)}</span></button>}>
      <Mode wanted={wanted} labels={[t.explore.want, t.explore.avoid]} onChange={setWanted} />
      <div className="groups">
        {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((g) => {
          const n = GROUPS[g].filter((w) => choices.yes.includes(w) || choices.no.includes(w)).length;
          return <button type="button" key={g} aria-pressed={group === g} onClick={() => setGroup(g)}>{names[g]}{n > 0 && <i>{n}</i>}</button>;
        })}
      </div>
      <div className="chips words" role="group" aria-label={names[group]}>
        {GROUPS[group].map((word) => {
          const state = choices.yes.includes(word) ? true : choices.no.includes(word) ? false : null;
          const Icon = state === false ? Ban : WORD_ICONS[word];
          const name = wordName(word, t);
          return (
            <button type="button" key={word} className={state === false ? "not" : ""} aria-pressed={state !== null} aria-label={state === null ? name : `${name}: ${state ? t.explore.want : t.explore.avoid}`}
              // The same answer again takes it back.
              onClick={() => onChange((c) => setWord(c, word, (wanted ? c.yes : c.no).includes(word) ? null : wanted))}>
              <Icon size={18} aria-hidden="true" /> {name}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

/** Real books to look for something like them, or nothing like them. */
export function BooksSheet({ works, first, choices, onChange, onClose }: Props & { works: Work[]; /** Shown before typing. */ first: Work[] }) {
  const { t, locale } = useI18n();
  const [alike, setAlike] = useState(true);
  const [query, setQuery] = useState("");
  const chosen = [...choices.like, ...choices.unlike];
  const shown = (query.trim() ? searchWorks(works, query) : first).filter((w) => w.dna && !chosen.includes(w.id)).slice(0, 12);
  return (
    <Sheet title={t.explore.book} onClose={onClose}>
      <Mode className="books-mode" wanted={alike} labels={[t.explore.like, t.explore.unlike]} onChange={setAlike} />
      <input className="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.explore.findBook} aria-label={t.explore.findBook} autoComplete="off" />
      {shown.length ? (
        <ul className="matches">
          {shown.map((w) => {
            const edition = primaryEdition(w, locale);
            return (
              <li key={w.id}>
                <button type="button" onClick={() => {
                  onChange((c) => setBook(c, w.id, alike));
                  onClose();
                }}>
                  <Cover edition={edition} author={w.author} />
                  <span><strong lang={edition.language}>{edition.title}</strong><span className="muted">{w.author}</span></span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : query.trim() && <p className="muted" role="status">{t.explore.noBook}</p>}
    </Sheet>
  );
}

const AGES = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** One tap: the age of whoever it is for, another one, or any. */
export function AgeSheet({ readers, own, choices, onChange, onClose }: Props & { readers: Child[]; /** Their ages. */ own: number[] }) {
  const { t, locale } = useI18n();
  const pick = (ages: number[] | null) => () => {
    onChange((c) => ({ ...c, ages }));
    onClose();
  };
  const theirs = agesName(own, t, locale);
  return (
    <Sheet small title={t.explore.age} onClose={onClose}>
      <button className="option" aria-pressed={choices.ages === null} onClick={pick(null)}>{readers.length === 1 ? t.explore.ageOf(readers[0].nickname, theirs) : t.explore.ageOfAll(theirs)}</button>
      <div className="ages">
        {AGES.map((n) => <button key={n} aria-pressed={choices.ages?.length === 1 && choices.ages[0] === n} aria-label={agesName([n], t, locale)} onClick={pick([n])}>{n}</button>)}
      </div>
      <button className="option" aria-pressed={choices.ages?.length === 0} onClick={pick([])}>{t.explore.anyAge}</button>
    </Sheet>
  );
}

export function LanguageSheet({ choices, onChange, onClose }: Props) {
  const { t } = useI18n();
  return (
    <Sheet small title={t.explore.language} onClose={onClose}>
      <div className="language-picks">
      {[null, ...LANGUAGES].map((language) => (
        <button key={language ?? "any"} className="option" aria-label={language ? t.bookLanguage[language] : t.explore.anyLanguage} aria-pressed={choices.language === language} onClick={() => {
          onChange((c) => ({ ...c, language }));
          onClose();
        }}>{language ? <Flag language={language} label={t.bookLanguage[language]} /> : <Globe size={22} aria-hidden="true" />}</button>
      ))}
      </div>
    </Sheet>
  );
}
