import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  EXPOSURES, LANGUAGES, primaryEdition, READING_LEVELS, STYLES, summarizeFavourites, TOPICS,
  type Child, type ChildInput, type LanguageProfile, type Work,
} from "@whatbook/shared";
import { api, ApiError } from "../api";
import { Choices, Pills } from "../components/Choices";
import { Cover } from "../components/Cover";
import { FormCard } from "../components/Forms";
import { History } from "../components/History";
import { useI18n } from "../i18n";
import { YourData } from "./Access";

const ageOf = (child: Child) => new Date().getFullYear() - child.birthYear;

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
      {error && <p className="error" role="alert">{t.errors[error.code]}</p>}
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
      <YourData />
    </>
  );
}

export function NewChild() {
  const navigate = useNavigate();
  const { data: works, error } = useLoad(() => api.listWorks(""), "new-child");
  const { t } = useI18n();
  if (!works) return <p className={error ? "error" : "muted"}>{error ? t.errors[error.code] : t.loading}</p>;
  return (
    <ChildForm
      works={works}
      onCancel={() => navigate("/familia")}
      onSave={async (input) => {
        const saved = await api.createChild(input);
        navigate(`/familia/${saved.id}`, { replace: true });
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

  const back = <Link className="back" to="/familia">← {t.family.back}</Link>;
  if (!data) {
    return <>{back}<p className={error ? "error" : "muted"}>{!error ? t.loading : error.code === "notFound" ? t.family.notFound : t.errors[error.code]}</p></>;
  }
  const [child, works] = data;

  if (editing) {
    return (
      <ChildForm
        child={child}
        works={works}
        onCancel={() => setEditing(false)}
        onSave={async (input) => {
          setData([await api.updateChild(child.id, input), works]);
          setEditing(false);
        }}
      />
    );
  }

  const favourites = works.filter((w) => child.favouriteWorkIds.includes(w.id));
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
      {error && <p className="error" role="alert">{t.errors[error.code]}</p>}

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

function ChildForm({ child, works, onSave, onCancel }: {
  child?: Child;
  works: Work[];
  onSave: (input: ChildInput) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<ChildInput>(
    child ?? {
      nickname: "",
      birthYear: new Date().getFullYear() - 5,
      languages: { es: { exposure: "dominant", reading: "notYet" }, en: { exposure: "occasional", reading: "notYet" } },
      interests: [],
      styles: [],
      favouriteWorkIds: [],
      favouriteAuthors: [],
      notes: null,
    },
  );
  const [authors, setAuthors] = useState(draft.favouriteAuthors.join(", "));
  const set = (patch: Partial<ChildInput>) => setDraft((d) => ({ ...d, ...patch }));
  const setLanguage = (l: "es" | "en", patch: Partial<LanguageProfile>) =>
    set({ languages: { ...draft.languages, [l]: { ...draft.languages[l], ...patch } } });
  const titles = new Map(works.map((w) => [w.id, primaryEdition(w).title]));

  return (
    <FormCard
      heading={child ? t.family.edit : t.family.add}
      onCancel={onCancel}
      onSubmit={() => onSave({ ...draft, favouriteAuthors: authors.split(",").map((a) => a.trim()).filter(Boolean) })}
    >
      <div className="row">
        <label>
          {t.family.nickname}
          <input name="nickname" value={draft.nickname} onChange={(e) => set({ nickname: e.target.value })} required maxLength={40} />
        </label>
        <label>
          {t.family.birthYear}
          <input name="birthYear" type="number" min={new Date().getFullYear() - 18} max={new Date().getFullYear()} value={draft.birthYear}
            onChange={(e) => set({ birthYear: Number(e.target.value) })} required />
        </label>
      </div>
      {LANGUAGES.map((l) => (
        <fieldset key={l}>
          <legend>{t.bookLanguage[l]}</legend>
          <div className="row">
            <label>
              {t.family.exposure}
              <select value={draft.languages[l].exposure} onChange={(e) => setLanguage(l, { exposure: e.target.value as LanguageProfile["exposure"] })}>
                {EXPOSURES.map((v) => <option key={v} value={v}>{t.family.exposures[v]}</option>)}
              </select>
            </label>
            <label>
              {t.family.reading}
              <select value={draft.languages[l].reading} onChange={(e) => setLanguage(l, { reading: e.target.value as LanguageProfile["reading"] })}>
                {READING_LEVELS.map((v) => <option key={v} value={v}>{t.family.readings[v]}</option>)}
              </select>
            </label>
          </div>
        </fieldset>
      ))}
      <Choices legend={t.family.interests} options={TOPICS} label={(v) => t.topics[v]} value={draft.interests} onChange={(interests) => set({ interests })} />
      <Choices legend={t.family.styles} options={STYLES} label={(v) => t.traits[v]} value={draft.styles}
        onChange={(styles) => set({ styles: styles as ChildInput["styles"] })} />
      <Choices legend={t.family.favourites} options={works.map((w) => w.id)} label={(id) => titles.get(id)!} value={draft.favouriteWorkIds}
        onChange={(favouriteWorkIds) => set({ favouriteWorkIds })} />
      <label>
        {t.family.favouriteAuthors}
        <input name="favouriteAuthors" value={authors} onChange={(e) => setAuthors(e.target.value)} />
      </label>
      <label>
        {t.family.notes}
        <textarea name="notes" rows={3} maxLength={2000} value={draft.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} />
      </label>
    </FormCard>
  );
}
