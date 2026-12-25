import { useState, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { LANGUAGES, type Language } from "@whatbook/shared";
import type { EditionDraft, WorkDraft } from "@whatbook/shared/src/drafts";
import { ApiError } from "../api";
import { ErrorNote } from "./ErrorNote";
import { IconButton } from "./IconButton";
import { useI18n } from "../i18n";

export function EditionFields({ value, onChange }: { value: EditionDraft; onChange: (v: EditionDraft) => void }) {
  const { t } = useI18n();
  const set = (patch: Partial<EditionDraft>) => onChange({ ...value, ...patch });
  return (
    <>
      <label>
        {t.form.title}
        <input name="title" value={value.title} onChange={(e) => set({ title: e.target.value })} required maxLength={200} />
      </label>
      <label>
        {t.form.language}
        <select name="language" value={value.language} onChange={(e) => set({ language: e.target.value as Language })}>
          {LANGUAGES.map((l) => <option key={l} value={l}>{t.bookLanguage[l]}</option>)}
        </select>
      </label>
      <div className="row">
        <label>
          {t.form.publisher}
          <input name="publisher" value={value.publisher} onChange={(e) => set({ publisher: e.target.value })} maxLength={200} />
        </label>
        <label>
          {t.form.translator}
          <input name="translator" value={value.translator} onChange={(e) => set({ translator: e.target.value })} maxLength={200} />
        </label>
      </div>
      <label>
        {t.form.isbn}
        <input name="isbn" value={value.isbn} onChange={(e) => set({ isbn: e.target.value })} inputMode="numeric" maxLength={20} />
      </label>
      <label className="check">
        <input name="owned" type="checkbox" checked={value.owned} onChange={(e) => set({ owned: e.target.checked })} />
        {t.form.owned}
      </label>
    </>
  );
}

export function WorkFields({ value, onChange, report }: { value: WorkDraft; onChange: (v: WorkDraft) => void; /** Under the summary. */ report?: ReactNode }) {
  const { t } = useI18n();
  const set = (patch: Partial<WorkDraft>) => onChange({ ...value, ...patch });
  return (
    <>
      <label>
        {t.form.author}
        <input name="author" value={value.author} onChange={(e) => set({ author: e.target.value })} maxLength={200} />
      </label>
      <label>
        {t.form.illustrator}
        <input name="illustrator" value={value.illustrator} onChange={(e) => set({ illustrator: e.target.value })} maxLength={200} />
      </label>
      <label>
        {t.form.originalLanguage}
        <select name="originalLanguage" value={value.originalLanguage} onChange={(e) => set({ originalLanguage: e.target.value as Language | "" })}>
          <option value="">{t.form.unknown}</option>
          {LANGUAGES.map((l) => <option key={l} value={l}>{t.bookLanguage[l]}</option>)}
        </select>
      </label>
      <div className="row">
        <label>
          {t.form.ageMin}
          <input name="ageMin" type="number" min={0} max={18} value={value.ageMin} onChange={(e) => set({ ageMin: e.target.value })} />
        </label>
        <label>
          {t.form.ageMax}
          <input name="ageMax" type="number" min={0} max={18} value={value.ageMax} onChange={(e) => set({ ageMax: e.target.value })} />
        </label>
      </div>
      <label>
        {t.plot.title}
        <textarea name="plot" value={value.plot} onChange={(e) => set({ plot: e.target.value })} rows={4} maxLength={1000} />
      </label>
      {report}
      <label>
        {t.form.notes}
        <textarea name="notes" value={value.notes} onChange={(e) => set({ notes: e.target.value })} rows={3} maxLength={2000} />
      </label>
    </>
  );
}

function useSubmit(action: () => Promise<void>) {
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
    } finally {
      setSaving(false);
    }
  }
  return { error, saving, submit };
}

/** Editing something is a screen of its own: close, title and save stay at the top. */
export function EditScreen(props: { heading: string; onSubmit: () => Promise<void>; onClose: () => void; children: ReactNode; /** What else can be done with it, like deleting it. */ after?: ReactNode }) {
  const { t } = useI18n();
  const { error, saving, submit } = useSubmit(props.onSubmit);
  return (
    <form className="edit" onSubmit={submit}>
      <div className="edit-bar">
        <IconButton icon={X} label={t.form.cancel} onClick={props.onClose} disabled={saving} />
        <h1>{props.heading}</h1>
        <button type="submit" className="primary" disabled={saving}>{saving ? t.form.saving : t.form.save}</button>
      </div>
      <ErrorNote error={error} />
      {props.children}
      {props.after}
    </form>
  );
}

/** A form inside a page, for the catalogue. */
export function FormCard(props: { heading: string; onSubmit: () => Promise<void>; onCancel: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const { error, saving, submit } = useSubmit(props.onSubmit);
  return (
    <form className="card form" onSubmit={submit}>
      <h2>{props.heading}</h2>
      {props.children}
      <ErrorNote error={error} />
      <div className="actions">
        <button type="submit" className="primary" disabled={saving}>{saving ? t.form.saving : t.form.save}</button>
        <button type="button" onClick={props.onCancel} disabled={saving}>{t.form.cancel}</button>
      </div>
    </form>
  );
}
