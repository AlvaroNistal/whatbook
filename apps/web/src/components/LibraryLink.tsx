import { Library } from "lucide-react";
import { primaryEdition, type Edition, type Work } from "@whatbook/shared";
import { publicLibraryUrl } from "@whatbook/shared/src/phrases";
import { useI18n } from "../i18n";

/** Opens a search in the public libraries of Andalusia. We only send the title and the surname: no login, nothing about the family. */
export function LibraryLink({ work, edition = primaryEdition(work), short = false }: { work: Work; edition?: Edition; short?: boolean }) {
  const { t } = useI18n();
  return (
    <a className="button" href={publicLibraryUrl(work, edition)} target="_blank" rel="noreferrer" aria-label={t.library.searchPublicFor(edition.title)}>
      <Library size={16} aria-hidden="true" /> {short ? t.library.publicShort : t.library.searchPublic}
    </a>
  );
}
