import { FORMATS, GENRES, THEMES, TOPICS, TRAITS, type BookDna } from "@whatbook/shared";
import { useI18n } from "../i18n";
import { Choices } from "./Choices";
import { TRAIT_ICONS } from "./TraitBars";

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
