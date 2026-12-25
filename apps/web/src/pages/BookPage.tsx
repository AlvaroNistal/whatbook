import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { primaryEdition, type Edition, type Work } from "@whatbook/shared";
import { api, ApiError } from "../api";
import { Back } from "../components/Back";
import { Cover } from "../components/Cover";
import { editionDraft, EditionFields, FormCard, toEditionInput, toWorkInput, workDraft, WorkFields } from "../components/Forms";
import { Dna } from "../components/Dna";
import { IconButton } from "../components/IconButton";
import { LibraryLink } from "../components/LibraryLink";
import { ErrorNote } from "../components/ErrorNote";
import { Loading } from "../components/Loading";
import { useFamily } from "../family";
import { useI18n } from "../i18n";

type Editing = { kind: "work" } | { kind: "edition"; edition?: Edition } | null;

export function BookPage() {
  const { id = "" } = useParams();
  const { t } = useI18n();
  const navigate = useNavigate();
  const { family, checked, error: unreachable } = useFamily();
  const work = family?.works.find((w) => w.id === id);
  const [error, setError] = useState<ApiError | null>(null);
  const [editing, setEditing] = useState<Editing>(null);

  const from: string | undefined = useLocation().state?.from;
  const back = <Back to={from ?? "/biblioteca"}>{from ? t.discover.back : t.library.back}</Back>;
  if (!work) {
    return <>{back}{checked ? <p className="error" role="alert">{t.library.notFound}</p> : unreachable ? <ErrorNote error={unreachable} /> : <Loading />}</>;
  }

  const main = primaryEdition(work);
  const done = () => setEditing(null);

  return (
    <>
      {back}
      <div className="book-head">
        <Cover edition={main} author={work.author} />
        <div>
          <div className="page-head">
            <h1>{main.title}</h1>
            <IconButton icon={Pencil} label={t.book.edit} onClick={() => setEditing({ kind: "work" })} />
          </div>
          {work.author && <p className="byline">{work.author}</p>}
          <dl>
            {work.illustrator && <><dt>{t.book.illustrator}</dt><dd>{work.illustrator}</dd></>}
            {work.originalLanguage && <><dt>{t.book.originalLanguage}</dt><dd>{t.bookLanguage[work.originalLanguage]}</dd></>}
          </dl>
          {(work.ageMin !== null || work.ageMax !== null) && <p className="muted">{t.book.ages(work.ageMin, work.ageMax)}</p>}
          {work.notes && <p className="notes">{work.notes}</p>}
        </div>
      </div>

      <ErrorNote error={error ?? unreachable} />

      {editing?.kind === "work" && <EditWork work={work} onDone={done} onCancel={() => setEditing(null)} />}

      <Dna work={work} />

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
              {!e.owned && <LibraryLink work={work} edition={e} short />}
              <IconButton icon={Pencil} label={`${t.book.editEdition}: ${e.title}`} onClick={() => setEditing({ kind: "edition", edition: e })} />
              {work.editions.length > 1 && (
                <IconButton danger icon={Trash2} label={`${t.book.removeEdition}: ${e.title}`} onClick={() => {
                  if (window.confirm(t.book.confirmRemoveEdition(e.title))) api.deleteEdition(work.id, e.id).then(done, setError);
                }} />
              )}
            </div>
          </li>
        ))}
      </ul>

      {editing?.kind === "edition" ? (
        <EditEdition key={editing.edition?.id ?? "new"} work={work} edition={editing.edition} onDone={done} onCancel={() => setEditing(null)} />
      ) : (
        <button onClick={() => setEditing({ kind: "edition" })}><Plus size={18} aria-hidden="true" /> {t.book.addEdition}</button>
      )}

      <div className="danger-zone">
        <button className="danger" onClick={() => {
          if (window.confirm(t.book.confirmRemove(main.title))) api.deleteWork(work.id).then(() => navigate("/biblioteca"), setError);
        }}><Trash2 size={18} aria-hidden="true" /> {t.book.remove}</button>
      </div>
    </>
  );
}

function EditWork({ work, onDone, onCancel }: { work: Work; onDone: () => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(workDraft(work));
  return (
    <FormCard heading={t.book.edit} onCancel={onCancel} onSubmit={async () => {
      await api.updateWork(work.id, toWorkInput(draft));
      onDone();
    }}>
      <WorkFields value={draft} onChange={setDraft} />
    </FormCard>
  );
}

function EditEdition({ work, edition, onDone, onCancel }: { work: Work; edition?: Edition; onDone: () => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(editionDraft(edition));
  return (
    <FormCard
      heading={edition ? edition.title : t.book.addEdition}
      onCancel={onCancel}
      onSubmit={async () => {
        const input = toEditionInput(draft);
        await (edition ? api.updateEdition(work.id, edition.id, input) : api.addEdition(work.id, input));
        onDone();
      }}
    >
      <EditionFields value={draft} onChange={setDraft} />
    </FormCard>
  );
}
