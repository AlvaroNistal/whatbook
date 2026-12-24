import { useState, type FormEvent, type ReactNode } from "react";
import { LANGUAGES, type EditionInput, type Language, type WorkInput } from "@whatbook/shared";
import { ApiError } from "../api";
import { useI18n } from "../i18n";

export interface EditionDraft {
  title: string;
  language: Language;
  publisher: string;
  translator: string;
  isbn: string;
  /** Comes from the catalogue; not typed by hand. */
  coverUrl: string | null;
  owned: boolean;
}
export interface WorkDraft {
  author: string;
  illustrator: string;
  originalLanguage: Language | "";
  ageMin: string;
  ageMax: string;
  notes: string;
  /** Edited separately on the book page; carried through unchanged. */
  dna: WorkInput["dna"];
}

export const editionDraft = (e?: EditionInput): EditionDraft => ({
  title: e?.title ?? "",
  language: e?.language ?? "es",
  publisher: e?.publisher ?? "",
  translator: e?.translator ?? "",
  isbn: e?.isbn ?? "",
  coverUrl: e?.coverUrl ?? null,
  owned: e?.owned ?? true,
});
export const workDraft = (w?: WorkInput): WorkDraft => ({
  author: w?.author ?? "",
  illustrator: w?.illustrator ?? "",
  originalLanguage: w?.originalLanguage ?? "",
  ageMin: w?.ageMin?.toString() ?? "",
  ageMax: w?.ageMax?.toString() ?? "",
  notes: w?.notes ?? "",
  dna: w?.dna ?? null,
});

export const toEditionInput = (d: EditionDraft): EditionInput => ({
  ...d,
  publisher: d.publisher || null,
  translator: d.translator || null,
  isbn: d.isbn || null,
});
export const toWorkInput = (d: WorkDraft): WorkInput => ({
  author: d.author || null,
  illustrator: d.illustrator || null,
  originalLanguage: d.originalLanguage || null,
  ageMin: d.ageMin === "" ? null : Number(d.ageMin),
  ageMax: d.ageMax === "" ? null : Number(d.ageMax),
  notes: d.notes || null,
  dna: d.dna,
});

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

export function WorkFields({ value, onChange }: { value: WorkDraft; onChange: (v: WorkDraft) => void }) {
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
        {t.form.notes}
        <textarea name="notes" value={value.notes} onChange={(e) => set({ notes: e.target.value })} rows={3} maxLength={2000} />
      </label>
    </>
  );
}

/** Shared form shell: submit state and translated errors. */
export function FormCard(props: { heading: string; onSubmit: () => Promise<void>; onCancel: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await props.onSubmit();
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2>{props.heading}</h2>
      {props.children}
      {error && <p className="error" role="alert">{t.errors[error.code]}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={saving}>{saving ? t.form.saving : t.form.save}</button>
        <button type="button" onClick={props.onCancel} disabled={saving}>{t.form.cancel}</button>
      </div>
    </form>
  );
}
