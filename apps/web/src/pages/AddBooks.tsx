import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, Images } from "lucide-react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import { bestMatch, guessLanguage, fold, LANGUAGES, MAX_PHOTOS, type BookMatch, type Language, type ScannedBook } from "@whatbook/shared";
import { api, ApiError } from "../api";
import { Back } from "../components/Back";
import { CameraView } from "../components/CameraView";
import { Cover } from "../components/Cover";
import { ErrorNote } from "../components/ErrorNote";
import { useI18n } from "../i18n";
import { isbnsIn, shrinkPhoto } from "../photo";

/** A book waiting for the parent to confirm it. */
interface Row {
  id: number;
  /** The id it will have in the library, so that trying again never adds it twice. */
  workId: string;
  title: string;
  author: string | null;
  isbn: string | null;
  language: Language;
  /** undefined while we look it up, null when no catalogue has it. */
  match: BookMatch | null | undefined;
  owned: boolean;
  chosen: boolean;
  added: boolean;
}
type MyEdition = BookMatch & { owned: boolean };

let nextId = 0;
const newRow = (b: { title: string; author: string | null; isbn: string | null; language: Language | null }, match: Row["match"], owned = false): Row =>
  ({ ...b, id: nextId++, workId: crypto.randomUUID(), language: b.language ?? guessLanguage(b.title) ?? "es", match, owned, chosen: !owned, added: false });
const ready = (r: Row) => r.chosen && !r.added && r.title.trim() !== "";
const sameBook = (a: Row, b: Row) =>
  (a.isbn !== null && a.isbn === b.isbn) || (a.title !== "" && fold(a.title) === fold(b.title) && a.language === b.language);
const toError = (err: unknown) => (err instanceof ApiError ? err : new ApiError("server"));

/** Books not added yet, kept when the parent looks at another page and comes back. */
let waiting: Row[] = [];

