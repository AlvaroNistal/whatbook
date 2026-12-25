import { View } from "react-native";
import { color } from "../theme";
import { Icon, Text } from "./ui";

/** The main reason, with an arrow: there is more behind it. */
export const Why = ({ children, centred = false }: { children: string; centred?: boolean }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 3, justifyContent: centred ? "center" : "flex-start" }}>
    <Text style={{ flexShrink: 1, color: color.accent, fontWeight: "600", textAlign: centred ? "center" : "left" }}>{children}</Text>
    <Icon name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} size={15} tint={color.accent} />
  </View>
);
