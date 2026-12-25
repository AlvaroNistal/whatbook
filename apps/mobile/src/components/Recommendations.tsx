import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Platform, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { primaryEdition, RATINGS, type Child, type DismissReason, type Edition, type FeedbackPatch, type Rating, type Recommendation, type Section, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { fullReason, shortReason } from "@whatbook/shared/src/phrases";
import { api } from "../api";
import { useApp } from "../session";
import { color } from "../theme";
import { Cover } from "./Cover";
import { whyNot } from "./Deck";
import { Button, Card, Chip, ErrorNote, Icon, Text } from "./ui";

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
  const router = useRouter();
  /** The card showing a quick question instead of its buttons. "owned" is the answer to the first one. */
  const [asking, setAsking] = useState<{ workId: string; step: "whyNot" | "have" | "opinion"; owned?: boolean } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const child = readers.length === 1 ? readers[0] : null;
  const nameOf = (id: string) => readers.find((c) => c.id === id)!.nickname;
  const titleOf = (id: string) => primaryEdition(works.get(id)!).title;

  const setAll = (workId: string, patch: FeedbackPatch) => Promise.all(readers.map((c) => api.setFeedback(c.id, workId, patch)));
  /** The book leaves at once. If it cannot be saved, it comes back. */
  function answer(action: () => Promise<unknown>, text: string, undo: () => Promise<unknown>) {
    setAsking(null);
    setError(null);
    onAnswer({ text, undo });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    action().catch((err) => {
      onAnswer(null);
      setError(toApiError(err));
    });
  }
  const want = (workId: string) => answer(() => setAll(workId, { saved: true }), t.discover.savedNotice, () => setAll(workId, { saved: false }));
  const dismiss = (workId: string, dismissReason: DismissReason) =>
    answer(() => setAll(workId, { dismissed: true, dismissReason }), t.discover.learned[dismissReason], () => setAll(workId, { dismissed: false }));
  function know(edition: Edition, owned: boolean, rating: Rating | null) {
    const own = (value: boolean) => api.updateEdition(edition.workId, edition.id, { ...edition, owned: value });
    const newlyOwned = owned && !edition.owned;
    answer(
      () => Promise.all([newlyOwned && own(true), rating && setAll(edition.workId, { rating })]),
      rating && child ? t.discover.noted(child.nickname, t.ratings[rating]) : t.discover.addedHome,
      () => Promise.all([newlyOwned && own(false), rating && setAll(edition.workId, { rating: null })]),
    );
  }

  function question(work: Work, edition: Edition): { title: string; options: [string, () => void][] } {
    const { workId, step, owned = false } = asking!;
    if (step === "whyNot") return { title: t.discover.whyNot, options: [...whyNot({ work, edition }), "other" as const].map((r) => [t.discover.dismissReasons[r], () => dismiss(workId, r)]) };
    if (step === "have") {
      if (!child) return { title: t.discover.haveIt, options: [[t.discover.yesHome, () => know(edition, true, null)]] };
      const next = (value: boolean) => () => setAsking({ workId, step: "opinion", owned: value });
      return { title: t.discover.haveIt, options: [[t.discover.yesHome, next(true)], [t.discover.notHome, next(false)]] };
    }
    const options: [string, () => void][] = RATINGS.map((r) => [t.ratings[r], () => know(edition, owned, r)]);
    if (owned && !edition.owned) options.push([t.discover.unread, () => know(edition, true, null)]);
    return { title: t.discover.opinion(child!.nickname), options };
  }

  function card(item: Recommendation) {
    const work = works.get(item.workId)!;
    const edition = work.editions.find((e) => e.id === item.editionId)!;
    const other = work.editions.find((e) => e.owned && e.language !== edition.language);
    const asked = asking?.workId === work.id && question(work, edition);
    const expanded = open === work.id;
    return (
      <Card key={work.id} style={{ gap: 12 }}>
        <Pressable accessibilityRole="link" onPress={() => router.push(`/book/${work.id}`)} style={{ flexDirection: "row", gap: 14 }}>
          <Cover edition={edition} author={work.author} width={84} />
          <View style={{ flex: 1, gap: 3 }}>
            {item.label !== "explore" && <Text kind="small" style={{ color: color.green, fontWeight: "700" }}>{t.discover.labels[item.label]}</Text>}
            <Text kind="heading" accessibilityRole="text" accessibilityLanguage={edition.language}>{edition.title}</Text>
            <Text kind="muted">{[work.author, t.bookLanguage[edition.language]].filter(Boolean).join(" · ")}</Text>
            {(edition.owned || other) && <Text kind="muted">{edition.owned ? t.discover.atHome : t.discover.otherOwned(t.bookLanguage[other!.language])}</Text>}
            {item.because.map((b) => (
              <Text key={b.childId} style={{ color: color.accent, fontWeight: "600" }}>
                {item.because.length > 1 ? `${nameOf(b.childId)}: ` : ""}{shortReason(b.reasons[0], t, locale, titleOf)}
              </Text>
            ))}
          </View>
        </Pressable>
        {item.because.some((b) => b.reasons.length > 1) && (
          <View style={{ gap: 6 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded} onPress={() => setOpen(expanded ? null : work.id)} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }}>
              <Text kind="muted" style={{ fontWeight: "600" }}>{t.discover.why}</Text>
              <Icon name={expanded ? { ios: "chevron.up", android: "expand_less", web: "expand_less" } : { ios: "chevron.down", android: "expand_more", web: "expand_more" }} size={16} tint={color.muted} />
            </Pressable>
            {expanded && item.because.map((b) => b.reasons.map((r) => <Text key={b.childId + r.kind} kind="muted">{fullReason(r, nameOf(b.childId), t, locale, titleOf)}</Text>))}
          </View>
        )}
        {asked ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Text kind="strong" style={{ flex: 1 }}>{asked.title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t.form.cancel} hitSlop={12} onPress={() => setAsking(null)}><Icon name={{ ios: "xmark", android: "close", web: "close" }} /></Pressable>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{asked.options.map(([label, choose]) => <Chip key={label} label={label} selected={false} onPress={choose} />)}</View>
          </View>
        ) : (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button column style={{ flex: 1 }} label={t.discover.dismiss} hint={`${t.discover.dismiss}: ${edition.title}`} icon={{ ios: "xmark", android: "close", web: "close" }} onPress={() => setAsking({ workId: work.id, step: "whyNot" })} />
            {(child || !edition.owned) && <Button column style={{ flex: 1 }} label={t.discover.known} hint={`${t.discover.known}: ${edition.title}`} icon={{ ios: "checkmark", android: "check", web: "check" }} onPress={() => setAsking({ workId: work.id, step: edition.owned ? "opinion" : "have", owned: edition.owned })} />}
            <Button column style={{ flex: 1 }} label={t.discover.save} hint={`${t.discover.save}: ${edition.title}`} icon={{ ios: "bookmark", android: "bookmark", web: "bookmark" }} onPress={() => want(work.id)} />
          </View>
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
    </>
  );
}

/** Stays above the page, however far down the answer was given, and goes by itself. */
export function Undo({ answer, onDone, onFail }: { answer: Answer | null; onDone: () => void; onFail: (error: ApiError) => void }): ReactNode {
  const { t } = useApp();
  const { bottom: edge } = useSafeAreaInsets();
  // On iOS the page goes on under the glass menu; on Android it stops above it.
  const above = Platform.OS === "ios" ? edge + (edge < 70 ? 58 : 8) : 12;
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!answer) return;
    AccessibilityInfo.announceForAccessibility(answer.text);
    const timer = setTimeout(() => done.current(), 8000);
    return () => clearTimeout(timer);
  }, [answer]);
  if (!answer) return null;
  return (
    <View style={{ position: "absolute", left: 16, right: 16, bottom: above, alignItems: "center" }} pointerEvents="box-none">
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
