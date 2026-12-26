import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { TRAITS, type BookDna, type Trait } from "@whatbook/shared";
import { dnaSentence, highlights } from "@whatbook/shared/src/phrases";
import { useApp } from "../session";
import { color } from "../theme";
import { Icon, Text, type IconName } from "./ui";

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

/** The three things that stand out, side by side. */
export function TraitCircles({ dna, small = false }: { dna: BookDna; small?: boolean }) {
  const { t } = useApp();
  const main = highlights(dna);
  const size = small ? 52 : 60;
  return main.length > 0 && (
    <View style={{ flexDirection: "row", gap: 10, width: "100%", maxWidth: 360, paddingVertical: 6 }}>
      {main.map((trait) => (
        <View key={trait} accessible style={{ flex: 1, alignItems: "center", gap: 7 }}>
          <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: color.wash }}><Icon name={TRAIT_ICONS[trait]} size={26} tint={color.accent} /></View>
          <Text kind="small" style={{ textAlign: "center" }}>{t.traitWords[trait]}</Text>
        </View>
      ))}
    </View>
  );
}

/** The main ones, and all of them for whoever wants to know more. */
export function Traits({ dna, beside, children }: {
  dna: BookDna;
  /** Next to the button that shows them all. */
  beside?: ReactNode;
  /** Shown with the rest. */
  children?: ReactNode;
}) {
  const { t } = useApp();
  const [all, setAll] = useState(false);
  const label = all ? t.allTraits.hide : t.allTraits.show;
  return (
    <>
      <TraitCircles dna={dna} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: all }} onPress={() => setAll(!all)} style={{ minHeight: 44, justifyContent: "center" }}>
          <Text kind="muted" style={{ textDecorationLine: "underline" }}>{label}</Text>
        </Pressable>
        {beside}
      </View>
      {all && <><View><TraitBars traits={dna.traits} /></View>{children}</>}
    </>
  );
}

/** The Book DNA at a glance: one sentence and up to three traits. */
export function DnaLine({ dna, plot }: { dna: BookDna; plot?: { text: string; language: string } | null }) {
  const { t, locale } = useApp();
  return (
    <View style={{ gap: 6, alignItems: "center", width: "100%" }}>
      {plot ? <Text numberOfLines={3} accessibilityLanguage={plot.language} style={{ textAlign: "center" }}>{plot.text}</Text> : <Text style={{ textAlign: "center" }}>{dnaSentence(dna, t, locale)}</Text>}
      <TraitCircles dna={dna} small />
    </View>
  );
}

/** One row per trait: icon, name, a bar in three steps and the level in words. */
function TraitBars({ traits }: { traits: BookDna["traits"] }) {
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
