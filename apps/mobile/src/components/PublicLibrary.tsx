import { Linking } from "react-native";
import { type Edition, type Work } from "@whatbook/shared";
import { publicLibraryUrl } from "@whatbook/shared/src/phrases";
import { useApp } from "../session";
import { Button } from "./ui";

/** Opens a search in the public libraries of Andalusia. We only send the title and the surname. */
export function PublicLibrary({ work, edition, short = false }: { work: Work; edition: Edition; short?: boolean }) {
  const { t } = useApp();
  return <Button label={short ? t.library.publicShort : t.library.searchPublic} hint={t.library.searchPublicFor(edition.title)} icon={{ ios: "building.columns", android: "account_balance", web: "account_balance" }}
    onPress={() => void Linking.openURL(publicLibraryUrl(work, edition)).catch(() => {})} />;
}
