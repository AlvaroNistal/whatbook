import { useEffect, useState } from "react";
import { Pencil } from "lucide-react";
import { FORMATS, GENRES, THEMES, TOPICS, TRAITS, type BookDna, type Work } from "@whatbook/shared";
import { dnaSentence } from "@whatbook/shared/src/phrases";
import { api, ApiError } from "../api";
import { useI18n } from "../i18n";
import { Choices, Pills } from "./Choices";
import { FormCard, toWorkInput, workDraft } from "./Forms";
import { IconButton } from "./IconButton";
import { TraitBars } from "./TraitBars";

const BLANK: BookDna = {
  genre: "story",
  format: "readAloud",
  topics: [],
  themes: [],
  traits: Object.fromEntries(TRAITS.map((t) => [t, 0])) as BookDna["traits"],
  source: "parent",
};

export function Dna({ work }: { work: Work }) {
  const { t, locale } = useI18n();
  const [draft, setDraft] = useState<BookDna | null>(null);
  const [canDescribe, setCanDescribe] = useState(false);
  const [describing, setDescribing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const dna = work.dna;

  useEffect(() => {
    api.features().then((f) => setCanDescribe(f.describe), () => {});
  }, []);

  /** Only ever runs when a parent taps the button: each new book costs a model call. */
  async function describe() {
    setError(null);
    setDescribing(true);
    try {
      await api.describeWork(work.id);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
    } finally {
      setDescribing(false);
    }
  }

  if (draft) {
    return (
      <FormCard
        heading={t.dna.title}
        onCancel={() => setDraft(null)}
        onSubmit={async () => {
          await api.updateWork(work.id, { ...toWorkInput(workDraft(work)), dna: { ...draft, source: "parent" } });
          setDraft(null);
        }}
      >
        <DnaFields value={draft} onChange={setDraft} />
      </FormCard>
    );
  }

  return (
    <section>
      <div className="page-head">
        <h2>{t.dna.title}</h2>
        {dna && <IconButton icon={Pencil} label={`${t.dna.edit}: ${t.dna.title}`} onClick={() => setDraft(dna)} />}
      </div>
      {!dna ? (
        <p className="muted">{t.dna.none}</p>
      ) : (
        <>
          <p>{dnaSentence(dna, t, locale)}</p>
          <TraitBars traits={dna.traits} />
          <Pills items={[t.genres[dna.genre], t.formats[dna.format], ...dna.topics.map((v) => t.topics[v]), ...dna.themes.map((v) => t.themes[v])]} />
          <p className="muted small">{t.dna[dna.source]}</p>
        </>
      )}
      {error && !dna && <p className="error" role="alert">{t.errors[error.code]}</p>}
      {!dna && <div className="actions">
        {canDescribe && error?.code !== "aiUnknown" && (
          <button className="primary" onClick={describe} disabled={describing}>{describing ? t.dna.describing : t.dna.describe}</button>
        )}
        <button onClick={() => setDraft(BLANK)} disabled={describing}>{canDescribe ? t.dna.byHand : t.dna.add}</button>
      </div>}
    </section>
  );
}

export function DnaFields({ value, onChange }: { value: BookDna; onChange: (v: BookDna) => void }) {
  const { t } = useI18n();
  const set = (patch: Partial<BookDna>) => onChange({ ...value, ...patch });
  return (
    <>
      <div className="row">
        <label>
          {t.dna.genre}
          <select value={value.genre} onChange={(e) => set({ genre: e.target.value as BookDna["genre"] })}>
            {GENRES.map((g) => <option key={g} value={g}>{t.genres[g]}</option>)}
          </select>
        </label>
        <label>
          {t.dna.format}
          <select value={value.format} onChange={(e) => set({ format: e.target.value as BookDna["format"] })}>
            {FORMATS.map((f) => <option key={f} value={f}>{t.formats[f]}</option>)}
          </select>
        </label>
      </div>
      <Choices legend={t.dna.topics} options={TOPICS} label={(v) => t.topics[v]} value={value.topics} onChange={(topics) => set({ topics })} />
      <Choices legend={t.dna.themes} options={THEMES} label={(v) => t.themes[v]} value={value.themes} onChange={(themes) => set({ themes })} />
      <div className="row">
        {TRAITS.map((trait) => (
          <label key={trait}>
            {t.traits[trait]}
            <select name={trait} value={value.traits[trait]} onChange={(e) => set({ traits: { ...value.traits, [trait]: Number(e.target.value) } })}>
              {t.levels.map((level, i) => <option key={i} value={i}>{level}</option>)}
            </select>
          </label>
        ))}
      </div>
    </>
  );
}
