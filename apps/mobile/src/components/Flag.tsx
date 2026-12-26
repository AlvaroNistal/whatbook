import type { Language } from "@whatbook/shared";
import { StyleSheet, View } from "react-native";

const SIZE = 20;

/** A book's language at a glance, drawn with plain shapes and named for screen readers. */
export function Flag({ language, label }: { language: Language; label: string }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.round, { backgroundColor: language === "es" ? "#c60b1e" : "#012169" }]}>
      {language === "es" ? (
        <View style={[styles.bar, { width: SIZE, height: SIZE / 2, backgroundColor: "#ffc400" }]} />
      ) : (
        <>
          {/* The two diagonals, then the upright cross over them, each white with red inside. */}
          {["45deg", "-45deg"].map((turn) => <View key={turn} style={[styles.bar, { width: 32, height: 4, backgroundColor: "#fff", transform: [{ rotate: turn }] }]} />)}
          {["45deg", "-45deg"].map((turn) => <View key={turn} style={[styles.bar, { width: 32, height: 1.5, backgroundColor: "#c8102e", transform: [{ rotate: turn }] }]} />)}
          <View style={[styles.bar, { width: SIZE, height: 7, backgroundColor: "#fff" }]} />
          <View style={[styles.bar, { width: 7, height: SIZE, backgroundColor: "#fff" }]} />
          <View style={[styles.bar, { width: SIZE, height: 4, backgroundColor: "#c8102e" }]} />
          <View style={[styles.bar, { width: 4, height: SIZE, backgroundColor: "#c8102e" }]} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  round: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  bar: { position: "absolute" },
});
