import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Backpack, Bone, BookHeart, BookOpen, Cake, Check, Cookie, Ear, FlaskConical, Ghost, GraduationCap, House, Keyboard, Languages,
  Leaf, MessageCircle, Mic, Minus, Moon, Palette, PawPrint, Plus, Rocket, Smile, Sparkles, Sprout, Square, WandSparkles, Waves, X, type LucideIcon,
} from "lucide-react";
import {
  ageOf, AVOIDS, birthYearFor, EXPOSURES, fold, LANGUAGES, primaryEdition, READING_LEVELS, STYLES, TOPICS,
  type Child, type ChildInput, type HeardLanguage, type HeardProfile, type Language, type Topic, type Work,
} from "@whatbook/shared";
import {
  acceptLanguages, assumed, booksToPick, done, EMPTY, enoughAt, exposure, factsOf, finish, FIRST_AGE, merge, missing, OLDEST, REQUIRED, spoken, STEPS,
  toDraft, toggle, TOPIC_HUES, withNewBook, YOUNGEST, type Draft, type Step,
} from "@whatbook/shared/src/profile";
import { api, ApiError } from "../api";
import { readDraft, writeDraft } from "../draft";
import { useI18n } from "../i18n";
import { useRecorder } from "../recorder";
import { Cover } from "./Cover";
import { ErrorNote } from "./ErrorNote";
import { TRAIT_ICONS } from "./TraitBars";

const TOPIC_ICONS: Record<Topic, LucideIcon> = {
  animals: PawPrint, dinosaurs: Bone, science: FlaskConical, space: Rocket, nature: Leaf, sea: Waves, family: House, school: Backpack,
  food: Cookie, bedtime: Moon, monsters: Ghost, magic: WandSparkles, colours: Palette, books: BookOpen,
};
const newId = () => crypto.randomUUID();
const READING_ICONS = { notYet: Ear, starting: Sprout, confident: GraduationCap };

