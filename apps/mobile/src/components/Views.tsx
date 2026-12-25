import { Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useApp } from "../session";
import { color, shadow } from "../theme";
import { Icon, type IconName } from "./ui";

const ICONS: Record<"cards" | "list", IconName> = {
  cards: { ios: "rectangle.stack", android: "view_carousel", web: "view_carousel" },
  list: { ios: "list.bullet", android: "format_list_bulleted", web: "format_list_bulleted" },
};

/** Two ways of seeing the same books. */
export function Views({ list, onChange }: { list: boolean; onChange: (list: boolean) => void }) {
  const { t } = useApp();
  return (
    <View accessibilityLabel={t.deck.view} style={{ flexDirection: "row", padding: 3, borderRadius: 26, backgroundColor: "rgba(60,50,40,0.08)" }}>
      {(["cards", "list"] as const).map((v) => {
        const on = list === (v === "list");
        return (
          <Pressable key={v} accessibilityRole="button" accessibilityLabel={t.deck[v]} accessibilityState={{ selected: on }} aria-pressed={on} onPress={() => {
            if (on) return;
            Haptics.selectionAsync().catch(() => {});
            onChange(v === "list");
          }} style={[{ minHeight: 44, width: 48, borderRadius: 22, alignItems: "center", justifyContent: "center" }, on && { backgroundColor: "#fff", ...shadow }]}>
            <Icon name={ICONS[v]} size={20} tint={on ? color.ink : color.muted} />
          </Pressable>
        );
      })}
    </View>
  );
}
