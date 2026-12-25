import type { BookDna } from "@whatbook/shared";
import { dnaSentence, highlights } from "@whatbook/shared/src/phrases";
import { useI18n } from "../i18n";
import { TRAIT_ICONS } from "./TraitBars";

/** The Book DNA at a glance: one sentence and up to three traits. */
export function DnaLine({ dna }: { dna: BookDna }) {
  const { t, locale } = useI18n();
  return (
    <div className="dna-line">
      <p>{dnaSentence(dna, t, locale)}</p>
      <ul>
        {highlights(dna).map((trait) => {
          const Icon = TRAIT_ICONS[trait];
          return <li key={trait}><Icon size={16} aria-hidden="true" /> {t.traitWords[trait]}</li>;
        })}
      </ul>
    </div>
  );
}