const STEP_ICONS: Record<Step, LucideIcon> = {
  name: Smile, age: Cake, listens: Languages, reads: BookOpen, interests: Sparkles, styles: WandSparkles, books: BookHeart, more: MessageCircle,
};
/** Creates or edits a profile: by talking, one question at a time, or both. */
export function ProfileBuilder({ child, works: library, onSave, onCancel }: {
  child?: Child;
  works: Work[];
  onSave: (input: ChildInput) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const draftId = child?.id ?? "new";
  /** Left halfway, for example with the phone's back gesture. */
  const [kept] = useState(() => readDraft<Draft>(draftId));
  const [draft, setDraft] = useState<Draft>(kept ?? (child ? toDraft(child) : EMPTY));
  /** Null until the server says. */
  const [canTalk, setCanTalk] = useState<boolean | null>(null);
  const [view, setView] = useState<"start" | "talk" | "summary" | Step>(child || kept ? "summary" : "start");
  /** Favourites added to the library while saving. */
  const [created, setCreated] = useState<Work[]>([]);
  const works = [...library, ...created];
  /** Walking through every question, rather than fixing one from the summary. */
  const [touring, setTouring] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.features().then((f) => setCanTalk(f.listen), () => setCanTalk(false));
  }, []);
  const untouched = useRef(draft);
  useEffect(() => {
    if (draft !== untouched.current) writeDraft(draftId, draft);
  }, [draft]);
  const cancel = () => {
    if ((kept || draft !== untouched.current) && !window.confirm(t.build.confirmCancel)) return;
    writeDraft(draftId, null);
    onCancel();
  };
  // A new question starts at the top, and screen readers hear it.
  useEffect(() => {
    window.scrollTo(0, 0);
    // The name and age fields take the focus themselves, ready to type.
    if (view !== "name" && view !== "age") top.current?.focus({ preventScroll: true });
  }, [view]);

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const name = draft.nickname.trim();
  const gaps = missing(draft);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const finished = await finish(draft, api, (work, change) => {
        setCreated((c) => [...c, work]);
        set(change);
      });
      await onSave(finished);
      writeDraft(draftId, null);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
      setSaving(false);
    }
  }

  const values = factsOf(draft, works, t);

  if (view === "start") {
    return (
      <div className="builder" ref={top} tabIndex={-1}>
        <h1>{t.build.start}</h1>
        <p>{t.build.startHint}</p>
        <div className="paths">
          {/* Holds its place until we know, so that nothing jumps under a finger. */}
          {canTalk !== false && (
            <button className="path talk" style={{ visibility: canTalk ? "visible" : "hidden" }} onClick={() => setView("talk")}>
              <span className="path-icon"><Mic size={34} aria-hidden="true" /></span>
              <strong>{t.build.talk}</strong><span>{t.build.talkHint}</span>
            </button>
          )}
          <button className="path" onClick={() => { setTouring(true); setView("name"); }}>
            <span className="path-icon"><Sparkles size={34} aria-hidden="true" /></span>
            <strong>{t.build.steps}</strong><span>{t.build.stepsHint}</span>
          </button>
        </div>
        <button className="quiet" onClick={cancel}>{t.form.cancel}</button>
      </div>
    );
  }

  if (view === "talk") {
    return (
      <div className="builder" ref={top} tabIndex={-1}>
        <Talk draft={draft} onBack={() => setView(messages.length || child || draft !== EMPTY ? "summary" : "start")}
          onHeard={(heard) => {
            setDraft((d) => merge(d, heard, works, newId));
            setMessages((m) => [...m, heard.text]);
            setTouring(false);
            setView("summary");
          }} />
      </div>
    );
  }

  if (view === "summary") {
    const required = gaps.filter((s) => REQUIRED.includes(s));
    return (
      <div className="builder" ref={top} tabIndex={-1}>
        <h1>{name || t.build.summary}</h1>
        {kept && !messages.length && <p className="muted" role="status">{t.build.resumed}</p>}
        {!child && (
          <div className="chat" aria-live="polite">
            {messages.map((m, i) => <p className="bubble mine" key={i}>{m}</p>)}
            <p className="bubble">{gaps.length ? t.build.replyMissing(name, gaps.slice(0, 3).map((s) => t.build.need[s])) : t.build.replyDone(name)}</p>
          </div>
        )}
        <ul className="facts">
          {STEPS.map((s) => {
            const Icon = STEP_ICONS[s];
            const complete = done[s](draft);
            return (
              <li key={s}>
                <button className={complete ? "" : "gap"} disabled={saving} onClick={() => { setTouring(false); setView(s); }}>
                  <span className="fact-icon"><Icon size={20} aria-hidden="true" /></span>
                  <span className="fact">
                    <strong>{t.build.short[s]}</strong>
                    {values[s].length ? <span>{values[s].join(" · ")}</span> : <span className="muted">{s === "more" ? t.build.optional : t.build.tapToAnswer}</span>}
                  </span>
                  {complete && s === "listens" && assumed(draft) ? <span className="tag">{t.build.assumed}</span> : complete ? <Check size={18} className="ok" aria-hidden="true" /> : s !== "more" && <span className="tag">{t.build.missing}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <ErrorNote error={error} />
        <div className="builder-bar">
          {canTalk && <button onClick={() => setView("talk")} disabled={saving}><Mic size={18} aria-hidden="true" /> {messages.length ? t.build.anotherMessage : t.build.talkShort}</button>}
          {required.length ? (
            <button className="primary" onClick={() => setView(required[0])}>{t.build.complete(t.build.short[required[0]])}</button>
          ) : (
            <button className="primary" onClick={save} disabled={saving}>{saving ? t.form.saving : t.build.save}</button>
          )}
        </div>
        <button className="quiet" onClick={cancel} disabled={saving}>{t.form.cancel}</button>
      </div>
    );
  }

  const index = STEPS.indexOf(view);
  const enough = !child && touring && enoughAt(draft, view);
  const complete = done[view](draft);
  const next = () => {
    if (view === "listens") setDraft(acceptLanguages);
    if (!touring || index === STEPS.length - 1) return setView("summary");
    setView(STEPS[index + 1]);
  };
  return (
    <form className="builder" onSubmit={(e) => { e.preventDefault(); next(); }}>
      {touring && (
        <div className="steps" role="img" aria-label={t.build.progress(index + 1, STEPS.length)}>
          {STEPS.map((s, i) => <i key={s} className={i <= index ? "on" : ""} />)}
        </div>
      )}
      <div ref={top} tabIndex={-1}>
        <h1>{t.build.ask[view](name)}</h1>
        {t.build.hint[view] && <p className="muted">{t.build.hint[view]}</p>}
      </div>
      {view === "listens" && !complete && <p className="error" role="status">{t.build.oneLanguage}</p>}
      <StepFields step={view} draft={draft} set={set} works={works} />
      {enough && (
        <div className="early">
          <button type="button" onClick={save} disabled={saving}><Sparkles size={18} aria-hidden="true" /> {saving ? t.form.saving : t.build.early(name)}</button>
          <span className="muted small">{assumed(draft) ? t.build.earlyAssumed : t.build.earlyHint}</span>
        </div>
      )}
      <ErrorNote error={error} />
      <div className="builder-bar">
        <button type="button" onClick={() => setView(!touring ? "summary" : index ? STEPS[index - 1] : "start")}>{t.build.back}</button>
        <button className="primary" disabled={!complete && REQUIRED.includes(view)}>
          {!touring ? t.build.ready : complete || REQUIRED.includes(view) ? t.build.next : t.build.skip}
        </button>
      </div>
    </form>
  );
}

/** The prompts stay in view while they talk, and tick off what we already know. */
function Talk({ draft, onHeard, onBack }: { draft: Draft; onHeard: (heard: HeardProfile) => void; onBack: () => void }) {
  const { t } = useI18n();
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [thinking, setThinking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** Kept so that a failed upload can be sent again without repeating it aloud. */
  const [unsent, setUnsent] = useState<Blob | string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  async function send(message: Blob | string) {
    setThinking(true);
    setNotice(null);
    setUnsent(null);
    try {
      const heard = await api.listen(message);
      if (alive.current) onHeard(heard);
    } catch (err) {
      const { code } = err instanceof ApiError ? err : new ApiError("server");
      setNotice(t.errors[code]);
      if (code !== "noSpeech" && code !== "audio" && code !== "aiLimit") setUnsent(message);
      setThinking(false);
    }
  }
  const recorder = useRecorder(send);
  const recording = recorder.seconds !== null;

  const begin = () => {
    setNotice(null);
    recorder.start().catch(() => {
      setNotice(t.build.noMic);
      setTyping(true);
    });
  };

  return (
    <>
      <button className="back quiet" onClick={onBack} disabled={thinking}>← {t.build.back}</button>
      <h1>{recording ? t.build.listening : t.build.tellUs(draft.nickname.trim())}</h1>
      <ul className="prompts">
        {STEPS.map((s) => {
          const Icon = STEP_ICONS[s];
          const known = done[s](draft) && !(s === "listens" && assumed(draft));
          return (
            <li key={s} className={known ? "known" : ""}>
              <span className="fact-icon">{known ? <Check size={18} aria-hidden="true" /> : <Icon size={18} aria-hidden="true" />}</span>
              <span><strong>{t.build.short[s]}</strong> <span className="muted">{t.build.example[s]}</span></span>
            </li>
          );
        })}
      </ul>
      <p className="muted small">{t.build.privacy}</p>
      {notice && <p className="error" role="alert">{notice}</p>}
      {unsent && !thinking && !recording && <button className="primary" onClick={() => send(unsent)}>{t.build.sendAgain}</button>}
      {thinking ? (
        <p className="thinking" role="status"><i /><i /><i /> {t.build.understanding}</p>
      ) : typing ? (
        <form className="typing" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text.trim()); }}>
          <textarea aria-label={t.build.tellUs(draft.nickname.trim())} rows={5} maxLength={4000} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={t.build.placeholder} />
          <div className="actions">
            <button className="primary" disabled={!text.trim()}>{t.build.send}</button>
            <button type="button" onClick={() => setTyping(false)}><Mic size={18} aria-hidden="true" /> {t.build.talkShort}</button>
          </div>
        </form>
      ) : (
        <div className="mic-area">
          <button className={`mic${recording ? " on" : ""}`} style={{ boxShadow: recording ? `0 0 0 ${6 + recorder.level * 26}px rgb(168 67 42 / 0.22)` : undefined }}
            onClick={recording ? recorder.stop : begin} aria-label={recording ? t.build.stop : t.build.record}>
            {recording ? <Square size={32} fill="currentColor" aria-hidden="true" /> : <Mic size={40} aria-hidden="true" />}
          </button>
          <p role="status">{recording ? `${Math.floor(recorder.seconds! / 60)}:${String(recorder.seconds! % 60).padStart(2, "0")} · ${t.build.tapToSend}` : t.build.tapToTalk}</p>
          {!recording && <button className="quiet" onClick={() => setTyping(true)}><Keyboard size={18} aria-hidden="true" /> {t.build.typeInstead}</button>}
        </div>
      )}
    </>
  );
}

function Tile({ on, icon: Icon, hue, onClick, children }: { on: boolean; icon?: LucideIcon; hue?: number; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="tile" aria-pressed={on} onClick={onClick} style={hue === undefined ? undefined : { "--tint": `hsl(${hue} 55% 88%)`, "--deep": `hsl(${hue} 45% 32%)` } as object}>
      {Icon && <span className="tile-icon"><Icon size={28} aria-hidden="true" /></span>}
      <span>{children}</span>
    </button>
  );
}

function AgeField({ age, onChange }: { age: number | null; onChange: (age: number | null) => void }) {
  const { t } = useI18n();
  /** What they are typing, which may not be an age yet; otherwise the field shows the age. */
  const [typed, setTyped] = useState<string | null>(null);
  const wrong = age === null && !!typed;
  const step = (by: number) => {
    setTyped(null);
    onChange(age === null ? FIRST_AGE : age + by);
  };
  return (
    <div className="stepper">
      <button type="button" aria-label={t.build.younger} disabled={age !== null && age <= YOUNGEST} onClick={() => step(-1)}><Minus size={30} aria-hidden="true" /></button>
      <label>
        <input type="number" inputMode="numeric" name="age" min={0} max={18} autoFocus aria-label={t.build.short.age} aria-invalid={wrong} value={typed ?? age ?? ""}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setTyped(e.target.value);
            onChange(e.target.value && e.target.validity.valid ? Number(e.target.value) : null);
          }}
          onBlur={() => age !== null && setTyped(null)} />
        <span aria-live="polite">{wrong ? t.build.ageLimits : t.build.ageUnit(age)}</span>
      </label>
      <button type="button" aria-label={t.build.older} disabled={age !== null && age >= OLDEST} onClick={() => step(1)}><Plus size={30} aria-hidden="true" /></button>
    </div>
  );
}