/** Everything starts from a photo or a search; the parent only confirms. */
export function AddBooks() {
  const { t } = useI18n();
  const [canRead, setCanRead] = useState(false);
  const [rows, setRows] = useState<Row[]>(() => waiting);
  const [busy, setBusy] = useState<"reading" | "saving" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  /** Kept when reading fails, so that nobody has to take them again. */
  const [unread, setUnread] = useState<string[] | null>(null);
  const [camera, setCamera] = useState(false);

  useEffect(() => {
    api.features().then((f) => setCanRead(f.scan), () => {});
    // Leaving the page cut these searches short.
    for (const row of waiting) if (row.match === undefined) row.isbn && !row.title ? findIsbn(row.id, row.isbn) : patch(row.id, { match: null });
  }, []);
  const { key, state } = useLocation();
  const arrival = useNavigationType();
  // The round button in the menu goes straight to the camera; coming back to this page, or reloading it, does not.
  useEffect(() => {
    if (state?.camera && arrival !== "POP") setCamera(true);
  }, [key]);
  useEffect(() => {
    waiting = rows.filter((r) => !r.added);
  }, [rows]);

  const patch = (id: number, change: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...change } : r)));
  /** Newest first, and never the same book twice. */
  const put = (fresh: Row[]) => setRows((rs) => [
    ...fresh.filter((f, i) => !rs.some((r) => !r.added && sameBook(r, f)) && !fresh.slice(0, i).some((r) => sameBook(r, f))),
    ...rs,
  ]);

  async function onIsbn(isbn: string) {
    const row = newRow({ title: "", author: null, isbn, language: null }, undefined);
    put([row]);
    await findIsbn(row.id, isbn);
  }

  async function findIsbn(id: number, isbn: string) {
    try {
      const own = await myEditions();
      const match = await byIsbn(isbn, own);
      if (match) {
        const { title, author, language, owned, chosen } = matchRow(match, own);
        return patch(id, { title, author, language, owned, chosen, match });
      }
    } catch {
      // The list asks for the title instead.
    }
    patch(id, { match: null });
  }

  async function onFiles(e: ChangeEvent<HTMLInputElement>, taken: string[] = []) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setCamera(false);
    start();
    try {
      const rest: (File | string)[] = [...taken];
      let codes = 0;
      for (const file of files) {
        const isbns = await isbnsIn(file);
        codes += isbns.length;
        isbns.forEach(onIsbn);
        if (!isbns.length) rest.push(file);
      }
      if (rest.length && !canRead) setNotice(codes ? t.add.someUnread(rest.length) : t.add.noBarcode);
      if (rest.length && canRead) {
        if (rest.length > MAX_PHOTOS) setNotice(t.add.tooMany(MAX_PHOTOS));
        const some = rest.slice(0, MAX_PHOTOS);
        // One at a time: several large photos open at once can be too much for a phone.
        const photos: string[] = [];
        for (const file of some) photos.push(await shrinkPhoto(file, some.length));
        await readCovers(photos);
      }
    } catch (err) {
      setError(toError(err));
    } finally {
      setBusy(null);
    }
  }

  async function onPhotos(photos: string[]) {
    setCamera(false);
    start();
    try {
      const small: string[] = [];
      // Several travel together, so each one is made smaller.
      for (const photo of photos) small.push(photos.length > 1 ? await shrinkPhoto(photo, photos.length) : photo);
      await readCovers(small);
    } catch (err) {
      setError(toError(err));
    } finally {
      setBusy(null);
    }
  }

  function start() {
    setError(null);
    setNotice(null);
    setBusy("reading");
  }

  /** One request for all the photos, then the details of each book. */
  async function readCovers(photos: string[]) {
    setUnread(photos);
    const [books, own] = await Promise.all([api.scan(photos), myEditions()]);
    setUnread(null);
    if (!books.length) return setNotice(t.add.nothingRead);
    const fresh = books.map((b) => newRow(b, undefined));
    put(fresh);
    setBusy(null);
    // A few at a time; the server spaces out the requests to each catalogue.
    const queue = fresh.map((row, i) => [row.id, books[i]] as const);
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const { match, owned } = await identify(next[1], own);
        patch(next[0], { match, ...(owned && { owned, chosen: false }) });
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  /** No catalogue has it, but we may. */
  async function onTitleOnly(title: string, author: string | null) {
    const own = await myEditions().catch(() => []);
    const mine = bestMatch({ title, author, language: null }, own);
    put([mine ? matchRow(mine, own) : newRow({ title, author, isbn: null, language: null }, null)]);
  }

  async function onChoose(match: BookMatch) {
    try {
      put([matchRow(match, await myEditions())]);
    } catch (err) {
      setError(toError(err));
    }
  }

  async function add() {
    setBusy("saving");
    setError(null);
    for (const row of rows) {
      if (!ready(row)) continue;
      try {
        await addToShelf(row);
        patch(row.id, { added: true, chosen: false });
      } catch (err) {
        // The rest can still be added; this one stays on the list.
        const failure = toError(err);
        setError(failure);
        if (failure.code === "network") break;
      }
    }
    setBusy(null);
  }

  const looking = rows.some((r) => r.match === undefined);
  const count = rows.filter(ready).length;
  const added = rows.filter((r) => r.added).length;

  return (
    <>
      <Back to="/biblioteca">{t.library.back}</Back>
      <h1>{t.add.title}</h1>
      <div className="capture">
        <button className="primary" onClick={() => { setNotice(null); setCamera(true); }} disabled={busy !== null}>
          <Camera size={22} aria-hidden="true" /> {t.add.open}
        </button>
        <label className="button photo-button" aria-disabled={busy !== null}>
          <Images size={20} aria-hidden="true" /> {busy === "reading" ? t.add.reading : t.add.files}
          <input type="file" accept="image/*" multiple onChange={(e) => onFiles(e)} disabled={busy !== null} />
        </label>
      </div>
      <p className="muted">{canRead ? t.add.hint : t.add.hintBarcode}</p>
      {camera && (
        <CameraView canPhotograph={canRead} onIsbn={onIsbn} onPhotos={onPhotos} onFiles={onFiles} onClose={() => setCamera(false)}
          scanned={rows.filter((r) => r.isbn && !r.added).map((r) => ({ id: r.workId, isbn: r.isbn!, title: r.match === undefined ? undefined : r.match?.title ?? null, author: r.match?.author ?? null, coverUrl: r.match?.coverUrl ?? null }))}
          onBlocked={() => { setCamera(false); setNotice(t.add.blocked); }} />
      )}
      {notice && <p role="status">{notice}</p>}
      <ErrorNote error={error} />
      {unread && busy === null && <button className="primary" onClick={() => onPhotos(unread)}>{t.build.sendAgain}</button>}

      {rows.length > 0 && (
        <section>
          <h2>{t.add.confirm}</h2>
          {looking && <p className="muted" role="status">{t.add.looking}</p>}
          <ul className="scanned">
            {rows.map((r) => {
              const shown = r.match ?? { title: r.title, author: r.author, coverUrl: null };
              const fixed = r.owned || r.added;
              if (!r.title || (r.match === null && r.isbn && !r.author && !fixed)) {
                return (
                  <li key={r.id}>
                    {r.match === undefined ? <span className="status">ISBN {r.isbn} · {t.add.lookingOne}</span> : (
                      <label className="ask-title">
                        <span className="muted">{t.add.unknownIsbn(r.isbn!)}</span>
                        <input value={r.title} onChange={(e) => patch(r.id, { title: e.target.value })} placeholder={t.form.title} maxLength={200} />
                      </label>
                    )}
                    {r.match === null && languageOf(r, t.bookLanguage[r.language])}
                    <button onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>{t.add.remove}</button>
                  </li>
                );
              }
              return (
                <li key={r.id}>
                  <label>
                    <input type="checkbox" checked={r.chosen} disabled={fixed || busy === "saving"} onChange={(e) => patch(r.id, { chosen: e.target.checked })} />
                    <Cover edition={shown} author={shown.author} />
                    <span>
                      <strong>{shown.title}</strong>
                      <span className="muted">{shown.author}</span>
                      {fixed ? <span className="status owned">{r.added ? t.add.added : t.add.alreadyHome}</span>
                        : r.match === undefined && <span className="status">{t.add.lookingOne}</span>}
                    </span>
                  </label>
                  {!fixed && languageOf(r, shown.title)}
                </li>
              );
            })}
          </ul>
          {added > 0 && count === 0 ? (
            <p role="status">{t.add.done(added)} <Link to="/biblioteca">{t.goToLibrary}</Link></p>
          ) : rows.some((r) => !r.owned) && (
            <button className="primary" onClick={add} disabled={busy !== null || looking || count === 0}>
              {busy === "saving" ? t.form.saving : t.add.submit(count)}
            </button>
          )}
        </section>
      )}

      <TitleSearch
        onChoose={onChoose}
        onTitleOnly={onTitleOnly}
      />
    </>
  );

  function languageOf(r: Row, title: string) {
    return (
      <select aria-label={`${t.form.language}: ${title}`} value={r.language} disabled={busy === "saving"}
        onChange={(e) => patch(r.id, { language: e.target.value as Language })}>
        {LANGUAGES.map((l) => <option key={l} value={l}>{t.bookLanguage[l]}</option>)}
      </select>
    );
  }

  /** The same title in another language is another book on the shelf: Elmer is Elmer in both. */
  function matchRow(match: BookMatch, own: MyEdition[]): Row {
    const owned = own.some((e) => e.owned && ((e.isbn && e.isbn === match.isbn) ||
      (e.workId === match.workId && e.title === match.title && (!match.language || e.language === match.language))));
    return newRow({ ...match }, match, owned);
  }

  async function myEditions(): Promise<MyEdition[]> {
    return (await api.listWorks("")).flatMap((w) => w.editions.map((e) => ({
      source: "openLibrary" as const, title: e.title, author: w.author, language: e.language, publisher: e.publisher,
      isbn: e.isbn, coverUrl: e.coverUrl, workId: w.id, owned: e.owned,
    })));
  }

  /** Our own library first, which is free and instant; then the outside catalogues. */
  async function byIsbn(isbn: string, own: MyEdition[]): Promise<BookMatch | null> {
    return own.find((e) => e.isbn === isbn) ?? (await api.lookup(isbn))[0] ?? null;
  }

  async function identify(book: ScannedBook, own: MyEdition[]): Promise<{ match: BookMatch | null; owned: boolean }> {
    try {
      const mine = bestMatch(book, own.filter((e) => e.owned)) ?? bestMatch(book, own);
      if (mine) return { match: mine, owned: own.some((e) => e.owned && e.workId === mine.workId && e.title === mine.title && e.language === mine.language) };
      const exact = book.isbn && (await byIsbn(book.isbn, own));
      return { match: exact || bestMatch(book, await api.lookup([book.title, book.author].filter(Boolean).join(" "))), owned: false };
    } catch {
      // The photo already gave us a title, so the parent can still add the book.
      return { match: null, owned: false };
    }
  }

  async function addToShelf({ match, title, author, isbn, language, workId }: Row) {
    const edition = {
      title: match?.title ?? title, language, publisher: match?.publisher ?? null, translator: null,
      isbn: match?.isbn ?? isbn, coverUrl: match?.coverUrl ?? null, owned: true,
    };
    if (!match?.workId) {
      await api.createWork({
        id: workId, author: match?.author ?? author, illustrator: null, originalLanguage: null,
        ageMin: null, ageMax: null, notes: null, dna: null, edition,
      });
      return;
    }
    // We already have a page for this story: mark that edition as ours, or add the missing language.
    const work = await api.getWork(match.workId);
    const existing = work.editions.find((e) => e.language === language);
    if (!existing) await api.addEdition(work.id, edition);
    else if (!existing.owned) {
      await api.updateEdition(work.id, existing.id, {
        ...existing, owned: true, isbn: existing.isbn ?? edition.isbn,
        publisher: existing.publisher ?? edition.publisher, coverUrl: existing.coverUrl ?? edition.coverUrl,
      });
    }
  }
}

