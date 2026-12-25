import { useEffect, useState } from "react";
import { LANGUAGES, type BookDna } from "@whatbook/shared";
import { adminApi, ApiError, type CatalogueBook } from "../api";
import { useI18n } from "../i18n";
import { Pills } from "./Choices";
import { Cover } from "./Cover";
import { DnaFields } from "./Dna";
import { ErrorNote } from "./ErrorNote";
import { FormCard } from "./Forms";
import { TraitBars } from "./TraitBars";

const STATUSES = ["pending", "approved", "rejected"] as const;
type Status = CatalogueBook["status"];
type Admin = ReturnType<typeof adminApi>;

/** Where a person checks each book of the shared catalogue before families see it. */
export function Catalogue({ admin }: { admin: Admin }) {
  const { t } = useI18n();
  const [books, setBooks] = useState<CatalogueBook[] | null>(null);
  const [status, setStatus] = useState<Status>("pending");
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    admin.catalogue().then(setBooks, setError);
    // The key does not change while this is open.
  }, []);

  if (!books) return error ? <ErrorNote error={error} /> : <p className="muted">{t.loading}</p>;
  const shown = books.filter((b) => b.status === status);
  const replace = (book: CatalogueBook) => setBooks((all) => all!.map((b) => (b.id === book.id ? book : b)));

  return (
    <>
      <p className="muted">{t.catalogue.intro}</p>
      <div className="chips">
        {STATUSES.map((s) => (
          <button key={s} aria-pressed={s === status} className={s === status ? "primary" : ""} onClick={() => setStatus(s)}>
            {t.catalogue[s]} ({books.filter((b) => b.status === s).length})
          </button>
        ))}
      </div>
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
        {book.editions.map((e) => <p key={e.title + e.language} className="muted">{t.bookLanguage[e.language]}: {e.title}</p>)}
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
        {book.status === "pending" && <button disabled={busy} onClick={() => setEditing(true)}>{t.catalogue.correct}</button>}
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
