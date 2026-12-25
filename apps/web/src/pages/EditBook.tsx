import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { primaryEdition, type Edition, type Work } from "@whatbook/shared";
import { BLANK_DNA, editionDraft, toEditionInput, toWorkInput, workDraft } from "@whatbook/shared/src/drafts";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { Back } from "../components/Back";
import { DnaFields } from "../components/Dna";
import { ErrorNote } from "../components/ErrorNote";
import { EditionFields, EditScreen, WorkFields } from "../components/Forms";
import { Loading } from "../components/Loading";
import { ReportPlot } from "../components/ReportPlot";
import { useFamily } from "../family";
import { useI18n } from "../i18n";

/** Everything about a book that can be edited, each on its own screen. */
export function EditBook({ part }: { part: "work" | "dna" | "edition" }) {
  const { id = "", edition: editionId } = useParams();
  const { t } = useI18n();
  const navigate = useNavigate();
  const { key } = useLocation();
  const { family, checked, error } = useFamily();
  const work = family?.works.find((w) => w.id === id);
  const edition = work?.editions.find((e) => e.id === editionId);
  const isNew = editionId === "nueva";

  if (!work || (part === "edition" && !isNew && !edition)) {
    return (
      <>
        <Back to={work ? `/biblioteca/${id}` : "/biblioteca"}>{t.build.back}</Back>
        {checked ? <p className="error" role="alert">{t.library.notFound}</p> : error ? <ErrorNote error={error} /> : <Loading />}
      </>
    );
  }
  /** Back to the book, as it was left. Opened directly, there is nothing to go back to. */
  const close = () => (key === "default" ? navigate(`/biblioteca/${id}`, { replace: true }) : navigate(-1));
  if (part === "work") return <EditWork work={work} onClose={close} />;
  if (part === "dna") return <EditDna work={work} onClose={close} />;
  return <EditEdition work={work} edition={edition} onClose={close} />;
}

function EditWork({ work, onClose }: { work: Work; onClose: () => void }) {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(workDraft(work, locale));
  return (
    <EditScreen heading={t.book.edit} onClose={onClose}
      onSubmit={async () => {
        await api.updateWork(work.id, toWorkInput(draft, work, locale));
        onClose();
      }}
      after={<Remove label={t.book.remove} question={t.book.confirmRemove(primaryEdition(work).title)} action={async () => {
        await api.deleteWork(work.id);
        navigate("/biblioteca", { replace: true });
      }} />}>
      <WorkFields value={draft} onChange={setDraft} report={<ReportPlot work={work} />} />
    </EditScreen>
  );
}

function EditDna({ work, onClose }: { work: Work; onClose: () => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(work.dna ?? BLANK_DNA);
  return (
    <EditScreen heading={t.dna.title} onClose={onClose} onSubmit={async () => {
      await api.updateWork(work.id, { dna: { ...draft, source: "parent" } });
      onClose();
    }}>
      <DnaFields value={draft} onChange={setDraft} />
    </EditScreen>
  );
}

function EditEdition({ work, edition, onClose }: { work: Work; edition?: Edition; onClose: () => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(editionDraft(edition));
  return (
    <EditScreen heading={edition ? t.book.editEdition : t.book.addEdition} onClose={onClose}
      onSubmit={async () => {
        const input = toEditionInput(draft);
        await (edition ? api.updateEdition(work.id, edition.id, input) : api.addEdition(work.id, input));
        onClose();
      }}
      // A book always keeps one edition.
      after={edition && work.editions.length > 1 && (
        <Remove label={t.book.removeEdition} question={t.book.confirmRemoveEdition(edition.title)} action={async () => {
          await api.deleteEdition(work.id, edition.id);
          onClose();
        }} />
      )}>
      <EditionFields value={draft} onChange={setDraft} />
    </EditScreen>
  );
}

function Remove({ label, question, action }: { label: string; question: string; action: () => Promise<void> }) {
  const [error, setError] = useState<ApiError | null>(null);
  return (
    <div className="danger-zone">
      <ErrorNote error={error} />
      <button type="button" className="danger" onClick={() => window.confirm(question) && action().catch((err) => setError(toApiError(err)))}>
        <Trash2 size={18} aria-hidden="true" /> {label}
      </button>
    </div>
  );
}
