import type { ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../session";
import { color } from "../theme";
import { IconButton, Text } from "./ui";

/** Choices over the page: a sheet that a pull downwards closes on iOS, the whole screen elsewhere, or a small box for a few of them. */
export function Sheet({ title, small = false, onClose, children, footer }: { title: string; small?: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const head = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Text kind="heading" style={{ flex: 1 }}>{title}</Text>
      <IconButton icon={{ ios: "xmark", android: "close", web: "close" }} label={t.phone.close} onPress={onClose} />
    </View>
  );
  if (small) {
    return (
      <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
        <View style={styles.page}>
          {/* A way out for the finger; the close button is the one that is read aloud. */}
          <Pressable accessible={false} importantForAccessibility="no" aria-hidden tabIndex={-1} style={styles.around} onPress={onClose} />
          <View accessibilityViewIsModal style={styles.box}>
            <ScrollView contentContainerStyle={{ padding: 18, gap: 8 }}>{head}{children}</ScrollView>
          </View>
        </View>
      </Modal>
    );
  }
  return (
    <Modal visible animationType="slide" presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: color.paper, paddingTop: Platform.OS === "android" ? insets.top : 0 }}>
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: 18, gap: 12, width: "100%", maxWidth: 640, alignSelf: "center" }}>{head}{children}</ScrollView>
        {footer && <View style={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 14), width: "100%", maxWidth: 640, alignSelf: "center" }}>{footer}</View>}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20 },
  around: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(30,20,15,0.38)" },
  box: { width: "100%", maxWidth: 380, maxHeight: "88%", borderRadius: 30, overflow: "hidden", backgroundColor: color.paper },
});
