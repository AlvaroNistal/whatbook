import { BookA, Compass, Heart, Image, Laugh, Music, Puzzle, Repeat, TextQuote, type LucideIcon } from "lucide-react";
import { TRAITS, type BookDna, type Trait } from "@whatbook/shared";
import { useI18n } from "../i18n";

const ICONS: Record<Trait, LucideIcon> = {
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

/** Each trait as an icon inside a ring of three segments, filled up to its level. */
export function TraitRings({ traits }: { traits: BookDna["traits"] }) {
  const { t } = useI18n();
  return (
    <>
      <ul className="rings">
        {TRAITS.map((trait) => {
          const Icon = ICONS[trait];
          const level = traits[trait];
          const description = `${t.traits[trait]}: ${t.levels[level]}`;
          return (
            <li key={trait} className={level === 0 ? "none" : ""} title={description}>
              <span className="ring" role="img" aria-label={description}>
                <svg viewBox="0 0 64 64" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <circle key={i} className={i < level ? "on" : ""} cx="32" cy="32" r="28" pathLength="360"
                      strokeDasharray="100 260" transform={`rotate(${-85 + i * 120} 32 32)`} />
                  ))}
                </svg>
                <Icon size={26} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span aria-hidden="true">{t.traitsShort[trait]}</span>
            </li>
          );
        })}
      </ul>
      <p className="muted">{t.dna.legend}</p>
    </>
  );
}
