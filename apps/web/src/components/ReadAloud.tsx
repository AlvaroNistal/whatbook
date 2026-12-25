import { CirclePlay } from "lucide-react";
import type { Edition, Work } from "@whatbook/shared";
import { readAloudUrl } from "@whatbook/shared/src/phrases";
import { useI18n } from "../i18n";

/** Opens a search on YouTube. We only send the title and the author. */
export function ReadAloud({ work, edition }: { work: Work; edition: Edition }) {
  const { t } = useI18n();
  return (
    <a className="read-aloud" href={readAloudUrl(work, edition)} target="_blank" rel="noreferrer" aria-label={t.readAloud.for(edition.title)}>
      <CirclePlay size={20} aria-hidden="true" /> {t.readAloud.label}
    </a>
  );
}
