import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { primaryEdition, type Child, type Recommendation, type Section, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { shortReason } from "@whatbook/shared/src/phrases";
import { useApp } from "../session";
import { color } from "../theme";
import { Cover } from "./Cover";
import { Suggestion } from "./Suggestion";
import { useAnswers } from "./useAnswers";
import { Why } from "./Why";
import { Button, Card, ErrorNote, Text } from "./ui";

export interface Answer { text: string; undo: () => Promise<unknown> }

/** Every recommendation at once, for one child or for all of them together. */
export function Recommendations({ sections, works, readers, onAnswer }: {
  sections: Section[];
  works: Map<string, Work>;
  /** Who they are for. An opinion belongs to one child, so together they only record owning. */
  readers: Child[];
  /** An answer to offer undoing, or null when it could not be saved. */
  onAnswer: (answer: Answer | null) => void;
}) {
  const { t, locale } = useApp();
  /** The book whose card has been opened up. */
  const [open, setOpen] = useState<string | null>(null);
  const nameOf = (id: string) => readers.find((c) => c.id === id)!.nickname;
  const titleOf = (id: string) => primaryEdition(works.get(id)!).title;

  const { error, want, refuse, know, canTell, question } = useAnswers(readers, onAnswer);

  function card(item: Recommendation) {
    const work = works.get(item.workId)!;
    const edition = work.editions.find((e) => e.id === item.editionId)!;
    const other = work.editions.find((e) => e.owned && e.language !== edition.language);
    const no = () => refuse(work, edition);
    const tell = canTell(edition) ? () => know(work, edition) : undefined;
    return (
      <Card key={work.id} style={{ gap: 12 }}>
        <Pressable accessibilityRole="button" accessibilityHint={t.suggestion.open(edition.title)} onPress={() => setOpen(work.id)} style={{ flexDirection: "row", gap: 14 }}>
          <Cover edition={edition} author={work.author} width={84} />
          <View style={{ flex: 1, gap: 3 }}>
            {item.label !== "explore" && <Text kind="small" style={{ color: color.green, fontWeight: "700" }}>{t.discover.labels[item.label]}</Text>}
            <Text kind="heading" accessibilityRole="text" accessibilityLanguage={edition.language}>{edition.title}</Text>
            <Text kind="muted">{[work.author, t.bookLanguage[edition.language]].filter(Boolean).join(" · ")}</Text>
            {(edition.owned || other) && <Text kind="muted">{edition.owned ? t.discover.atHome : t.discover.otherOwned(t.bookLanguage[other!.language])}</Text>}
            {item.because.map((b) => (
              <Why key={b.childId}>{(item.because.length > 1 ? `${nameOf(b.childId)}: ` : "") + shortReason(b.reasons[0], t, locale, titleOf)}</Why>
            ))}
          </View>
        </Pressable>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button column style={{ flex: 1 }} label={t.discover.dismiss} hint={`${t.discover.dismiss}: ${edition.title}`} icon={{ ios: "xmark", android: "close", web: "close" }} onPress={no} />
          {tell && <Button column style={{ flex: 1 }} label={t.discover.known} hint={`${t.discover.known}: ${edition.title}`} icon={{ ios: "checkmark", android: "check", web: "check" }} onPress={tell} />}
          <Button column style={{ flex: 1 }} label={t.discover.save} hint={`${t.discover.save}: ${edition.title}`} icon={{ ios: "bookmark", android: "bookmark", web: "bookmark" }} onPress={() => want(work.id)} />
        </View>
        {open === work.id && (
          <Suggestion item={item} works={[...works.values()]} readers={readers} onClose={() => setOpen(null)} onWant={() => want(work.id)} onRefuse={no} onKnow={tell} />
        )}
      </Card>
    );
  }

  return (
    <>
      <ErrorNote error={error} />
      {sections.map((s) => (
        <View key={s.key} style={{ gap: 12, marginTop: 6 }}>
          {/* The page already has that title. */}
          {s.key !== "together" && <Text kind="heading">{t.discover.sections[s.key]}</Text>}
          {s.items.map(card)}
        </View>
      ))}
      {question}
    </>
  );
}

/** Stays above the page, however far down the answer was given, and goes by itself. */
export function Undo({ answer, over = false, onDone, onFail }: { answer: Answer | null; /** Over the title of the cards, which have their buttons at the bottom. */ over?: boolean; onDone: () => void; onFail: (error: ApiError) => void }): ReactNode {
  const { t } = useApp();
  const { bottom: edge } = useSafeAreaInsets();
  // On iOS the page goes on under the glass menu; on Android it stops above it.
  const above = Platform.OS === "ios" ? edge + (edge < 70 ? 58 : 8) : 12;
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!answer) return;
    AccessibilityInfo.announceForAccessibility(answer.text);
    const timer = setTimeout(() => done.current(), over ? 5000 : 8000);
    return () => clearTimeout(timer);
  }, [answer, over]);
  if (!answer) return null;
  return (
    <View style={{ position: "absolute", left: 16, right: 16, alignItems: "center", ...(over ? { left: 0, right: 0, top: 0, zIndex: 3 } : { bottom: above }) }} pointerEvents="box-none">
      <View style={{ width: "100%", maxWidth: 480, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 18, paddingRight: 6, paddingVertical: 6, borderRadius: 28, backgroundColor: color.ink }}>
        <Text style={{ flex: 1, color: "#fff", fontSize: 14, lineHeight: 19 }}>{answer.text}</Text>
        <Pressable accessibilityRole="button" onPress={() => {
          onDone();
          answer.undo().catch((err) => onFail(toApiError(err)));
        }} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14 }}>
          <Text style={{ color: "#fff", fontWeight: "700" }}>{t.discover.undo}</Text>
        </Pressable>
      </View>
    </View>
  );
}
