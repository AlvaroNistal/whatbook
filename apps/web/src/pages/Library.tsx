import { useMemo, useState } from "react";
import { Camera } from "lucide-react";
import { Link } from "react-router-dom";
import { LANGUAGES, primaryEdition, searchWorks, type Language } from "@whatbook/shared";
import { Cover } from "../components/Cover";
import { ErrorNote } from "../components/ErrorNote";
import { Loading } from "../components/Loading";
import { useFamily } from "../family";
import { useI18n } from "../i18n";
import { Flag } from "../components/Flag";

export function Library() {
  const { t } = useI18n();
  const { family, error } = useFamily();
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState<Language | "all" | "missing">("all");

  // The whole library is already here, so searching never waits for the network.
  const found = useMemo(() => family && searchWorks(family.works, query), [family, query]);
  const visible = found?.filter((w) => {
    if (language === "missing") return !w.editions.some((e) => e.owned);
    return w.editions.some((e) => e.owned && (language === "all" || e.language === language));
  });

  return (
    <>
      <div className="page-head">
        <h1>{t.library.title}</h1>
        <Link className="library-add" to="/biblioteca/nuevo" state={{ camera: true }} aria-label={t.library.add} title={t.library.add}><Camera size={22} aria-hidden="true" /></Link>
      </div>
      <input className="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder={t.library.search} aria-label={t.library.search} />
      <div className="chips slide" role="group" aria-label={t.library.filter}>
        {(["all", ...LANGUAGES, "missing"] as const).map((l) => (
          <button key={l} aria-pressed={language === l} onClick={() => setLanguage(l)}>
            {l === "all" || l === "missing" ? t.library[l] : <Flag language={l} label={t.bookLanguage[l]} />}
          </button>
        ))}
      </div>
      <ErrorNote error={error} />
      {!visible ? (
        !error && <Loading />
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
                      <Flag key={l} language={l} label={t.bookLanguage[l]} />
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
