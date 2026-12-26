import { useState } from "react";
import { House, Pencil, Plus } from "lucide-react";
import { useLocation, useParams } from "react-router-dom";
import { primaryEdition, type Edition, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { Story } from "../components/Story";
import { AmazonLink, AmazonNotice } from "../components/AmazonLink";
import { Back } from "../components/Back";
import { Cover } from "../components/Cover";
import { IconLink } from "../components/IconButton";
import { LibraryLink } from "../components/LibraryLink";
import { GetBook } from "../components/GetBook";
import { ErrorNote } from "../components/ErrorNote";
import { Loading } from "../components/Loading";
import { useDescribe } from "../components/useDescribe";
import { useFamily } from "../family";
import { useI18n } from "../i18n";
import { Flag } from "../components/Flag";

export function BookPage() {
  const { id = "" } = useParams();
  const { t, locale } = useI18n();
  const { family, checked, error: unreachable } = useFamily();
  const work = family?.works.find((w) => w.id === id);
  const [error, setError] = useState<ApiError | null>(null);

  const from: string | undefined = useLocation().state?.from;
  const base = `/biblioteca/${id}`;
  const back = (
    <Back to={from ?? "/biblioteca"} action={work && <IconLink icon={Pencil} label={t.book.edit} to={`${base}/editar`} />}>
      {!from ? t.library.back : from.startsWith("/explorar") ? t.explore.back : t.discover.back}
    </Back>
  );
  if (!work) {
    return <>{back}{checked ? <p className="error" role="alert">{t.library.notFound}</p> : unreachable ? <ErrorNote error={unreachable} /> : <Loading />}</>;
  }

  const main = primaryEdition(work);
  /** Changes at once, and goes back if it could not be saved. */
  const own = (edition: Edition) => {
    setError(null);
    api.updateEdition(id, edition.id, { ...edition, owned: !edition.owned }).catch((err) => setError(toApiError(err)));
  };

  // How to get it, large, while they have it in no language: in theirs if there is one.
  const toGet = work.editions.some((e) => e.owned) ? undefined : (work.editions.find((e) => e.language === locale) ?? main);

  return (
    <>
      {back}
      <ErrorNote error={error ?? unreachable} />
      <div className="book">
        <div className="book-head">
          <Cover edition={main} author={work.author} />
          <div>
            <h1 lang={main.language}>{main.title}</h1>
            {work.author && <p className="byline">{work.author}</p>}
            {work.illustrator && work.illustrator !== work.author && <p className="muted">{t.book.illustrator}: {work.illustrator}</p>}
            {(work.ageMin !== null || work.ageMax !== null) && <p className="muted">{t.book.ages(work.ageMin, work.ageMax)}</p>}
            {work.originalLanguage && <p className="muted">{t.book.originalLanguage}: {t.bookLanguage[work.originalLanguage].toLowerCase()}</p>}
          </div>
          {work.notes && <p className="notes">{work.notes}</p>}
        </div>

        <div className="book-body">
          {toGet && <GetBook work={work} edition={toGet} />}
          <About key={work.id} work={work} />
          <section className="card">
            <div className="page-head">
              <h2>{t.book.editions}</h2>
              <IconLink icon={Plus} label={t.book.addEdition} to={`${base}/ediciones/nueva`} />
            </div>
            <ul className="book-editions">
              {work.editions.map((e) => (
                <li key={e.id}>
                  <div>
                    <strong lang={e.language}>{e.title}</strong>
                    <p className="muted byline">
                      <Flag language={e.language} label={t.bookLanguage[e.language]} />{" "}
                      {[e.publisher, e.translator && `${t.book.translator}: ${e.translator}`, e.isbn && `ISBN ${e.isbn}`]
                        .filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <IconLink icon={Pencil} label={`${t.book.editEdition}: ${e.title}`} to={`${base}/ediciones/${e.id}`} />
                  <div className="edition-actions">
                    <button className="own" aria-pressed={e.owned} aria-label={`${t.book.owned}: ${e.title}`} onClick={() => own(e)}>
                      <House size={16} aria-hidden="true" /> {e.owned ? t.book.owned : t.book.notOwned}
                    </button>
                    {!e.owned && e !== toGet && <LibraryLink work={work} edition={e} short />}
                    {!e.owned && e !== toGet && <AmazonLink work={work} edition={e} />}
                  </div>
                </li>
              ))}
            </ul>
            {work.editions.some((e) => !e.owned && e !== toGet) && <AmazonNotice />}
          </section>
        </div>
      </div>
    </>
  );
}

function About({ work }: { work: Work }) {
  const ai = useDescribe(work);
  return (
    <>
      <Story work={work} ai={ai} />
    </>
  );
}
