import { useEffect, useMemo, useState } from "react";
import { LANGUAGES, searchWorks, type BookDna, type Language } from "@whatbook/shared";
import { adminApi, ApiError, type CatalogueBook } from "../api";
import { useI18n } from "../i18n";
import { Pills } from "./Choices";
import { Cover } from "./Cover";
import { DnaFields } from "./Dna";
import { ErrorNote } from "./ErrorNote";
import { FormCard } from "./Forms";
import { Question } from "./Question";
import { TraitBars } from "./TraitBars";
import { Flag } from "./Flag";

const STATUSES = ["pending", "approved", "rejected"] as const;
type Status = CatalogueBook["status"];
type Admin = ReturnType<typeof adminApi>;
const BANDS: [from: number, to: number | null][] = [[0, 3], [4, 5], [6, 7], [8, null]];
/** Cloudflare's free plan stops saving after 100,000 rows a day; a book takes some 9 in each family. Half is left for everything else. */
const dailyBooks = (families: number) => Math.floor(100_000 / 2 / 9 / Math.max(families, 1));

/** Where a person checks each book of the shared catalogue before families see it. */
export function Catalogue({ admin, families }: { admin: Admin; families: number }) {
  const { t } = useI18n();
  const [books, setBooks] = useState<CatalogueBook[] | null>(null);
  const [status, setStatus] = useState<Status>("pending");
  const [query, setQuery] = useState("");
  const [band, setBand] = useState("");
  const [language, setLanguage] = useState<Language | "">("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [approved, setApproved] = useState(0);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    admin.catalogue().then(setBooks, setError);
    // The key does not change while this is open.
  }, []);

  const found = useMemo(() => {
    const [from, to] = BANDS[Number(band)];
    return searchWorks(books ?? [], query).filter((b) => (!language || b.editions.some((e) => e.language === language)) &&
      (band === "" || ((b.ageMin ?? 0) <= (to ?? 99) && (b.ageMax ?? 99) >= from)));
  }, [books, query, band, language]);

  if (!books) return error ? <ErrorNote error={error} /> : <p className="muted">{t.loading}</p>;
  const shown = found.filter((b) => b.status === status);
  const replace = (book: CatalogueBook) => setBooks((all) => all!.map((b) => (b.id === book.id ? book : b)));

  async function approveShown() {
    setAsking(false);
    setError(null);
    setBusy(true);
    try {
      const done = new Set((await admin.approveAll(shown.map((b) => b.id))).approved);
      setBooks((all) => all!.map((b) => (done.has(b.id) ? { ...b, status: "approved" } : b)));
      setApproved(done.size);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
    } finally {
      setBusy(false);
    }
  }
  const most = dailyBooks(families);

  return (
    <>
      <p className="muted">{t.catalogue.intro}</p>
      <input className="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.library.search} aria-label={t.library.search} />
      <div className="row filters">
        <label>{t.catalogue.age}
          <select value={band} onChange={(e) => setBand(e.target.value)}>
            <option value="">{t.catalogue.anyAge}</option>
            {BANDS.map(([from, to], i) => <option key={from} value={i}>{t.catalogue.band(from, to)}</option>)}
          </select>
        </label>
        <label>{t.catalogue.language}
          <select value={language} onChange={(e) => setLanguage(e.target.value as Language | "")}>
            <option value="">{t.catalogue.anyLanguage}</option>
            {LANGUAGES.map((l) => <option key={l} value={l}>{t.bookLanguage[l]}</option>)}
          </select>
        </label>
      </div>
      <div className="chips">
        {STATUSES.map((s) => (
          <button key={s} aria-pressed={s === status} className={s === status ? "primary" : ""} onClick={() => { setApproved(0); setStatus(s); }}>
            {t.catalogue[s]} ({found.filter((b) => b.status === s).length})
          </button>
        ))}
      </div>
      <ErrorNote error={error} />
      {approved > 0 && <p role="status">{t.catalogue.approvedNow(approved)}</p>}
      {status === "pending" && shown.length > 0 && (
        <p><button disabled={busy} onClick={() => { setApproved(0); setAsking(true); }}>{t.catalogue.approveAll(shown.length)}</button></p>
      )}
      {asking && (
        <Question title={t.catalogue.confirmApprove(shown.length)} about={[t.catalogue.approveNote, shown.length > most && t.catalogue.tooMany(families, most)].filter(Boolean).join(" ")}
          options={[["approve", t.catalogue.yesApprove, approveShown]]} cancel={t.form.cancel} onCancel={() => setAsking(false)} />
      )}
      {!shown.length && <p>{t.catalogue.none}</p>}
      <ul className="editions">
        {shown.map((b) => <Entry key={b.id} book={b} admin={admin} onChange={replace} />)}
      </ul>
    </>
  );
}

