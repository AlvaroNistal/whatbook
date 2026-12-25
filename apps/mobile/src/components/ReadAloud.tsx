import { Linking, Pressable } from "react-native";
import type { Edition, Work } from "@whatbook/shared";
import { readAloudUrl } from "@whatbook/shared/src/phrases";
import { useApp } from "../session";
import { color } from "../theme";
import { Icon, Text } from "./ui";

/** Opens a search on YouTube. We only send the title and the author. */
export function ReadAloud({ work, edition }: { work: Work; edition: Edition }) {
  const { t } = useApp();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={t.readAloud.for(edition.title)} onPress={() => void Linking.openURL(readAloudUrl(work, edition)).catch(() => {})}
      style={{ flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44, alignSelf: "flex-start" }}>
      <Icon name={{ ios: "play.circle", android: "play_circle", web: "play_circle" }} tint={color.accent} />
      <Text kind="muted" style={{ color: color.accent, fontWeight: "600" }}>{t.readAloud.label}</Text>
    </Pressable>
  );
}
