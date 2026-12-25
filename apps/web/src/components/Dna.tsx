import { useEffect, useState } from "react";
import { Pencil } from "lucide-react";
import { Link } from "react-router-dom";
import { FORMATS, GENRES, THEMES, TOPICS, TRAITS, type BookDna, type Work } from "@whatbook/shared";
import { dnaSentence } from "@whatbook/shared/src/phrases";
import { api, ApiError } from "../api";
import { useI18n } from "../i18n";
import { Choices, Pills } from "./Choices";
import { IconLink } from "./IconButton";
import { TRAIT_ICONS, TraitBars } from "./TraitBars";

export function Dna({ work }: { work: Work }) {
  const { t, locale } = useI18n();
  const [canDescribe, setCanDescribe] = useState(false);
  const [describing, setDescribing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const dna = work.dna;
  const edit = `/biblioteca/${work.id}/adn`;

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

  return (
    <section className="card dna">
      <div className="page-head">
        <h2>{t.dna.title}</h2>
        {dna && <IconLink icon={Pencil} label={`${t.dna.edit}: ${t.dna.title}`} to={edit} />}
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
        <Link className="button" to={edit}>{canDescribe ? t.dna.byHand : t.dna.add}</Link>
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
      <fieldset>
        <legend>{t.dna.traits}</legend>
        {TRAITS.map((trait) => {
          const Icon = TRAIT_ICONS[trait];
          const level = value.traits[trait];
          return (
            <label key={trait} className="slider trait">
              <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
              <span>{t.traitsShort[trait]}</span>
              <span className="muted">{t.levels[level]}</span>
              <input name={trait} type="range" min={0} max={3} step={1} value={level} aria-label={t.traits[trait]} aria-valuetext={t.levels[level]}
                onChange={(e) => set({ traits: { ...value.traits, [trait]: Number(e.target.value) } })} />
            </label>
          );
        })}
      </fieldset>
    </>
  );
}
