import { useEffect, useState, type FormEvent } from "react";
import { Camera } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { LANGUAGES, primaryEdition, type BookMatch, type Language, type Work } from "@whatbook/shared";
import { api, ApiError } from "../api";
import { Cover } from "../components/Cover";
import { editionDraft, EditionFields, FormCard, toEditionInput, toWorkInput, workDraft, WorkFields } from "../components/Forms";
import { useI18n } from "../i18n";

export function Library() {
  const { t } = useI18n();
  const [works, setWorks] = useState<Work[] | null>(null);
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState<Language | "all" | "missing">("all");
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      api.listWorks(query).then(
        (data) => !cancelled && (setWorks(data), setError(null)),
        (err: ApiError) => !cancelled && setError(err),
      );
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const visible = works?.filter((w) => {
    if (language === "missing") return !w.editions.some((e) => e.owned);
    return w.editions.some((e) => e.owned && (language === "all" || e.language === language));
  });

  return (
    <>
      <div className="page-head">
        <h1>{t.library.title}</h1>
        <div className="actions">
          <ScanLink />
          <Link className="button primary" to="/biblioteca/nuevo">{t.library.add}</Link>
        </div>
      </div>
      <input className="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder={t.library.search} aria-label={t.library.search} />
      <div className="chips" role="group" aria-label={t.library.filter}>
        {(["all", ...LANGUAGES, "missing"] as const).map((l) => (
          <button key={l} aria-pressed={language === l} onClick={() => setLanguage(l)}>
            {l === "all" || l === "missing" ? t.library[l] : t.bookLanguage[l]}
          </button>
        ))}
      </div>
      <p className="muted">{t.sample}</p>
      {error && <p className="error" role="alert">{t.errors[error.code]}</p>}
      {!visible ? (
        !error && <p className="muted">{t.loading}</p>
      ) : visible.length === 0 ? (
        <p className="empty">{query || language !== "all" ? t.library.noMatches : t.library.empty}</p>
      ) : (
        <ul className="grid">
          {visible.map((work) => {
            const owned = work.editions.filter((e) => e.owned);
            const edition =
              owned.find((e) => e.language === language) ?? primaryEdition(work);
            return (
              <li key={work.id}>
                <Link to={`/biblioteca/${work.id}`}>
                  <Cover edition={edition} author={work.author} />
                  <strong>{edition.title}</strong>
                  <span className="muted">{work.author}</span>
                  <span className="tags">
                    {LANGUAGES.filter((l) => owned.some((e) => e.language === l)).map((l) => (
                      <span key={l}>{t.bookLanguage[l]}</span>
                    ))}
                    {owned.length === 0 && <span>{t.book.notOwned}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Shown only when the server can read photos. */
function ScanLink() {
  const { t } = useI18n();
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    api.features().then((f) => setEnabled(f.scan), () => {});
  }, []);
  return enabled ? <Link className="button" to="/biblioteca/foto"><Camera size={18} aria-hidden="true" /> {t.scan.title}</Link> : null;
}

export function NewBook() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [edition, setEdition] = useState(editionDraft());
  const [work, setWork] = useState(workDraft());
  const [chosen, setChosen] = useState<BookMatch | null>(null);

  function choose(match: BookMatch) {
    if (match.workId) return navigate(`/biblioteca/${match.workId}`);
    setChosen(match);
    setEdition(editionDraft({
      title: match.title, language: match.language ?? "es", publisher: match.publisher,
      translator: null, isbn: match.isbn, coverUrl: match.coverUrl, owned: true,
    }));
    setWork({ ...workDraft(), author: match.author ?? "" });
  }

  return (
    <>
      <div className="page-head">
        <h1>{t.form.newBook}</h1>
        <ScanLink />
      </div>
      <LookupBox onChoose={choose} onSearch={() => setChosen(null)} hidden={chosen !== null} />
      <FormCard
        key={chosen?.isbn ?? chosen?.title ?? "manual"}
        heading={chosen ? t.lookup.chosen : t.lookup.manual}
        onCancel={() => navigate("/biblioteca")}
        onSubmit={async () => {
          const saved = await api.createWork({ ...toWorkInput(work), edition: toEditionInput(edition) });
          navigate(`/biblioteca/${saved.id}`, { replace: true });
        }}
      >
        {chosen && <div className="chosen"><Cover edition={edition} author={work.author} /></div>}
        <EditionFields value={edition} onChange={setEdition} />
        <WorkFields value={work} onChange={setWork} />
      </FormCard>
    </>
  );
}

const SOURCES = {
  openLibrary: ["Open Library", "https://openlibrary.org"],
  googleBooks: ["Google Books", "https://books.google.com"],
} as const;

function LookupBox(props: { onChoose: (match: BookMatch) => void; onSearch: () => void; hidden: boolean }) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<BookMatch[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [searching, setSearching] = useState(false);

  async function search(e: FormEvent) {
    e.preventDefault();
    props.onSearch();
    setError(null);
    setMatches(null);
    setSearching(true);
    try {
      setMatches(await api.lookup(query));
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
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
          <button type="submit" className="primary" disabled={searching}>{searching ? t.lookup.searching : t.lookup.search}</button>
        </div>
        <p className="muted">{t.lookup.hint}</p>
      </form>
      {error && <p className="error" role="alert">{t.errors[error.code]}</p>}
      {matches?.length === 0 && <p role="status">{t.lookup.none}</p>}
      {matches && matches.length > 0 && !props.hidden && (
        <>
          <ul className="matches">
            {matches.map((m, i) => (
              <li key={i}>
                <button onClick={() => props.onChoose(m)}>
                  <Cover edition={m} author={m.author} />
                  <span>
                    <strong>{m.title}</strong>
                    <span className="muted">{[m.author, m.publisher, m.language && t.bookLanguage[m.language]].filter(Boolean).join(" · ")}</span>
                    {m.workId && <span className="status owned">{t.lookup.inLibrary}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="muted">
            {t.lookup.source} <a href={SOURCES[matches[0].source][1]} target="_blank" rel="noreferrer">{SOURCES[matches[0].source][0]}</a>
          </p>
        </>
      )}
    </section>
  );
}
