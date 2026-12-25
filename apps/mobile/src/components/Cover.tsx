import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { serif, shadow } from "../theme";
import { Text } from "./ui";

const TONES = ["#284b63", "#7a3e48", "#3f5d45", "#8a5a2b", "#4b3f6b", "#2f5f63"];

/** The real cover when there is one that loads, otherwise a typeset placeholder. Always beside its title, so it is not read out. */
export function Cover({ edition, author, width }: { edition: { title: string; coverUrl: string | null }; author: string | null; width: number }) {
  const [broken, setBroken] = useState<string | null>(null);
  const box = { width, height: width * 1.25, borderRadius: Math.min(12, width / 9), overflow: "hidden" as const };
  if (edition.coverUrl && broken !== edition.coverUrl) {
    return <View style={[box, shadow, { backgroundColor: "#fff" }]}>
      {/* Covers come in every shape: the whole one is shown, over a blur of itself. */}
      <Image source={edition.coverUrl} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={18} accessible={false} />
      <Image source={edition.coverUrl} style={{ flex: 1 }} contentFit="contain" transition={150} accessible={false} onError={() => setBroken(edition.coverUrl)}
      // A catalogue without the picture may answer with an empty dot.
      onLoad={(e) => e.source.width < 10 && setBroken(edition.coverUrl)} /></View>;
  }
  const hash = [...edition.title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);
  return (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
      style={[box, shadow, { backgroundColor: TONES[hash % TONES.length], padding: width / 11, justifyContent: "space-between" }]}>
      <Text numberOfLines={5} allowFontScaling={false} style={{ color: "#fdf8ee", fontFamily: serif, fontWeight: "600", fontSize: width / 9, lineHeight: width / 7.5 }}>{edition.title}</Text>
      {author && width > 90 && <Text numberOfLines={1} allowFontScaling={false} style={{ color: "#fdf8eed9", fontSize: Math.max(10, width / 14), lineHeight: width / 10 }}>{author}</Text>}
    </View>
  );
}
