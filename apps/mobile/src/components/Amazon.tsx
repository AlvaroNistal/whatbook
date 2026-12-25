import { Linking } from "react-native";
import type { Edition, Work } from "@whatbook/shared";
import { AMAZON_APP_TAG, amazonUrl } from "@whatbook/shared/src/phrases";
import { useApp } from "../session";
import { color } from "../theme";
import { Button, Text } from "./ui";

/** Opens a search on Amazon. We only send the title and the author. */
export function Amazon({ work, edition }: { work: Work; edition: Edition }) {
  const { t } = useApp();
  const url = amazonUrl(work, edition, AMAZON_APP_TAG);
  return url && <Button label={t.amazon.buy} hint={t.amazon.buyFor(edition.title)} icon={{ ios: "cart", android: "shopping_cart", web: "shopping_cart" }}
    onPress={() => void Linking.openURL(url).catch(() => {})} />;
}

/** What Amazon asks us to say, once wherever there are links. */
export function AmazonNotice() {
  const { t } = useApp();
  return AMAZON_APP_TAG !== "" && <Text kind="small" style={{ color: color.muted, marginTop: 6 }}>{t.amazon.notice}</Text>;
}
