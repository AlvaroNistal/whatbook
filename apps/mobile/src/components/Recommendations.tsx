import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { primaryEdition, RATINGS, type Child, type DismissReason, type Edition, type FeedbackPatch, type Rating, type Recommendation, type Section, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { shortReason } from "@whatbook/shared/src/phrases";
import { api } from "../api";
import { useApp } from "../session";
import { color } from "../theme";
import { Cover } from "./Cover";
import { whyNot } from "./Deck";
import { ANSWER_ICONS, type Option } from "./icons";
import { Suggestion } from "./Suggestion";
import { Why } from "./Why";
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
  /** The card showing a quick question instead of its buttons. "owned" is the answer to the first one. */
  const [asking, setAsking] = useState<{ workId: string; step: "whyNot" | "have" | "opinion"; owned?: boolean } | null>(null);
  /** The book whose card has been opened up. */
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

  function question(work: Work, edition: Edition): { title: string; options: Option[] } {
    const { workId, step, owned = false } = asking!;
    if (step === "whyNot") return { title: t.discover.whyNot, options: [...whyNot({ work, edition }), "other" as const].map((r) => [r, t.discover.dismissReasons[r], () => dismiss(workId, r)]) };
    if (step === "have") {
      if (!child) return { title: t.discover.haveIt, options: [["yesHome", t.discover.yesHome, () => know(edition, true, null)]] };
      const next = (value: boolean) => () => setAsking({ workId, step: "opinion", owned: value });
      return { title: t.discover.haveIt, options: [["yesHome", t.discover.yesHome, next(true)], ["notHome", t.discover.notHome, next(false)]] };
    }
    const options: Option[] = RATINGS.map((r) => [r, t.ratings[r], () => know(edition, owned, r)]);
    if (owned && !edition.owned) options.push(["unread", t.discover.unread, () => know(edition, true, null)]);
    return { title: t.discover.opinion(child!.nickname), options };
  }

  function card(item: Recommendation) {
    const work = works.get(item.workId)!;
    const edition = work.editions.find((e) => e.id === item.editionId)!;
    const other = work.editions.find((e) => e.owned && e.language !== edition.language);
    const asked = asking?.workId === work.id && question(work, edition);
    const ask = () => setAsking({ workId: work.id, step: edition.owned ? "opinion" : "have", owned: edition.owned });
    const refuse = () => setAsking({ workId: work.id, step: "whyNot" });
    const canTell = child !== null || !edition.owned;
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
        {asked ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Text kind="strong" style={{ flex: 1 }}>{asked.title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t.form.cancel} hitSlop={12} onPress={() => setAsking(null)}><Icon name={{ ios: "xmark", android: "close", web: "close" }} /></Pressable>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{asked.options.map(([key, label, choose]) => <Chip key={key} icon={ANSWER_ICONS[key]} label={label} selected={false} onPress={choose} />)}</View>
          </View>
        ) : (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button column style={{ flex: 1 }} label={t.discover.dismiss} hint={`${t.discover.dismiss}: ${edition.title}`} icon={{ ios: "xmark", android: "close", web: "close" }} onPress={refuse} />
            {canTell && <Button column style={{ flex: 1 }} label={t.discover.known} hint={`${t.discover.known}: ${edition.title}`} icon={{ ios: "checkmark", android: "check", web: "check" }} onPress={ask} />}
            <Button column style={{ flex: 1 }} label={t.discover.save} hint={`${t.discover.save}: ${edition.title}`} icon={{ ios: "bookmark", android: "bookmark", web: "bookmark" }} onPress={() => want(work.id)} />
          </View>
        )}
        {open === work.id && (
          <Suggestion item={item} works={[...works.values()]} readers={readers} onClose={() => setOpen(null)} onWant={() => want(work.id)} onRefuse={refuse} onKnow={canTell ? ask : undefined} />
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
