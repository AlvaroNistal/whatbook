import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { primaryEdition, type Edition, type Work } from "@whatbook/shared";
import { api, ApiError } from "../api";
import { Back } from "../components/Back";
import { Cover } from "../components/Cover";
import { editionDraft, EditionFields, FormCard, toEditionInput, toWorkInput, workDraft, WorkFields } from "../components/Forms";
import { Dna } from "../components/Dna";
import { LibraryLink } from "../components/LibraryLink";
import { ErrorNote } from "../components/ErrorNote";
import { useI18n } from "../i18n";

type Editing = { kind: "work" } | { kind: "edition"; edition?: Edition } | null;

export function BookPage() {
  const { id = "" } = useParams();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [work, setWork] = useState<Work | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [editing, setEditing] = useState<Editing>(null);

  useEffect(() => {
    api.getWork(id).then(setWork, setError);
  }, [id]);

  const from: string | undefined = useLocation().state?.from;
  const back = <Back to={from ?? "/biblioteca"}>{from ? t.discover.back : t.library.back}</Back>;
  if (error && !work) {
    return <>{back}<p className="error" role="alert">{error.code === "notFound" ? t.library.notFound : t.errors[error.code]}</p></>;
  }
  if (!work) return <p className="muted">{t.loading}</p>;

  const main = primaryEdition(work);
  const done = (updated: Work) => {
    setWork(updated);
    setEditing(null);
  };

  return (
    <>
      {back}
      <div className="book-head">
        <Cover edition={main} author={work.author} />
        <div>
          <h1>{main.title}</h1>
          {work.author && <p className="byline">{work.author}</p>}
          <dl>
            {work.illustrator && <><dt>{t.book.illustrator}</dt><dd>{work.illustrator}</dd></>}
            {work.originalLanguage && <><dt>{t.book.originalLanguage}</dt><dd>{t.bookLanguage[work.originalLanguage]}</dd></>}
          </dl>
          {(work.ageMin !== null || work.ageMax !== null) && <p className="muted">{t.book.ages(work.ageMin, work.ageMax)}</p>}
          {work.notes && <p className="notes">{work.notes}</p>}
          <button onClick={() => setEditing({ kind: "work" })}>{t.book.edit}</button>
        </div>
      </div>

      <ErrorNote error={error} />

      {editing?.kind === "work" && <EditWork work={work} onDone={done} onCancel={() => setEditing(null)} />}

      <Dna work={work} onSaved={setWork} />

      <h2>{t.book.editions}</h2>
      <ul className="editions">
        {work.editions.map((e) => (
          <li key={e.id} className="card">
            <div>
              <strong>{e.title}</strong>
              <div className="muted">
                {[t.bookLanguage[e.language], e.publisher, e.translator && `${t.book.translator}: ${e.translator}`, e.isbn && `ISBN ${e.isbn}`]
                  .filter(Boolean).join(" · ")}
              </div>
              <span className={e.owned ? "status owned" : "status"}>{e.owned ? t.book.owned : t.book.notOwned}</span>
            </div>
            <div className="actions">
              {!e.owned && <LibraryLink work={work} edition={e} />}
              <button onClick={() => setEditing({ kind: "edition", edition: e })}>{t.book.editEdition}</button>
              {work.editions.length > 1 && (
                <button className="danger" onClick={() => {
                  if (window.confirm(t.book.confirmRemoveEdition(e.title))) api.deleteEdition(work.id, e.id).then(done, setError);
                }}>{t.book.removeEdition}</button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {editing?.kind === "edition" ? (
        <EditEdition key={editing.edition?.id ?? "new"} work={work} edition={editing.edition} onDone={done} onCancel={() => setEditing(null)} />
      ) : (
        <button onClick={() => setEditing({ kind: "edition" })}>{t.book.addEdition}</button>
      )}

      <div className="danger-zone">
        <button className="danger" onClick={() => {
          if (window.confirm(t.book.confirmRemove(main.title))) api.deleteWork(work.id).then(() => navigate("/biblioteca"), setError);
        }}>{t.book.remove}</button>
      </div>
    </>
  );
}

function EditWork({ work, onDone, onCancel }: { work: Work; onDone: (w: Work) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(workDraft(work));
  return (
    <FormCard heading={t.book.edit} onCancel={onCancel} onSubmit={async () => onDone(await api.updateWork(work.id, toWorkInput(draft)))}>
      <WorkFields value={draft} onChange={setDraft} />
    </FormCard>
  );
}

function EditEdition({ work, edition, onDone, onCancel }: { work: Work; edition?: Edition; onDone: (w: Work) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(editionDraft(edition));
  return (
    <FormCard
      heading={edition ? edition.title : t.book.addEdition}
      onCancel={onCancel}
      onSubmit={async () => {
        const input = toEditionInput(draft);
        onDone(edition ? await api.updateEdition(work.id, edition.id, input) : await api.addEdition(work.id, input));
      }}
    >
      <EditionFields value={draft} onChange={setDraft} />
    </FormCard>
  );
}
