import { View } from "react-native";
import { TRAITS, type BookDna, type Trait } from "@whatbook/shared";
import { dnaSentence, highlights } from "@whatbook/shared/src/phrases";
import { useApp } from "../session";
import { color } from "../theme";
import { Icon, Pill, Text, type IconName } from "./ui";

export const TRAIT_ICONS: Record<Trait, IconName> = {
  humour: { ios: "face.smiling", android: "sentiment_very_satisfied", web: "sentiment_very_satisfied" },
  adventure: { ios: "safari", android: "explore", web: "explore" },
  rhyme: { ios: "music.note", android: "music_note", web: "music_note" },
  repetition: { ios: "repeat", android: "repeat", web: "repeat" },
  vocabulary: { ios: "character.book.closed", android: "dictionary", web: "dictionary" },
  textDensity: { ios: "text.alignleft", android: "notes", web: "notes" },
  complexity: { ios: "puzzlepiece", android: "extension", web: "extension" },
  visual: { ios: "photo", android: "image", web: "image" },
  intensity: { ios: "heart", android: "favorite", web: "favorite" },
};

/** The Book DNA at a glance: one sentence and up to three traits. */
export function DnaLine({ dna, centred = false }: { dna: BookDna; centred?: boolean }) {
  const { t, locale } = useApp();
  return (
    <View style={{ gap: 8, alignItems: centred ? "center" : "flex-start" }}>
      <Text style={{ textAlign: centred ? "center" : "left" }}>{dnaSentence(dna, t, locale)}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: centred ? "center" : "flex-start" }}>
        {highlights(dna).map((trait) => <Pill key={trait} icon={TRAIT_ICONS[trait]}>{t.traitWords[trait]}</Pill>)}
      </View>
    </View>
  );
}

/** One row per trait: icon, name, a bar in three steps and the level in words. */
export function TraitBars({ traits }: { traits: BookDna["traits"] }) {
  const { t } = useApp();
  return TRAITS.map((trait) => (
    <View key={trait} accessible accessibilityLabel={`${t.traitsShort[trait]}: ${t.levels[traits[trait]]}`} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 34 }}>
      <Icon name={TRAIT_ICONS[trait]} />
      <Text style={{ flex: 1.1 }}>{t.traitsShort[trait]}</Text>
      <View style={{ flex: 1, flexDirection: "row", gap: 3 }}>
        {[1, 2, 3].map((step) => <View key={step} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: step <= traits[trait] ? color.accent : color.line }} />)}
      </View>
      <Text kind="muted" style={{ width: 62 }}>{t.levels[traits[trait]]}</Text>
    </View>
  ));
}
