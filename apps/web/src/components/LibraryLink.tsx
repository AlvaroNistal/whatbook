import { Library } from "lucide-react";
import { primaryEdition, words, type Edition, type Work } from "@whatbook/shared";
import { useI18n } from "../i18n";

const CATALOGUE = "https://www.juntadeandalucia.es/cultura/absys/abnopac/abnetcl.cgi";

/** Opens a search in the public libraries of Andalusia. We only send the title and the surname: no login, nothing about the family. */
export function LibraryLink({ work, edition = primaryEdition(work), short = false }: { work: Work; edition?: Edition; short?: boolean }) {
  const { t } = useI18n();
  const surname = words(work.author ?? "").split(" ").at(-1);
  // Every word has to match, so a few are enough for a long title.
  const query = [...words(edition.title).split(" ").slice(0, 6), surname].filter(Boolean).join(" ");
  const params = new URLSearchParams({ ACC: "131", START: "1", FORM: "1", xmismo: "on", xsqf01: query });
  return (
    <a className="button" href={`${CATALOGUE}?${params}`} target="_blank" rel="noreferrer" aria-label={t.library.searchPublicFor(edition.title)}>
      <Library size={16} aria-hidden="true" /> {short ? t.library.publicShort : t.library.searchPublic}
    </a>
  );
}
