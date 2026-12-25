import type { ReactNode } from "react";
import { Platform, RefreshControl, ScrollView, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, glow } from "../theme";

/** A page that scrolls under the system's bars, which are glass on iOS 26. */
export function Page({ children, onRefresh, refreshing = false, bare = false, contentContainerStyle, ...props }: ScrollViewProps & { children: ReactNode; onRefresh?: () => void; refreshing?: boolean; /** No title bar or tabs around it. */ bare?: boolean }) {
  const insets = useSafeAreaInsets();
  // iOS keeps the content clear of the clock and the home bar by itself.
  const room = bare && Platform.OS !== "ios" ? { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 } : null;
  return (
    <ScrollView automaticallyAdjustKeyboardInsets contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      style={{ flex: 1, backgroundColor: color.paper, experimental_backgroundImage: glow }}
      contentContainerStyle={[{ padding: 16, paddingBottom: 48, gap: 14, width: "100%", maxWidth: 640, alignSelf: "center" }, contentContainerStyle, room]}
      refreshControl={onRefresh && <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={color.accent} />} {...props}>
      {children}
    </ScrollView>
  );
}
