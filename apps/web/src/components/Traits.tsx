import { useState, type ReactNode } from "react";
import type { BookDna } from "@whatbook/shared";
import { highlights } from "@whatbook/shared/src/phrases";
import { useI18n } from "../i18n";
import { TRAIT_ICONS, TraitBars } from "./TraitBars";

/** The three things that stand out, side by side. */
export function TraitCircles({ dna }: { dna: BookDna }) {
  const { t } = useI18n();
  const main = highlights(dna);
  return main.length > 0 && (
    <ul className="circles">
      {main.map((trait) => {
        const Icon = TRAIT_ICONS[trait];
        return <li key={trait}><i aria-hidden="true"><Icon size={26} strokeWidth={1.75} /></i>{t.traitWords[trait]}</li>;
      })}
    </ul>
  );
}

/** The main ones, and all of them for whoever wants to know more. */
export function Traits({ dna, children }: { dna: BookDna; /** Shown with the rest. */ children?: ReactNode }) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  return (
    <>
      <TraitCircles dna={dna} />
      <button type="button" className="quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t.allTraits.hide : t.allTraits.show}</button>
      {all && <><TraitBars traits={dna.traits} />{children}</>}
      {(all || dna.source === "ai") && <p className="muted small">{t.dna[dna.source]}</p>}
    </>
  );
}
