import { TRAITS, type BookDna, type Trait } from "@whatbook/shared";
import { useI18n } from "../i18n";
import { TRAIT_ICONS } from "./TraitBars";

/** The three things most worth knowing: what stands out, and always whether it stirs strong feelings. */
function highlights({ traits }: BookDna): Trait[] {
  const standOut = TRAITS.filter((v) => traits[v] >= 2).sort((a, b) => traits[b] - traits[a]);
  const first = standOut.slice(0, 3);
  return standOut.includes("intensity") && !first.includes("intensity") ? [...first.slice(0, 2), "intensity"] : first;
}

/** The Book DNA at a glance: one sentence and up to three traits. */
export function DnaLine({ dna }: { dna: BookDna }) {
  const { t, locale } = useI18n();
  const about = [...dna.topics.slice(0, 1).map((v) => t.about[v]), ...dna.themes.map((v) => t.about[v]), ...dna.topics.slice(1).map((v) => t.about[v])].slice(0, 2);
  return (
    <div className="dna-line">
      <p>{t.dnaSentence(t.genreNouns[dna.genre], new Intl.ListFormat(locale).format(about))}</p>
      <ul>
        {highlights(dna).map((trait) => {
          const Icon = TRAIT_ICONS[trait];
          return <li key={trait}><Icon size={16} aria-hidden="true" /> {t.traitWords[trait]}</li>;
        })}
      </ul>
    </div>
  );
}
