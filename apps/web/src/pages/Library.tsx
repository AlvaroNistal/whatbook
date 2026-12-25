import { useEffect, useState } from "react";
import { Camera } from "lucide-react";
import { Link } from "react-router-dom";
import { LANGUAGES, primaryEdition, type Language, type Work } from "@whatbook/shared";
import { api, ApiError } from "../api";
import { Cover } from "../components/Cover";
import { ErrorNote } from "../components/ErrorNote";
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
        <Link className="button primary wide-only" to="/biblioteca/nuevo"><Camera size={18} aria-hidden="true" /> {t.library.add}</Link>
      </div>
      <input className="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder={t.library.search} aria-label={t.library.search} />
      <div className="chips slide" role="group" aria-label={t.library.filter}>
        {(["all", ...LANGUAGES, "missing"] as const).map((l) => (
          <button key={l} aria-pressed={language === l} onClick={() => setLanguage(l)}>
            {l === "all" || l === "missing" ? t.library[l] : t.bookLanguage[l]}
          </button>
        ))}
      </div>
      <ErrorNote error={error} />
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
