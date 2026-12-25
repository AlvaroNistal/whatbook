import { type ComponentProps, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text as NativeText, View, type StyleProp, type TextProps, type ViewStyle } from "react-native";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import * as Haptics from "expo-haptics";
import { SymbolView } from "expo-symbols";
import type { ApiError } from "@whatbook/shared/src/client";
import { useApp } from "../session";
import { color, shadow } from "../theme";

type Kind = "title" | "heading" | "strong" | "body" | "small" | "muted";
export const Text = ({ kind = "body", style, ...props }: TextProps & { kind?: Kind }) => (
  <NativeText accessibilityRole={kind === "title" || kind === "heading" ? "header" : undefined} {...props} style={[styles.text, styles[kind], style]} />
);

export type IconName = ComponentProps<typeof SymbolView>["name"];
export const Icon = ({ name, size = 20, tint = color.ink }: { name: IconName; size?: number; tint?: string }) => (
  <SymbolView name={name} size={size} tintColor={tint} accessible={false} importantForAccessibility="no" />
);

/** Felt in the finger when something is chosen. */
export const tick = () => void Haptics.selectionAsync().catch(() => {});

const glass = isLiquidGlassAvailable();
/** Apple's glass where the phone has it (iOS 26); elsewhere, a plain raised surface. */
export function Glass({ tint, style, children, interactive = false }: { tint?: string; style?: StyleProp<ViewStyle>; children: ReactNode; interactive?: boolean }) {
  return glass
    ? <GlassView tintColor={tint} isInteractive={interactive} style={style}>{children}</GlassView>
    : <View style={[{ backgroundColor: tint ?? "rgba(255,255,255,0.85)" }, shadow, style]}>{children}</View>;
}

/** A button on glass. "column" puts the icon over the words. */
export function Button({ label, icon, onPress, primary = false, column = false, disabled = false, danger = false, busy = false, hint, style }: {
  label: string; icon?: IconName; onPress: () => void; primary?: boolean; column?: boolean; disabled?: boolean; danger?: boolean; busy?: boolean; hint?: string; style?: StyleProp<ViewStyle>;
}) {
  const ink = primary ? "#fff" : danger ? color.danger : color.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={hint ?? label} accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [{ opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed && !glass ? 0.97 : 1 }] }, style]}>
      <Glass interactive tint={primary ? color.accent : undefined} style={[styles.button, column && styles.column]}>
        {busy ? <ActivityIndicator color={ink} /> : icon && <Icon name={icon} tint={ink} />}
        <Text kind={column ? "small" : "body"} style={{ color: ink, fontWeight: primary ? "600" : "500", flexShrink: 1, textAlign: "center" }}>{label}</Text>
      </Glass>
    </Pressable>
  );
}

/** For actions everyone knows by their picture, like editing or removing. The label is read aloud. */
export const IconButton = ({ icon, label, onPress, disabled = false }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ opacity: disabled ? 0.5 : pressed && !glass ? 0.7 : 1 })}>
    <Glass interactive style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={19} /></Glass>
  </Pressable>
);

/** One of several choices, like the children or the filters. */
export const Chip = ({ label, icon, selected, onPress }: { label: string; icon?: IconName; selected: boolean; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && { backgroundColor: color.ink }]}>
    {icon && <Icon name={icon} size={18} tint={selected ? "#fff" : color.accent} />}
    <Text style={{ flexShrink: 1, color: selected ? "#fff" : color.ink, fontWeight: "500" }}>{label}</Text>
  </Pressable>
);

export const Pill = ({ children, icon }: { children: string; icon?: IconName }) => (
  <View style={styles.pill}>{icon && <Icon name={icon} size={15} />}<Text kind="small">{children}</Text></View>
);

export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[styles.card, style]}>{children}</View>;

export function ErrorNote({ error, onRetry }: { error: ApiError | null; onRetry?: () => void }) {
  const { t } = useApp();
  return error && (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ gap: 10 }}>
      <Text style={{ color: color.danger }}>{t.errors[error.code] ?? t.errors.server}</Text>
      {onRetry && <Button label={t.retry} onPress={onRetry} />}
    </View>
  );
}
export const Loading = () => <ActivityIndicator accessibilityLabel={useApp().t.loading} style={{ padding: 40 }} color={color.accent} />;

/** For anything the parent types. */
export const field = { backgroundColor: "#fff", borderRadius: 18, minHeight: 50, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: color.ink } as const;

const styles = StyleSheet.create({
  text: { color: color.ink, fontSize: 16, lineHeight: 23 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: "700", letterSpacing: -0.5 },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: "700", letterSpacing: -0.3 },
  strong: { fontWeight: "600" },
  body: {},
  small: { fontSize: 13, lineHeight: 18 },
  muted: { color: color.muted, fontSize: 14, lineHeight: 20 },
  button: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 50, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 25 },
  column: { flexDirection: "column", gap: 3, minHeight: 62, paddingHorizontal: 6, borderRadius: 31 },
  chip: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44, justifyContent: "center", paddingHorizontal: 18, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.8)" },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, backgroundColor: "rgba(60,50,40,0.07)" },
  card: { backgroundColor: "rgba(255,255,255,0.75)", borderRadius: 22, padding: 16, gap: 4 },
});