function StepFields({ step, draft, set, works }: { step: Step; draft: Draft; set: (patch: Partial<Draft>) => void; works: Work[] }) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  /** Picked before arriving here; picking more must not move the covers around. */
  const atStart = useRef(draft.favouriteWorkIds);
  const [authors, setAuthors] = useState(draft.favouriteAuthors.join(", "));
  const setLanguage = (l: Language, patch: Partial<HeardLanguage>) => set({ languages: { ...draft.languages, [l]: { ...draft.languages[l], ...patch } } });

  switch (step) {
    case "name":
      return <input className="big" name="nickname" aria-label={t.family.nickname} value={draft.nickname} onChange={(e) => set({ nickname: e.target.value })} maxLength={40} autoComplete="off" autoFocus />;
    case "age":
      return <AgeField age={draft.birthYear === null ? null : ageOf({ birthYear: draft.birthYear })} onChange={(age) => set({ birthYear: age === null ? null : birthYearFor(age) })} />;
    case "listens": {
      // From nothing on the left to native on the right.
      const levels = [...EXPOSURES].reverse();
      return (
        <>
          {LANGUAGES.map((l) => {
            const value = exposure(draft, l);
            return (
              <label className="slider" key={l}>
                <span className="big-legend">{t.bookLanguage[l]}</span>
                <strong>{t.build.exposures[value]}</strong>
                <input type="range" min={0} max={levels.length - 1} step={1} value={levels.indexOf(value)} aria-label={t.bookLanguage[l]} aria-valuetext={t.build.exposures[value]}
                  onChange={(e) => {
                    setLanguage(l, { exposure: levels[Number(e.target.value)] });
                  }} />
                <span className="ends" aria-hidden="true"><span>{t.build.least}</span><span>{t.build.most}</span></span>
              </label>
            );
          })}
          <p className="muted">{t.build.moreLanguages}</p>
        </>
      );
    }
    case "reads":
      return spoken(draft).map((l) => (
        <fieldset key={l}>
          <legend className="big-legend">{t.bookLanguage[l]}</legend>
          <div className="tiles three">
            {READING_LEVELS.map((v, i) => (
              <Tile key={v} icon={READING_ICONS[v]} hue={[35, 95, 200][i]} on={draft.languages[l].reading === v} onClick={() => setLanguage(l, { reading: v })}>{t.family.readings[v]}</Tile>
            ))}
          </div>
        </fieldset>
      ));
    case "interests":
      return (
        <div className="tiles">
          {TOPICS.map((v) => <Tile key={v} icon={TOPIC_ICONS[v]} hue={TOPIC_HUES[v]} on={draft.interests.includes(v)} onClick={() => set({ interests: toggle(draft.interests, v), avoid: draft.avoid.filter((x) => x !== v) })}>{t.topics[v]}</Tile>)}
        </div>
      );
    case "styles":
      return (
        <div className="tiles two">
          {STYLES.map((v, i) => <Tile key={v} icon={TRAIT_ICONS[v]} hue={(i * 77 + 20) % 360} on={draft.styles.includes(v)} onClick={() => set({ styles: toggle(draft.styles, v) })}>{t.build.styles[v]}</Tile>)}
        </div>
      );
    case "books": {
      const q = fold(query.trim());
      const picked = (w: Work) => draft.favouriteWorkIds.includes(w.id);
      const { shown, exact } = booksToPick(draft, works, query, atStart.current);
      const add = () => {
        set(withNewBook(draft, query, newId));
        setQuery("");
      };
      return (
        <>
          {draft.newBooks.length > 0 && (
            <div className="chips">{draft.newBooks.map((b) => (
              <button type="button" key={b.title} aria-label={t.build.removeBook(b.title)} onClick={() => set({ newBooks: draft.newBooks.filter((x) => x !== b) })}>{b.title} <X size={16} aria-hidden="true" /></button>
            ))}</div>
          )}
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.build.findBook} aria-label={t.build.findBook}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (q && !shown.length) add(); } }} />
          {q && !exact && <p><button type="button" onClick={add}>{t.build.addBook(query.trim())}</button></p>}
          <div className="picks">
            {shown.map((w) => (
              <button type="button" key={w.id} aria-pressed={picked(w)} onClick={() => set({ favouriteWorkIds: toggle(draft.favouriteWorkIds, w.id) })}>
                <Cover edition={primaryEdition(w)} author={w.author} />
                <span>{primaryEdition(w).title}</span>
                {picked(w) && <span className="picked"><Check size={18} aria-hidden="true" /></span>}
              </button>
            ))}
          </div>
        </>
      );
    }
    case "more":
      return (
        <>
          <fieldset>
            <legend className="big-legend">{t.build.avoid}</legend>
            <p className="muted">{t.build.avoidHint}</p>
            <div className="chips">
              {AVOIDS.filter((v) => v === "scary" || !draft.interests.includes(v)).map((v) => (
                <button type="button" key={v} aria-pressed={draft.avoid.includes(v)} onClick={() => set({ avoid: toggle(draft.avoid, v) })}>
                  {v === "scary" ? t.build.scary : t.topics[v]}
                </button>
              ))}
            </div>
          </fieldset>
          <label>{t.family.favouriteAuthors}
            <input name="favouriteAuthors" value={authors} onChange={(e) => {
              setAuthors(e.target.value);
              set({ favouriteAuthors: e.target.value.split(",").map((a) => a.trim()).filter(Boolean) });
            }} />
          </label>
          <label>{t.build.notes}
            <span className="muted small hint">{t.build.notesHint}</span>
            <textarea name="notes" rows={4} maxLength={2000} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
          </label>
        </>
      );
  }
}
