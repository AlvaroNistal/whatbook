import { BookA, Compass, Heart, Image, Laugh, Music, Puzzle, Repeat, TextQuote, type LucideIcon } from "lucide-react";
import { TRAITS, type BookDna, type Trait } from "@whatbook/shared";
import { useI18n } from "../i18n";

export const TRAIT_ICONS: Record<Trait, LucideIcon> = {
  humour: Laugh,
  adventure: Compass,
  rhyme: Music,
  repetition: Repeat,
  vocabulary: BookA,
  textDensity: TextQuote,
  complexity: Puzzle,
  visual: Image,
  intensity: Heart,
};

/** One row per trait: icon, name, a bar in three steps and the level in words. */
export function TraitBars({ traits }: { traits: BookDna["traits"] }) {
  const { t } = useI18n();
  return (
    <ul className="bars">
      {TRAITS.map((trait) => {
        const Icon = TRAIT_ICONS[trait];
        const level = traits[trait];
        return (
          <li key={trait}>
            <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
            <span>{t.traitsShort[trait]}</span>
            <span className="track" aria-hidden="true">
              {[1, 2, 3].map((step) => <i key={step} className={step <= level ? "on" : ""} />)}
            </span>
            <span className="muted">{t.levels[level]}</span>
          </li>
        );
      })}
    </ul>
  );
}
