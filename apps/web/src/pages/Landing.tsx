import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Bookmark, Heart, LibraryBig, Sparkles, Users } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { parseEmail, ValidationError } from "@whatbook/shared";
import { toApiError } from "@whatbook/shared/src/client";
import { api, type ApiError } from "../api";
import { LanguageSwitch } from "../components/Settings";
import { useI18n } from "../i18n";
import { Drawing, OpenBook, type DrawingName } from "../landing/Art";
import "../landing/landing.css";

const SITE = import.meta.env.VITE_SITE_URL ?? "";

/** The public page: what Cuentiboo will be, the waiting list, and the way in for invited families. */
export function Landing() {
  const { t, locale } = useI18n();
  const l = t.landing;
  const [joined, setJoined] = useState<string | null>(null);
  useAddress();

  /** To the nearest form, ready to type. */
  const goTo = (id: string) => () => {
    const form = document.getElementById(id);
    form?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    form?.querySelector<HTMLElement>("input, [tabindex]")?.focus({ preventScroll: true });
  };

  return (
    <div className="landing">
      <a className="skip" href="#contenido">{l.skip}</a>
      <header className="l-top">
        <Link to="/" className="l-home"><Wordmark /></Link>
        <nav aria-label={t.nav.main}>
          <a className="l-how" href="#como-funciona">{l.how}</a>
          {!joined && <button className="l-join" onClick={goTo("apuntate")}>{l.join}</button>}
        </nav>
        <LanguageSwitch />
      </header>

      <main id="contenido">
        <section className="l-hero">
          <div className="l-pitch">
            <h1>{l.title}</h1>
            <p className="l-lead">{l.intro}</p>
            <Join id="apuntate" send={l.form.send} joined={joined} onJoin={setJoined}>{l.soon}</Join>
          </div>
          <HeroShelf />
        </section>

        <section className="l-problem">
          <div>
            <h2><BySentence>{l.problem.title}</BySentence></h2>
            <p>{l.problem.before}</p>
            <ul>{l.problem.questions.map((q) => <li key={q}>{q}</li>)}</ul>
            <p className="l-after">{l.problem.after}</p>
          </div>
          <Pile />
        </section>

        <section className="l-promise" id="como-funciona">
          <h2><BySentence>{l.promise.title}</BySentence></h2>

          <article className="l-library">
            <Words of={l.promise.library} />
            <Shelves labels={l.promise.shelves} />
          </article>

          <article className="l-tastes">
            <figure><Drawing of="whale" /><figcaption>{l.promise.worlds[0]}</figcaption></figure>
            <Words of={l.promise.tastes} />
            <figure><Drawing of="fox" /><figcaption>{l.promise.worlds[1]}</figcaption></figure>
          </article>

          <article className="l-stories">
            <Words of={l.promise.stories} />
            <OpenBook />
          </article>
        </section>

        <section className="l-languages">
          <div>
            <h2>{l.bilingual.title[0]} <em>{l.bilingual.title[1]}</em> {l.bilingual.title[2]}</h2>
            <p>{l.bilingual.text}</p>
          </div>
          <div className="l-pairs" aria-hidden="true">
            {(["rain", "bear", "forest"] as const).map((d) => (
              <div key={d}><Book of={d} lang={locale === "es" ? "en" : "es"} /><Book of={d} lang={locale} /></div>
            ))}
          </div>
        </section>

        <section className="l-final">
          <div>
            <h2><BySentence>{l.final.title}</BySentence></h2>
            <p>{l.final.text}</p>
          </div>
          <div>
            {!joined && <p className="l-invite">{l.final.invite}</p>}
            <Join id="lista" send={l.final.send} joined={joined} onJoin={setJoined}>{l.final.promise}</Join>
          </div>
          <Eyes className="l-peek" />
        </section>
      </main>

      <footer className="l-foot">
        <Wordmark />
        <Invited />
        <Link to="/privacidad">{t.privacy.title}</Link>
      </footer>
      {!joined && <StickyJoin label={l.form.send} onClick={goTo("lista")} />}
    </div>
  );
}

