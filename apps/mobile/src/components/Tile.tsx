import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon, Text, tick, type IconName } from "./ui";

/** A big choice with its picture. */
export const Tile = ({ on, icon, hue, onPress, label, columns, compact = false }: { on: boolean; icon: IconName; hue: number; onPress: () => void; label: string; columns: 2 | 3; /** To fit more in sight. */ compact?: boolean }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} aria-pressed={on} style={{ width: columns === 3 ? "31.5%" : "48.3%" }} onPress={() => {
    tick();
    onPress();
  }}>
    <View style={[styles.tile, compact && styles.compact, on && { borderColor: `hsl(${hue}, 45%, 38%)`, backgroundColor: `hsl(${hue}, 55%, 93%)` }]}>
      <View style={[styles.spot, compact && { width: 42, height: 42 }, { backgroundColor: `hsl(${hue}, 55%, 88%)` }]}><Icon name={icon} size={compact ? 23 : 26} tint={`hsl(${hue}, 45%, 32%)`} /></View>
      <Text kind="small" style={{ textAlign: "center", fontWeight: compact ? "500" : "600" }}>{label}</Text>
    </View>
  </Pressable>
);
export const Tiles = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: "2.7%", rowGap: 10 }}>{children}</View>;

const styles = StyleSheet.create({
  tile: { alignItems: "center", gap: 8, padding: 10, minHeight: 108, borderRadius: 20, borderWidth: 2, borderColor: "transparent", backgroundColor: "rgba(255,255,255,0.8)", justifyContent: "center" },
  compact: { flex: 1, gap: 5, paddingHorizontal: 2, paddingVertical: 8, minHeight: 86, justifyContent: "flex-start" },
  spot: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