const SOURCES = {
  openLibrary: ["Open Library", "https://openlibrary.org"],
  googleBooks: ["Google Books", "https://books.google.com"],
} as const;

/** For when there is no book at hand to photograph. Asks for a title and author only if no catalogue has the book. */
function TitleSearch(props: {
  onChoose: (match: BookMatch) => void;
  onTitleOnly: (title: string, author: string | null) => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<BookMatch[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [searching, setSearching] = useState(false);
  const [typing, setTyping] = useState(false);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const showTitle = typing || matches?.length === 0 || error !== null;

  const reset = () => {
    setQuery("");
    setMatches(null);
    setError(null);
    setTyping(false);
    setTitle("");
    setAuthor("");
  };

  async function search(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMatches(null);
    setTyping(false);
    setTitle(query);
    setSearching(true);
    try {
      setMatches(await api.lookup(query));
    } catch (err) {
      setError(toError(err));
    } finally {
      setSearching(false);
    }
  }

  return (
    <section className="lookup">
      <form onSubmit={search}>
        <label htmlFor="lookup">{t.lookup.label}</label>
        <div className="lookup-row">
          <input id="lookup" type="search" value={query} onChange={(e) => setQuery(e.target.value)} required maxLength={200} />
          <button type="submit" disabled={searching}>{searching ? t.lookup.searching : t.lookup.search}</button>
        </div>
      </form>
      <ErrorNote error={error} />
      {matches?.length === 0 && <p role="status">{t.lookup.none}</p>}
      {matches && matches.length > 0 && (
        <>
          <ul className="matches">
            {matches.map((m, i) => (
              <li key={i}>
                <button onClick={() => { props.onChoose(m); reset(); window.scrollTo(0, 0); }}>
                  <Cover edition={m} author={m.author} />
                  <span>
                    <strong>{m.title}</strong>
                    <span className="muted">{[m.author, m.publisher, m.language && t.bookLanguage[m.language]].filter(Boolean).join(" · ")}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="muted">
            {t.lookup.source} <a href={SOURCES[matches[0].source][1]} target="_blank" rel="noreferrer">{SOURCES[matches[0].source][0]}</a>
          </p>
          {!typing && <button onClick={() => setTyping(true)}>{t.lookup.noneOfThese}</button>}
        </>
      )}
      {showTitle && (
        <form className="title-only" onSubmit={(e) => {
          e.preventDefault();
          props.onTitleOnly(title.trim(), author.trim() || null);
          reset();
          window.scrollTo(0, 0);
        }}>
          <label>{t.form.title}<input name="title" value={title} onChange={(e) => setTitle(e.target.value)} required pattern=".*\S.*" maxLength={200} /></label>
          <label>{t.lookup.authorOptional}<input name="author" value={author} onChange={(e) => setAuthor(e.target.value)} maxLength={200} /></label>
          <button className="primary">{t.lookup.useTitle}</button>
        </form>
      )}
    </section>
  );
}