/** Keeps the address, the title and the description in the language being read, so that sharing the page shares that language. */
function useAddress() {
  const { t, locale } = useI18n();
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if ((params.get("lang") ?? "es") !== locale) {
      const next = new URLSearchParams(params);
      if (locale === "es") next.delete("lang");
      else next.set("lang", locale);
      setParams(next, { replace: true, preventScrollReset: true });
    }
    const set = (selector: string, attribute: string, value: string) => document.head.querySelector(selector)?.setAttribute(attribute, value);
    const { metaTitle, metaDescription } = t.landing;
    const url = `${SITE}/${locale === "es" ? "" : `?lang=${locale}`}`;
    document.title = metaTitle;
    set('meta[name="description"]', "content", metaDescription);
    set('meta[property="og:title"]', "content", metaTitle);
    set('meta[property="og:description"]', "content", metaDescription);
    set('meta[property="og:url"]', "content", url);
    set('link[rel="canonical"]', "href", url);
  }, [locale]);
}

const Eyes = ({ className = "" }: { className?: string }) => <span className={`eyes ${className}`} aria-hidden="true"><i /><i /></span>;

/** The two last letters are looking at you. */
function Wordmark() {
  return <span className="wordmark"><span className="sr">Cuentiboo</span><span aria-hidden="true">cuentib</span><Eyes /></span>;
}

/** Lines break between sentences first, and only then inside them. */
const BySentence = ({ children }: { children: string }) => <span className="by-sentence">{children.split(/(?<=\.) /).map((s) => <span key={s}>{s}&nbsp;</span>)}</span>;

const Words = ({ of: [title, text] }: { of: string[] }) => <div className="l-words"><h3>{title}</h3><p>{text}</p></div>;

function Book({ of, lang, className = "" }: { of: DrawingName; lang: "es" | "en"; className?: string }) {
  return <div className={`l-book ${className}`}><Drawing of={of} lang={lang} /></div>;
}

/** Both forms share one answer: joining in either is enough. */
function Join({ id, send, joined, onJoin, children }: { id: string; send: string; joined: string | null; onJoin: (email: string) => void; children: ReactNode }) {
  const { t, locale } = useI18n();
  const f = t.landing.form;
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ApiError["code"] | null>(null);
  const busy = useRef(false);
  const mine = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The form that had the focus is gone; say what happened where it was.
    if (joined && mine.current) done.current?.focus({ preventScroll: true });
  }, [joined]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    let address: string;
    try {
      address = parseEmail(email);
    } catch (err) {
      setError(err instanceof ValidationError ? err.code : "email");
      input.current?.focus();
      return;
    }
    busy.current = true;
    setSending(true);
    setError(null);
    try {
      await api.joinWaitlist(address, locale);
      mine.current = true;
      onJoin(address);
    } catch (err) {
      const { code } = toApiError(err);
      // Visitors can do nothing about a server that is not set up.
      setError(code === "setup" ? "server" : code);
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  if (joined) {
    return (
      <div className="l-done" id={id} ref={done} tabIndex={-1} role="status">
        <Eyes />
        <div><strong>{f.doneTitle}</strong><p>{f.done(joined)}</p></div>
      </div>
    );
  }
  return (
    <form className="l-form" id={id} onSubmit={submit} noValidate>
      <label htmlFor={`${id}-email`}>{f.email}</label>
      <div className="l-field">
        <input id={`${id}-email`} ref={input} type="email" name="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} required placeholder={f.placeholder}
          value={email} onChange={(e) => { setEmail(e.target.value); setError(null); }} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : `${id}-use`} />
        <button aria-disabled={sending} className={sending ? "sending" : ""}>{sending ? f.sending : send}</button>
      </div>
      {error && <p className="l-error" id={`${id}-error`} role="alert">{t.errors[error]}</p>}
      <p className="l-soon">{children}</p>
      <p className="l-use" id={`${id}-use`}>{f.use} <Link to="/privacidad">{f.privacy}</Link></p>
    </form>
  );
}

/** On phones, once the first form is out of sight and until the last one appears. */
function StickyJoin({ label, onClick }: { label: string; onClick: () => void }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const seen = new Map<Element, boolean>();
    const watch = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target, e.isIntersecting);
      setShown(![...seen.values()].some(Boolean));
    });
    for (const selector of ["#apuntate", ".l-final", ".l-foot"]) {
      const el = document.querySelector(selector);
      if (el) watch.observe(el);
    }
    return () => watch.disconnect();
  }, []);
  return <div className={`l-sticky${shown ? " shown" : ""}`}><button onClick={onClick}>{label}</button></div>;
}

