import { useEffect, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from "react";
import { Camera, Images, Trash2 } from "lucide-react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import { LANGUAGES, MAX_PHOTOS, type BookMatch, type Language } from "@whatbook/shared";
import { needsTitle, ready, scannedOf, type Adding, type Row } from "@whatbook/shared/src/adding";
import { toApiError } from "@whatbook/shared/src/client";
import { adding, api, ApiError } from "../api";
import { Back } from "../components/Back";
import { CameraView } from "../components/CameraView";
import { IconButton } from "../components/IconButton";
import { Cover } from "../components/Cover";
import { ErrorNote } from "../components/ErrorNote";
import { useI18n } from "../i18n";
import { isbnsIn, shrinkPhoto } from "../photo";

/** Everything starts from a photo or a search; the parent only confirms. */
export function AddBooks() {
  const { t } = useI18n();
  const { rows, busy, notice, error, unread } = useSyncExternalStore(adding.subscribe, adding.get);
  const [canRead, setCanRead] = useState(false);
  const [camera, setCamera] = useState(false);

  useEffect(() => {
    api.features().then((f) => setCanRead(f.scan), () => {});
    return adding.tidy;
  }, []);
  const { key, state } = useLocation();
  const arrival = useNavigationType();
  // The round button in the menu goes straight to the camera; coming back to this page, or reloading it, does not.
  useEffect(() => {
    if (state?.camera && arrival !== "POP") setCamera(true);
  }, [key]);

  async function onFiles(e: ChangeEvent<HTMLInputElement>, taken: string[] = []) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setCamera(false);
    let left: Adding["notice"] = null;
    await adding.read(async () => {
      const rest: (File | string)[] = [...taken];
      let codes = 0;
      for (const file of files) {
        const isbns = await isbnsIn(file);
        codes += isbns.length;
        isbns.forEach(adding.addIsbn);
        if (!isbns.length) rest.push(file);
      }
      if (rest.length && !canRead) {
        left = (t) => (codes ? t.add.someUnread(rest.length) : t.add.noBarcode);
        return [];
      }
      if (rest.length > MAX_PHOTOS) left = (t) => t.add.tooMany(MAX_PHOTOS);
      const some = rest.slice(0, MAX_PHOTOS);
      // One at a time: several large photos open at once can be too much for a phone.
      const photos: string[] = [];
      for (const file of some) photos.push(await shrinkPhoto(file, some.length));
      return photos;
    });
    if (left && !adding.get().notice) adding.say(left);
  }

  function onPhotos(photos: string[]) {
    setCamera(false);
    return adding.read(async () => {
      if (photos.length < 2) return photos;
      const small: string[] = [];
      // Several travel together, so each one is made smaller.
      for (const photo of photos) small.push(await shrinkPhoto(photo, photos.length));
      return small;
    });
  }

  const looking = rows.some((r) => r.match === undefined);
  const count = rows.filter(ready).length;
  const added = rows.filter((r) => r.added).length;

  return (
    <>
      <Back to="/biblioteca">{t.library.back}</Back>
      <h1>{t.add.title}</h1>
      <div className="capture">
        <button className="primary" onClick={() => { adding.say(null); setCamera(true); }} disabled={busy !== null}>
          <Camera size={22} aria-hidden="true" /> {t.add.open}
        </button>
        <label className="button photo-button" aria-disabled={busy !== null}>
          <Images size={20} aria-hidden="true" /> {busy === "reading" ? t.add.reading : t.add.files}
          <input type="file" accept="image/*" multiple onChange={(e) => onFiles(e)} disabled={busy !== null} />
        </label>
      </div>
      <p className="muted">{canRead ? t.add.hint : t.add.hintBarcode}</p>
      {camera && (
        <CameraView canPhotograph={canRead} onIsbn={adding.addIsbn} onPhotos={onPhotos} onFiles={onFiles} onClose={() => setCamera(false)}
          scanned={scannedOf(rows)}
          onBlocked={() => { setCamera(false); adding.say((t) => t.add.blocked); }} />
      )}
      {notice && <p role="status">{notice(t)}</p>}
      <ErrorNote error={error} />
      {unread && busy === null && <button className="primary" onClick={() => adding.read(async () => unread)}>{t.build.sendAgain}</button>}

      {rows.length > 0 && (
        <section>
          <h2>{t.add.confirm}</h2>
          {looking && <p className="muted" role="status">{t.add.looking}</p>}
          <ul className="scanned">
            {rows.map((r) => {
              const shown = r.match ?? { title: r.title, author: r.author, coverUrl: null };
              const fixed = r.owned || r.added;
              if (needsTitle(r)) {
                return (
                  <li key={r.id}>
                    {r.match === undefined ? <span className="status">ISBN {r.isbn} · {t.add.lookingOne}</span> : (
                      <label className="ask-title">
                        <span className="muted">{t.add.unknownIsbn(r.isbn!)}</span>
                        <input value={r.title} onChange={(e) => adding.patch(r.id, { title: e.target.value })} placeholder={t.form.title} maxLength={200} />
                      </label>
                    )}
                    {r.match === null && languageOf(r, t.bookLanguage[r.language])}
                    <IconButton icon={Trash2} label={`${t.add.remove}: ISBN ${r.isbn}`} onClick={() => adding.remove(r.id)} />
                  </li>
                );
              }
              return (
                <li key={r.id}>
                  <label>
                    <input type="checkbox" checked={r.chosen} disabled={fixed || busy === "saving"} onChange={(e) => adding.patch(r.id, { chosen: e.target.checked })} />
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
            <button className="primary" onClick={adding.save} disabled={busy !== null || looking || count === 0}>
              {busy === "saving" ? t.form.saving : t.add.submit(count)}
            </button>
          )}
        </section>
      )}

      <TitleSearch
        onChoose={adding.addMatch}
        onTitleOnly={adding.addTitle}
      />
    </>
  );

  function languageOf(r: Row, title: string) {
    return (
      <select aria-label={`${t.form.language}: ${title}`} value={r.language} disabled={busy === "saving"}
        onChange={(e) => adding.patch(r.id, { language: e.target.value as Language })}>
        {LANGUAGES.map((l) => <option key={l} value={l}>{t.bookLanguage[l]}</option>)}
      </select>
    );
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
      setError(toApiError(err));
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