function Entry({ book, admin, onChange }: { book: CatalogueBook; admin: Admin; onChange: (b: CatalogueBook) => void }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [main] = book.editions;
  const dna = book.dna!;

  async function decide(status: Status) {
    setError(null);
    setBusy(true);
    try {
      onChange(await admin.decide(book.id, status));
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
    } finally {
      setBusy(false);
    }
  }

  if (editing) return <li><Correct book={book} admin={admin} onDone={(b) => { onChange(b); setEditing(false); }} onCancel={() => setEditing(false)} /></li>;
  return (
    <li className="card entry">
      <Cover edition={book.editions.find((e) => e.coverUrl) ?? main} author={book.author} />
      <div>
        <h2>{main.title}</h2>
        <p className="muted">{[book.author, book.illustrator !== book.author && book.illustrator].filter(Boolean).join(" · ")}</p>
        {book.editions.map((e) => <p key={e.title + e.language} className="muted byline"><Flag language={e.language} label={t.bookLanguage[e.language]} /> {e.title}</p>)}
        <p>{t.book.ages(book.ageMin, book.ageMax)} · {t.genres[dna.genre]} · {t.formats[dna.format]}</p>
        {book.plot ? LANGUAGES.map((l) => <p key={l} lang={l}>{book.plot![l]}</p>) : <p className="muted">{t.plot.none}</p>}
        <Pills items={[...dna.topics.map((v) => t.topics[v]), ...dna.themes.map((v) => t.themes[v])]} />
        <details>
          <summary>{t.dna.title}</summary>
          <TraitBars traits={dna.traits} />
        </details>
      </div>
      <ErrorNote error={error} />
      <div className="actions">
        {book.status === "pending" && <button className="primary" disabled={busy} onClick={() => decide("approved")}>{t.catalogue.approve}</button>}
        {book.status === "pending" && <button disabled={busy} onClick={() => decide("rejected")}>{t.catalogue.reject}</button>}
        {book.status !== "rejected" && <button disabled={busy} onClick={() => setEditing(true)}>{t.catalogue.correct}</button>}
        {book.status !== "pending" && (
          <button disabled={busy} onClick={() => (book.status === "rejected" || window.confirm(t.catalogue.confirmWithdraw(main.title))) && decide("pending")}>
            {book.status === "approved" ? t.catalogue.withdraw : t.catalogue.reconsider}
          </button>
        )}
      </div>
    </li>
  );
}

function Correct({ book, admin, onDone, onCancel }: { book: CatalogueBook; admin: Admin; onDone: (b: CatalogueBook) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [dna, setDna] = useState<BookDna>(book.dna!);
  const [ages, setAges] = useState([book.ageMin, book.ageMax].map((a) => a?.toString() ?? ""));
  const [plot, setPlot] = useState({ es: book.plot?.es ?? "", en: book.plot?.en ?? "" });
  const age = (v: string) => (v === "" ? null : Number(v));
  return (
    <FormCard heading={book.editions[0].title} onCancel={onCancel}
      onSubmit={async () => onDone(await admin.correct(book.id, { ageMin: age(ages[0]), ageMax: age(ages[1]), dna, plot: { ...plot, source: "estimate" } }))}>
      <div className="row">
        <label>{t.form.ageMin}<input name="ageMin" type="number" min={0} max={18} value={ages[0]} onChange={(e) => setAges([e.target.value, ages[1]])} /></label>
        <label>{t.form.ageMax}<input name="ageMax" type="number" min={0} max={18} value={ages[1]} onChange={(e) => setAges([ages[0], e.target.value])} /></label>
      </div>
      {LANGUAGES.map((l) => <label key={l}>{t.plot.title} ({t.bookLanguage[l]})<textarea name={`plot-${l}`} lang={l} rows={4} maxLength={1000} value={plot[l]} onChange={(e) => setPlot({ ...plot, [l]: e.target.value })} /></label>)}
      <DnaFields value={dna} onChange={setDna} />
    </FormCard>
  );
}