/** Families of the trial open their private link; on the home screen there is no address bar, so they can paste it. */
function Invited() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [pasted, setPasted] = useState("");
  return (
    <details className="l-invited">
      <summary>{t.landing.invited}</summary>
      <form onSubmit={(e) => {
        e.preventDefault();
        navigate(`/entrar#${pasted.trim().split("#").pop()}`);
      }}>
        <label htmlFor="enlace">{t.landing.link}</label>
        <div><input id="enlace" value={pasted} onChange={(e) => setPasted(e.target.value)} type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" required /><button>{t.admin.open}</button></div>
      </form>
    </details>
  );
}

/** A book seen from its back: width and height in pixels, the pattern it wears and how far it leans. */
type SpineShape = [width: number, height: number, look: string, lean?: number];
const Spine = ({ shape: [w, h, look, lean] }: { shape: SpineShape }) => (
  <i className={`spine ${look}`} style={{ "--w": w, "--h": h, rotate: lean ? `${lean}deg` : undefined } as CSSProperties} />
);

/** The phone stands on the shelf like one more book. */
function HeroShelf() {
  const { t, locale } = useI18n();
  const p = t.landing.preview;
  return (
    <div className="l-scene" role="img" aria-label={p.label}>
      <div className="l-sun" />
      <div className="l-shelf" aria-hidden="true">
        <div className="l-spines">{([[34, 236, "green bands"], [22, 206, "rust"], [40, 258, "butter dots"]] as SpineShape[]).map((s) => <Spine key={s[2]} shape={s} />)}</div>
        <Book of="moon" lang={locale} className="b1" />
        <div className="l-phone">
          <div className="l-screen">
            <strong>{p.title}</strong>
            <Drawing of="whale" lang={locale} />
            <p><b>{p.details}</b><span>{t.bookLanguage[locale]}</span></p>
            <div className="l-answers"><span>{p.no}</span><span className="yes"><Heart size={13} fill="currentColor" />{p.yes}</span></div>
            <div className="l-tabs"><span className="on"><Sparkles size={17} />{t.nav.discover}</span><span><LibraryBig size={17} />{p.home}</span><span><Users size={17} />{t.nav.family}</span></div>
          </div>
        </div>
        <Book of="fox" lang={locale} className="b2" />
        <Book of="bear" lang={locale} className="b3" />
        <div className="l-spines far">{([[26, 222, "sage bands"], [36, 250, "brick dots"], [24, 214, "night", 7]] as SpineShape[]).map((s) => <Spine key={s[2]} shape={s} />)}</div>
      </div>
    </div>
  );
}

/** So many books: a pile that leaves the page through the top. */
const PILE: [width: number, height: number, look: string, shift: number][] = [
  [64, 28, "sage bands", 14], [62, 22, "green bands", 14], [88, 40, "cream dots", 0], [70, 26, "rust", 12], [92, 34, "night bands", 2], [66, 24, "sage", 18], [84, 44, "brick dots", 6],
  [74, 24, "cream", 10], [96, 36, "green", 1], [68, 28, "rust bands", 16], [90, 42, "sage dots", 4], [80, 26, "night", 11], [100, 38, "brick bands", 0],
];
const Pile = () => (
  <div className="l-pile" aria-hidden="true">
    {PILE.map(([w, h, look, shift], i) => <i key={i} className={`spine flat ${look}`} style={{ width: `${w}%`, height: `calc(${h} * var(--s))`, marginLeft: `${shift - 4}%` }} />)}
  </div>
);

const SHELVES: SpineShape[][] = [
  [[30, 178, "green bands"], [22, 150, "butter"], [38, 196, "brick dots"], [26, 168, "sage bands"], [18, 140, "night"], [34, 186, "rust"], [24, 158, "cream bands", 6]],
  [[34, 182, "rust bands"], [24, 156, "sage"], [38, 194, "butter dots"], [22, 148, "green", 6]],
  [28, 38, 22, 32, 40, 24, 34, 28, 38, 26].map((w, i): SpineShape => [w, [170, 192, 150, 182, 164][i % 5], "ghost"]),
];
function Shelves({ labels }: { labels: string[] }) {
  const { locale } = useI18n();
  return (
    <div className="l-shelves">
      {SHELVES.map((spines, i) => (
        <div key={labels[i]} className={`s${i + 1}`}>
          <div className="row-of-books" aria-hidden="true">
            {spines.map((s, j) => <Spine key={j} shape={s} />)}
            {i === 0 && <Book of="moon" lang={locale} />}
            {i === 1 && <Book of="rain" lang={locale} className="marked" />}
            {i === 1 && <Bookmark className="ribbon" size={30} fill="currentColor" strokeWidth={0} />}
          </div>
          <p>{labels[i]}</p>
        </div>
      ))}
    </div>
  );
}
