import { House } from "lucide-react";
import type { Edition } from "@whatbook/shared";
import { useI18n } from "../i18n";
import { Flag } from "./Flag";

/** A flag for each language a story comes in: the one showing is ringed, and a house marks the one at home. */
export function Versions({ editions, shown, show }: { editions: Edition[]; shown: Edition; show: (editionId: string) => void }) {
  const { t } = useI18n();
  return (
    <span className="versions" role="group" aria-label={t.discover.version}>
      {editions.map((e) => {
        const name = e.owned ? `${t.bookLanguage[e.language]}. ${t.discover.atHome}` : t.bookLanguage[e.language];
        return (
          <button key={e.id} type="button" aria-label={name} title={name} aria-pressed={e.id === shown.id} disabled={editions.length === 1}
            // A tap on a flag is not the start of a swipe.
            onPointerDown={(event) => event.stopPropagation()} onClick={() => show(e.id)}>
            <Flag language={e.language} label={t.bookLanguage[e.language]} />
            {e.owned && <House size={13} aria-hidden="true" />}
          </button>
        );
      })}
    </span>
  );
}
