import { Pencil } from "lucide-react";
import { Link } from "react-router-dom";
import { FORMATS, GENRES, THEMES, TOPICS, TRAITS, type BookDna, type Work } from "@whatbook/shared";
import { dnaSentence } from "@whatbook/shared/src/phrases";
import { useI18n } from "../i18n";
import { Choices, Pills } from "./Choices";
import { IconLink } from "./IconButton";
import { TRAIT_ICONS, TraitBars } from "./TraitBars";
import type { Describing } from "./useDescribe";

export function Dna({ work, ai }: { work: Work; ai: Describing }) {
  const { t, locale } = useI18n();
  const dna = work.dna;
  const edit = `/biblioteca/${work.id}/adn`;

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
      {!dna && <div className="actions">
        {ai.able && <button onClick={ai.describe} disabled={ai.busy}>{ai.busy ? t.dna.describing : t.dna.describe}</button>}
        <Link className="button" to={edit}>{ai.able ? t.dna.byHand : t.dna.add}</Link>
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
