import { useState } from "react";
import { FORMATS, GENRES, THEMES, TOPICS, TRAITS, type BookDna, type Work } from "@whatbook/shared";
import { api } from "../api";
import { useI18n } from "../i18n";
import { Choices, Pills } from "./Choices";
import { FormCard, toWorkInput, workDraft } from "./Forms";

const BLANK: BookDna = {
  genre: "story",
  format: "readAloud",
  topics: [],
  themes: [],
  traits: Object.fromEntries(TRAITS.map((t) => [t, 0])) as BookDna["traits"],
  source: "parent",
};

export function Dna({ work, onSaved }: { work: Work; onSaved: (w: Work) => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<BookDna | null>(null);
  const dna = work.dna;

  if (draft) {
    const set = (patch: Partial<BookDna>) => setDraft({ ...draft, ...patch });
    return (
      <FormCard
        heading={t.dna.title}
        onCancel={() => setDraft(null)}
        onSubmit={async () => {
          onSaved(await api.updateWork(work.id, { ...toWorkInput(workDraft(work)), dna: { ...draft, source: "parent" } }));
          setDraft(null);
        }}
      >
        <div className="row">
          <label>
            {t.dna.genre}
            <select value={draft.genre} onChange={(e) => set({ genre: e.target.value as BookDna["genre"] })}>
              {GENRES.map((g) => <option key={g} value={g}>{t.genres[g]}</option>)}
            </select>
          </label>
          <label>
            {t.dna.format}
            <select value={draft.format} onChange={(e) => set({ format: e.target.value as BookDna["format"] })}>
              {FORMATS.map((f) => <option key={f} value={f}>{t.formats[f]}</option>)}
            </select>
          </label>
        </div>
        <Choices legend={t.dna.topics} options={TOPICS} label={(v) => t.topics[v]} value={draft.topics} onChange={(topics) => set({ topics })} />
        <Choices legend={t.dna.themes} options={THEMES} label={(v) => t.themes[v]} value={draft.themes} onChange={(themes) => set({ themes })} />
        <div className="row">
          {TRAITS.map((trait) => (
            <label key={trait}>
              {t.traits[trait]}
              <select name={trait} value={draft.traits[trait]} onChange={(e) => set({ traits: { ...draft.traits, [trait]: Number(e.target.value) } })}>
                {t.levels.map((level, i) => <option key={i} value={i}>{level}</option>)}
              </select>
            </label>
          ))}
        </div>
      </FormCard>
    );
  }

  return (
    <section>
      <h2>{t.dna.title}</h2>
      {!dna ? (
        <p className="muted">{t.dna.none}</p>
      ) : (
        <>
          <p className="muted">{dna.source === "estimate" ? t.dna.estimate : t.dna.parent}</p>
          <p>{t.genres[dna.genre]} · {t.formats[dna.format]}</p>
          <Pills items={[...dna.topics.map((v) => t.topics[v]), ...dna.themes.map((v) => t.themes[v])]} />
          <dl className="traits">
            {TRAITS.map((trait) => (
              <div key={trait}>
                <dt>{t.traits[trait]}</dt>
                <dd>
                  <span className="meter" aria-hidden="true">
                    {[1, 2, 3].map((n) => <i key={n} className={n <= dna.traits[trait] ? "on" : ""} />)}
                  </span>
                  {t.levels[dna.traits[trait]]}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <button onClick={() => setDraft(dna ?? BLANK)}>{dna ? t.dna.edit : t.dna.add}</button>
    </section>
  );
}
