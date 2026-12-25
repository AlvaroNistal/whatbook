import type { BookDna } from "@whatbook/shared";
import { dnaSentence } from "@whatbook/shared/src/phrases";
import { useI18n } from "../i18n";
import { TraitCircles } from "./Traits";

/** The Book DNA at a glance: one sentence and up to three traits. */
export function DnaLine({ dna }: { dna: BookDna }) {
  const { t, locale } = useI18n();
  return (
    <div className="dna-line">
      <p>{dnaSentence(dna, t, locale)}</p>
      <TraitCircles dna={dna} />
    </div>
  );
}
