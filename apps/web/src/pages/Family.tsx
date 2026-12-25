import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ageOf, LANGUAGES, primaryEdition, summarizeFavourites } from "@whatbook/shared";
import { api, ApiError } from "../api";
import { Back } from "../components/Back";
import { Pills } from "../components/Choices";
import { Cover } from "../components/Cover";
import { History } from "../components/History";
import { ProfileBuilder } from "../components/ProfileBuilder";
import { Settings } from "../components/Settings";
import { ErrorNote } from "../components/ErrorNote";
import { useI18n } from "../i18n";
import { YourData } from "./Access";

function useLoad<T>(load: () => Promise<T>, key: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => {
    let cancelled = false;
    load().then(
      (value) => !cancelled && setData(value),
      (err: ApiError) => !cancelled && setError(err),
    );
    return () => {
      cancelled = true;
    };
  }, [key]);
  return { data, setData, error, setError };
}

export function Family() {
  const { t } = useI18n();
  const { data: children, error } = useLoad(api.listChildren, "family");
  return (
    <>
      <div className="page-head">
        <h1>{t.family.title}</h1>
        <Link className="button primary" to="/familia/nuevo">{t.family.add}</Link>
      </div>
      <ErrorNote error={error} />
      {!children ? (
        !error && <p className="muted">{t.loading}</p>
      ) : children.length === 0 ? (
        <p className="empty">{t.family.empty}</p>
      ) : (
        <ul className="people">
          {children.map((child) => (
            <li key={child.id}>
              <Link className="card" to={`/familia/${child.id}`}>
                <span className="avatar" aria-hidden="true">{child.nickname[0]}</span>
                <span>
                  <strong>{child.nickname}</strong>
                  <span className="muted">{t.family.age(ageOf(child))}</span>
                  <Pills items={child.interests.map((i) => t.topics[i])} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Settings />
      <YourData />
    </>
  );
}

export function NewChild() {
  const [newId] = useState(() => crypto.randomUUID());
  const navigate = useNavigate();
  const { data: works, error } = useLoad(() => api.listWorks(""), "new-child");
  const { t } = useI18n();
  if (!works) return <p className={error ? "error" : "muted"}>{error ? t.errors[error.code] : t.loading}</p>;
  return (
    <ProfileBuilder
      works={works}
      onCancel={() => navigate("/familia")}
      onSave={async (input) => {
        const saved = await api.createChild({ ...input, id: newId });
        // Straight to their first books.
        navigate(`/?para=${saved.id}`, { replace: true });
      }}
    />
  );
}

export function ChildPage() {
  const { id = "" } = useParams();
  const { t } = useI18n();
  const navigate = useNavigate();
  const { data, setData, error, setError } = useLoad(
    () => Promise.all([api.getChild(id), api.listWorks("")]),
    id,
  );
  const [editing, setEditing] = useState(false);

  const back = <Back to="/familia">{t.family.back}</Back>;
  if (!data) {
    return <>{back}<p className={error ? "error" : "muted"}>{!error ? t.loading : error.code === "notFound" ? t.family.notFound : t.errors[error.code]}</p></>;
  }
  const [child, works] = data;

  if (editing) {
    return (
      <ProfileBuilder
        child={child}
        works={works}
        onCancel={() => setEditing(false)}
        onSave={async (input) => {
          const saved = await api.updateChild(child.id, input);
          // New favourites may have added books.
          setData([saved, await api.listWorks("").catch(() => works)]);
          setEditing(false);
        }}
      />
    );
  }

  const favourites = works.filter((w) => child.favouriteWorkIds.includes(w.id));
  const undescribed = favourites.filter((w) => !w.dna);
  const summary = summarizeFavourites(favourites.map((w) => w.dna));
  const shared = [
    ...summary.topics.map((v) => t.topics[v]),
    ...summary.themes.map((v) => t.themes[v]),
    ...summary.traits.map((v) => t.traits[v]),
  ];

  return (
    <>
      {back}
      <div className="page-head">
        <h1>{child.nickname}</h1>
        <button onClick={() => setEditing(true)}>{t.family.edit}</button>
      </div>
      <p className="muted">{t.family.age(ageOf(child))}</p>
      <ErrorNote error={error} />

      <h2>{t.family.languages}</h2>
      <div className="row">
        {LANGUAGES.map((l) => (
          <div className="card language" key={l}>
            <strong>{t.bookLanguage[l]}</strong>
            <dl>
              <dt>{t.family.exposure}</dt><dd>{t.family.exposures[child.languages[l].exposure]}</dd>
              <dt>{t.family.reading}</dt><dd>{t.family.readings[child.languages[l].reading]}</dd>
            </dl>
          </div>
        ))}
      </div>

      <h2>{t.family.interests}</h2>
      <Pills items={child.interests.map((v) => t.topics[v])} />
      <h2>{t.family.styles}</h2>
      <Pills items={child.styles.map((v) => t.traits[v])} />

      {child.avoid && child.avoid.length > 0 && (
        <><h2>{t.build.avoid}</h2><Pills items={child.avoid.map((v) => (v === "scary" ? t.build.scary : t.topics[v]))} /></>
      )}

      <h2>{t.family.favourites}</h2>
      {favourites.length === 0 ? (
        <p className="muted">{t.family.noFavourites}</p>
      ) : (
        <ul className="grid">
          {favourites.map((work) => {
            const edition = primaryEdition(work);
            return (
              <li key={work.id}>
                <Link to={`/biblioteca/${work.id}`}>
                  <Cover edition={edition} author={work.author} />
                  <strong>{edition.title}</strong>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <h2>{t.family.pattern}</h2>
      {undescribed.length > 0 && (
        <p className="muted">
          {t.family.undescribed} {undescribed.map((w, i) => <span key={w.id}>{i > 0 && ", "}<Link to={`/biblioteca/${w.id}`}>{primaryEdition(w).title}</Link></span>)}
        </p>
      )}
      {summary.books < 2 ? <p className="muted">{t.family.needMore}</p> : shared.length ? <Pills items={shared} /> : <p className="muted">{t.family.noPattern}</p>}

      {child.favouriteAuthors.length > 0 && <><h2>{t.family.authors}</h2><p>{child.favouriteAuthors.join(", ")}</p></>}
      {child.notes && <><h2>{t.family.notes}</h2><p className="notes">{child.notes}</p></>}

      <History childId={child.id} works={works} />

      <div className="danger-zone">
        <button className="danger" onClick={() => {
          if (window.confirm(t.family.confirmRemove(child.nickname))) {
            api.deleteChild(child.id).then(() => navigate("/familia"), setError);
          }
        }}>{t.family.remove}</button>
      </div>
    </>
  );
}
