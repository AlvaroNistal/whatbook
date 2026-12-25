import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { color } from "../theme";
import { ANSWER_ICONS, type Option } from "./icons";
import { Icon, IconButton, Text } from "./ui";

/** A question answered with one tap, in the middle of the screen wherever the page is. */
export function Question({ title, about, options, cancel, onCancel }: {
  title: string;
  /** The book it is about: its card may be gone. */
  about?: string;
  options: Option[];
  cancel: string;
  onCancel: () => void;
}) {
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      <View style={styles.page}>
        {/* A way out for the finger; the close button is the one that is read aloud. */}
        <Pressable accessible={false} importantForAccessibility="no" aria-hidden tabIndex={-1} style={styles.around} onPress={onCancel} />
        <View accessibilityViewIsModal style={styles.box}>
          <ScrollView contentContainerStyle={{ padding: 18, gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 4 }}>
              <View style={{ flex: 1, paddingTop: 6, gap: 2 }}>
                <Text kind="heading">{title}</Text>
                {about && <Text kind="muted">{about}</Text>}
              </View>
              <IconButton icon={{ ios: "xmark", android: "close", web: "close" }} label={cancel} onPress={onCancel} />
            </View>
            {options.map(([key, label, choose]) => (
              <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} onPress={choose} style={({ pressed }) => [styles.option, pressed && { opacity: 0.6 }]}>
                <Icon name={ANSWER_ICONS[key]} tint={color.accent} />
                <Text style={{ flex: 1, fontWeight: "500" }}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20 },
  around: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(30,20,15,0.38)" },
  box: { width: "100%", maxWidth: 380, maxHeight: "88%", borderRadius: 30, overflow: "hidden", backgroundColor: color.paper },
  option: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 26, backgroundColor: color.card },
});
