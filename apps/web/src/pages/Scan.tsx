import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { bestMatch, LANGUAGES, type BookMatch, type Language, type ScannedBook } from "@whatbook/shared";
import { api, ApiError } from "../api";
import { Cover } from "../components/Cover";
import { useI18n } from "../i18n";
import { shrinkPhoto } from "../photo";

interface Row extends ScannedBook {
  /** undefined while we look it up, null when no catalogue has it. */
  match: BookMatch | null | undefined;
  owned: boolean;
  chosen: boolean;
  added: boolean;
  language: Language;
}

type MyEdition = BookMatch & { owned: boolean };

export function Scan() {
  const { t } = useI18n();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  /** Changes with every photo, so late lookups from an earlier one are dropped. */
  const run = useRef(0);

  useEffect(() => {
    api.features().then((f) => setEnabled(f.scan), () => setEnabled(false));
    return () => void run.current++;
  }, []);

  const patch = (i: number, change: Partial<Row>) => setRows((rs) => rs!.map((r, j) => (j === i ? { ...r, ...change } : r)));
  const toError = (err: unknown) => (err instanceof ApiError ? err : new ApiError("server"));

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const current = ++run.current;
    setError(null);
    setRows(null);
    setReading(true);
    try {
      const books = await api.scan(await shrinkPhoto(file));
      if (current !== run.current) return;
      setRows(books.map((b) => ({ ...b, language: b.language ?? "es", match: undefined, owned: false, chosen: true, added: false })));
      setReading(false);
      const own = await myEditions();
      // A few at a time; the server spaces out the requests to each catalogue.
      const queue = [...books.entries()];
      const worker = async () => {
        for (let next = queue.shift(); next && current === run.current; next = queue.shift()) {
          const { match, owned } = await identify(next[1], own);
          if (current === run.current) patch(next[0], { match, ...(owned && { owned, chosen: false }) });
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
    } catch (err) {
      if (current === run.current) setError(toError(err));
    } finally {
      if (current === run.current) setReading(false);
    }
  }

  async function add() {
    setSaving(true);
    setError(null);
    try {
      for (const [i, row] of rows!.entries()) {
        if (!row.chosen || row.added) continue;
        await addToShelf(row);
        patch(i, { added: true, chosen: false });
      }
    } catch (err) {
      setError(toError(err));
    } finally {
      setSaving(false);
    }
  }

  if (enabled === false) return <Navigate to="/biblioteca/nuevo" replace />;
  if (enabled === null) return <p className="muted">{t.loading}</p>;

  const looking = rows?.some((r) => r.match === undefined) ?? false;
  const count = rows?.filter((r) => r.chosen).length ?? 0;
  const added = rows?.filter((r) => r.added).length ?? 0;

  return (
    <>
      <Link className="back" to="/biblioteca">← {t.library.back}</Link>
      <h1>{t.scan.title}</h1>
      <p>{t.scan.hint}</p>
      <label className={`button photo-button${rows ? "" : " primary"}`} aria-disabled={reading || saving}>
        <Camera size={18} aria-hidden="true" /> {reading ? t.scan.reading : rows ? t.scan.another : t.scan.choose}
        <input type="file" accept="image/*" onChange={onPhoto} disabled={reading || saving} />
      </label>
      <p className="muted">{t.scan.privacy}</p>
      {error && <p className="error" role="alert">{t.errors[error.code]}</p>}
      {rows?.length === 0 && <p role="status">{t.scan.none}</p>}
      {rows && rows.length > 0 && (
        <>
          <h2>{t.scan.found(rows.length)}</h2>
          <p className="muted" role="status">{looking ? t.scan.looking : t.scan.check}</p>
          <ul className="scanned">
            {rows.map((r, i) => {
              const shown = r.match ?? { title: r.title, author: r.author, coverUrl: null };
              const fixed = r.owned || r.added;
              return (
                <li key={i}>
                  <label>
                    <input type="checkbox" checked={r.chosen} disabled={fixed || saving} onChange={(e) => patch(i, { chosen: e.target.checked })} />
                    <Cover edition={shown} author={shown.author} />
                    <span>
                      <strong>{shown.title}</strong>
                      <span className="muted">{shown.author ?? t.scan.noAuthor}</span>
                      {fixed ? <span className="status owned">{r.added ? t.scan.added : t.scan.alreadyHome}</span>
                        : r.match === undefined ? <span className="status">{t.scan.lookingOne}</span>
                        : r.match === null && <span className="status">{t.scan.onlyPhoto}</span>}
                    </span>
                  </label>
                  {!fixed && (
                    <select aria-label={`${t.form.language}: ${shown.title}`} value={r.language} disabled={saving}
                      onChange={(e) => patch(i, { language: e.target.value as Language })}>
                      {LANGUAGES.map((l) => <option key={l} value={l}>{t.bookLanguage[l]}</option>)}
                    </select>
                  )}
                </li>
              );
            })}
          </ul>
          {added > 0 && count === 0 ? (
            <p role="status">{t.scan.done(added)} <Link to="/biblioteca">{t.goToLibrary}</Link></p>
          ) : (
            <button className="primary" onClick={add} disabled={saving || looking || count === 0}>
              {saving ? t.form.saving : t.scan.add(count)}
            </button>
          )}
        </>
      )}
    </>
  );

  async function myEditions(): Promise<MyEdition[]> {
    return (await api.listWorks("")).flatMap((w) => w.editions.map((e) => ({
      source: "openLibrary" as const, title: e.title, author: w.author, language: e.language, publisher: e.publisher,
      isbn: e.isbn, coverUrl: e.coverUrl, workId: w.id, owned: e.owned,
    })));
  }

  /** Our own library first, which is free and instant; then the outside catalogues. */
  async function identify(book: ScannedBook, own: MyEdition[]): Promise<{ match: BookMatch | null; owned: boolean }> {
    try {
      const mine = bestMatch(book, own.filter((e) => e.owned)) ?? bestMatch(book, own);
      if (mine) return { match: mine, owned: own.some((e) => e.owned && e.workId === mine.workId && e.title === mine.title) };
      return { match: bestMatch(book, await api.lookup([book.title, book.author].filter(Boolean).join(" "))), owned: false };
    } catch {
      // The photo already gave us a title, so the parent can still add the book.
      return { match: null, owned: false };
    }
  }

  async function addToShelf({ match, title, author, language }: Row) {
    const edition = {
      title: match?.title ?? title, language, publisher: match?.publisher ?? null, translator: null,
      isbn: match?.isbn ?? null, coverUrl: match?.coverUrl ?? null, owned: true,
    };
    if (!match?.workId) {
      await api.createWork({
        author: match?.author ?? author, illustrator: null, originalLanguage: null,
        ageMin: null, ageMax: null, notes: null, dna: null, edition,
      });
      return;
    }
    // We already have a page for this story: mark that edition as ours, or add the missing language.
    const work = await api.getWork(match.workId);
    const existing = work.editions.find((e) => e.language === language);
    if (!existing) await api.addEdition(work.id, edition);
    else if (!existing.owned) await api.updateEdition(work.id, existing.id, { ...existing, owned: true });
  }
}
