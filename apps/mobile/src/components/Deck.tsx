import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { Pressable, StyleSheet, Text as Plain, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { RATINGS, plotIn, type Child, type DeckItem, type DismissReason, type Edition, type FeedbackPatch, type Rating, type Recommendation, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { aiNote } from "@whatbook/shared/src/phrases";
import { useApp } from "../session";
import { color, shadow } from "../theme";
import { Cover } from "./Cover";
import { DnaLine } from "./Dna";
import type { Option } from "./icons";
import { Question } from "./Question";
import type { Answer } from "./Recommendations";
import { Suggestion } from "./Suggestion";
import { Why } from "./Why";
import { Button, ErrorNote, Icon, Text } from "./ui";

type Way = "want" | "no" | "known";
interface Decision { item: DeckItem; text: string; undo: () => Promise<unknown> }
/** How far a card must travel to count. A quick flick counts too. */
const ENOUGH = 90;
const FLICK = 800;
const FLY_MS = 220;

/** Today's five books, one at a time: swipe, or use the buttons. */
export function Deck({ childId, name, items, works, child, reason, onMore, onAnswer, undo }: {
  childId: string;
  name: string;
  items: DeckItem[];
  works: Map<string, Work>;
  child: Child;
  reason: (item: Recommendation) => string;
  onMore: () => void;
  /** The last answer, to offer undoing it, or null when it could not be saved. */
  onAnswer: (answer: Answer | null) => void;
  /** Where that is offered. */
  undo: ReactNode;
}) {
  const { t, locale } = useApp();
  /** The cover gives way on a shorter phone, so that the answers stay in sight. */
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  /** The card takes the screen: what is left under the header and the names, down to the tabs. */
  const tall = Math.round(Math.max(470, height - insets.top - insets.bottom - 190));
  /** And the cover takes what the words and the answers leave. */
  const coverWidth = Math.round(Math.max(80, Math.min(230, (tall - 444) / 1.25)));
  /** The book whose card has been opened up. */
  const [opened, setOpened] = useState<string | null>(null);
  const still = useReducedMotion();
  /** Just refused, while we ask why. */
  const [refused, setRefused] = useState<Decision | null>(null);
  /** Tied to its book: the page may move on to another card while a question is open. */
  const [open, setAsking] = useState<{ workId: string; step: "have" | "opinion"; owned: boolean } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  /** Already decided, and on its way out: it stays on top until it has gone, and no other can be decided meanwhile. */
  const leaving = useRef<DeckItem | null>(null);
  const [, landed] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const card = useRef<Flight>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const [current, next] = items.map((i) => (i.workId === leaving.current?.workId ? leaving.current : i)).filter((i) => !i.decided);
  const asking = open?.workId === current?.workId ? open : null;

  const send = (action: () => Promise<unknown>, failed: () => void) => {
    action().catch((err) => {
      setError(toApiError(err));
      failed();
    });
  };

  const tell = ({ item, text, undo }: Decision) => onAnswer({ text: `${find(item).edition.title} · ${text}`, undo });

  function decide(way: Way, text: string, action: () => Promise<unknown>, undo: () => Promise<unknown>) {
    if (!current || leaving.current) return;
    const item = current;
    const ms = still ? 0 : FLY_MS;
    leaving.current = item;
    setError(null);
    setAsking(null);
    card.current?.fly(way, ms);
    Haptics.impactAsync(way === "want" ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    timer.current = setTimeout(() => {
      leaving.current = null;
      landed((n) => n + 1);
      const decision = { item, text, undo };
      if (way === "no") setRefused(decision);
      else tell(decision);
    }, ms);
    // A card that could not be saved comes back by itself.
    send(action, () => setTimeout(() => {
      setRefused((r) => (r?.item === item ? null : r));
      onAnswer(null);
    }, ms));
  }
  const feedback = (workId: string, patch: FeedbackPatch) => api.setFeedback(childId, workId, patch);
  const want = () => current && decide("want", t.discover.savedNotice,
    () => feedback(current.workId, { saved: true }), () => feedback(current.workId, { saved: false }));
  const refuse = () => current && decide("no", t.deck.dismissed,
    () => feedback(current.workId, { dismissed: true, dismissReason: "other" }), () => feedback(current.workId, { dismissed: false }));
  function know(edition: Edition, owned: boolean, rating: Rating | null) {
    const own = (value: boolean) => api.updateEdition(edition.workId, edition.id, { ...edition, owned: value });
    decide("known", rating ? t.discover.noted(name, t.ratings[rating]) : t.discover.addedHome,
      () => Promise.all([owned && own(true), rating && feedback(edition.workId, { rating })]),
      () => Promise.all([owned && own(false), rating && feedback(edition.workId, { rating: null })]));
  }
  const ask = () => current && !leaving.current && setAsking({ workId: current.workId, step: "have", owned: false });
  /** It is already discarded: without a reason, we were only not told why. */
  function because(why: DismissReason | null) {
    const { item } = refused!;
    setRefused(null);
    tell(why ? { ...refused!, text: t.discover.learned[why] } : refused!);
    if (why) send(() => feedback(item.workId, { dismissed: true, dismissReason: why }), () => {});
  }

  /** Letting go over the cover must not open the book. */
  const dragged = useRef(0);
  const moved = () => {
    dragged.current = Date.now();
  };
  const swiped = (wanted: boolean) => (wanted ? want() : refuse());
  const find = (item: DeckItem) => {
    const work = works.get(item.workId)!;
    return { work, edition: work.editions.find((e) => e.id === item.editionId)! };
  };
  const content = (item: DeckItem) => {
    const { work, edition } = find(item);
    return (
      <Pressable style={styles.content} accessibilityRole="button" accessibilityHint={t.suggestion.open(edition.title)} onPress={() => !leaving.current && Date.now() - dragged.current > 250 && setOpened(work.id)}>
        <Cover edition={edition} author={work.author} width={coverWidth} />
        <Text kind="heading" accessibilityRole="text" accessibilityLanguage={edition.language} style={styles.centre}>{edition.title}</Text>
        <View style={styles.byline}>
          {work.author && <Text kind="muted" style={{ flexShrink: 1 }}>{work.author}</Text>}
          {/* The language as a round flag, named for screen readers. */}
          <View accessible accessibilityRole="image" accessibilityLabel={t.bookLanguage[edition.language]} style={styles.flag}>
            <Plain style={{ fontSize: 28, lineHeight: 34 }}>{edition.language === "es" ? "🇪🇸" : "🇬🇧"}</Plain>
          </View>
          {aiNote(work, t) && <View accessible accessibilityLabel={aiNote(work, t)!} style={styles.ai}><Text kind="small">{t.deck.ai}</Text></View>}
        </View>
        <Why centred>{reason(item)}</Why>
        {work.dna ? <DnaLine dna={work.dna} plot={plotIn(work, locale)} /> : work.plot && <Text numberOfLines={3} style={styles.centre}>{plotIn(work, locale)!.text}</Text>}
      </Pressable>
    );
  };

  function question(edition: Edition): { title: string; options: Option[] } {
    if (asking!.step === "have") {
      const then = (owned: boolean) => () => setAsking({ workId: edition.workId, step: "opinion", owned });
      return { title: t.discover.haveIt, options: [["yesHome", t.discover.yesHome, then(true)], ["notHome", t.discover.notHome, then(false)]] };
    }
    const options: Option[] = RATINGS.map((r) => [r, t.ratings[r], () => know(edition, asking!.owned, r)]);
    if (asking!.owned) options.push(["unread", t.discover.unread, () => know(edition, true, null)]);
    return { title: t.discover.opinion(name), options };
  }

  const count = items.filter((i) => i.decided).length;
  return (
    <View style={{ gap: 14 }}>
      {undo}
      <View style={{ height: tall }}>
        <View pointerEvents="none" accessible accessibilityLabel={t.deck.progress(count, items.length)} style={styles.dots}>
          {items.map((i, n) => <View key={i.workId} style={[styles.dot, n < count && { backgroundColor: color.accent }]} />)}
        </View>
        {/* Each keeps its place when the one above it leaves, so nothing jumps. */}
        {next && <SwipeCard key={next.workId} top={false} open={false}>{content(next)}</SwipeCard>}
        {current ? (
          <SwipeCard key={current.workId} ref={card} top open={!asking} onMoved={moved} onSwiped={swiped}>{content(current)}</SwipeCard>
        ) : (
          <View style={styles.end}>
            <Icon name={{ ios: "checkmark.circle", android: "check_circle", web: "check_circle" }} size={44} tint={color.accent} />
            <Text kind="heading">{t.deck.done}</Text>
            <Text kind="muted">{t.deck.tomorrow}</Text>
            <Button label={t.deck.more} onPress={onMore} />
          </View>
        )}
        {current && (
          <View style={styles.answers}>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Button style={{ flex: 1 }} label={t.deck.no} icon={{ ios: "xmark", android: "close", web: "close" }} onPress={refuse} />
              <Button primary style={{ flex: 1 }} label={t.discover.save} icon={{ ios: "bookmark", android: "bookmark", web: "bookmark" }} onPress={want} />
            </View>
            {/* The third answer is quieter. */}
            <Pressable accessibilityRole="button" accessibilityLabel={t.discover.known} onPress={ask} style={({ pressed }) => [styles.known, pressed && { opacity: 0.6 }]}>
              <Icon name={{ ios: "checkmark", android: "check", web: "check" }} size={16} tint={color.muted} />
              <Text kind="muted" style={{ textDecorationLine: "underline" }}>{t.discover.known}</Text>
            </Pressable>
          </View>
        )}
      </View>
      {current && current.workId === opened && current.because.length > 0 && (
        <Suggestion item={current} works={[...works.values()]} readers={[child]} onClose={() => setOpened(null)} onWant={want} onRefuse={refuse} onKnow={ask} />
      )}
      <ErrorNote error={error} />
      {asking && <Question {...question(find(current).edition)} about={find(current).edition.title} cancel={t.form.cancel} onCancel={() => setAsking(null)} />}
      {refused && works.has(refused.item.workId) && (
        <Question title={t.discover.whyNot} about={find(refused.item).edition.title} cancel={t.phone.close} onCancel={() => because(null)}
          options={[...whyNot(find(refused.item)), "other" as const].map((r) => [r, t.discover.dismissReasons[r], () => because(r)])} />
      )}
    </View>
  );
}

interface Flight { fly: (way: Way, ms: number) => void }
/** A card that follows the finger. The one underneath waits, a little smaller, until it is on top. */
function SwipeCard({ top, open, onMoved, onSwiped, children, ref }: {
  top: boolean;
  /** Whether it can be swiped now. */
  open: boolean;
  onMoved?: () => void;
  onSwiped?: (wanted: boolean) => void;
  children: ReactNode;
  ref?: Ref<Flight>;
}) {
  const { t } = useApp();
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const scale = useSharedValue(top ? 1 : 0.95);
  useEffect(() => {
    scale.value = withTiming(top ? 1 : 0.95, { duration: 160 });
  }, [top]);
  useImperativeHandle(ref, () => ({
    fly: (way, duration) => {
      if (way === "known") y.value = withTiming(-900, { duration });
      else x.value = withTiming((way === "want" ? 1 : -1) * (width + 80), { duration });
    },
  }), [width]);

  const pan = usePanGesture({
    enabled: top && open,
    // Sideways moves the card; up and down still scrolls the page.
    activeOffsetX: [-12, 12],
    failOffsetY: [-14, 14],
    onActivate: () => {
      "worklet";
      if (onMoved) scheduleOnRN(onMoved);
    },
    onUpdate: (e) => {
      "worklet";
      x.value = e.translationX;
    },
    onDeactivate: (e) => {
      "worklet";
      if (onMoved) scheduleOnRN(onMoved);
      const far = Math.abs(e.translationX) > ENOUGH || (Math.abs(e.velocityX) > FLICK && Math.sign(e.velocityX) === Math.sign(e.translationX));
      if (far && !e.canceled && onSwiped) scheduleOnRN(onSwiped, e.translationX > 0);
      else x.value = withSpring(0, { damping: 18 });
    },
  });
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${x.value / 24}deg` }, { scale: scale.value }] }));
  const yes = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [15, ENOUGH], [0, 1], "clamp") }));
  const no = useAnimatedStyle(() => ({ opacity: interpolate(-x.value, [15, ENOUGH], [0, 1], "clamp") }));
  const hidden = { "aria-hidden": true, accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" } as const;
  return (
    <GestureDetector gesture={pan}>
      <Animated.View testID={top ? "card" : undefined} {...(top ? {} : hidden)} pointerEvents={top ? "auto" : "none"} style={[styles.card, top ? styles.front : styles.behind, place]}>
        {children}
        <Animated.View pointerEvents="none" {...hidden} style={[styles.stamp, { left: 18, borderColor: color.green, transform: [{ rotate: "-12deg" }] }, yes]}><Text kind="strong" style={{ color: color.green }}>{t.discover.save}</Text></Animated.View>
        <Animated.View pointerEvents="none" {...hidden} style={[styles.stamp, { right: 18, borderColor: color.danger, transform: [{ rotate: "12deg" }] }, no]}><Text kind="strong" style={{ color: color.danger }}>{t.deck.no}</Text></Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** Reasons that can teach us something about this book. */
export const whyNot = ({ work, edition }: { work: Work; edition: Edition }): DismissReason[] => [
  ...(work.dna?.topics.length ? ["topic" as const] : []), "tooEasy", "tooHard", edition.language === "es" ? "languageEs" : "languageEn",
];

const styles = StyleSheet.create({
  dots: { position: "absolute", zIndex: 3, top: 12, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 5 },
  answers: { position: "absolute", zIndex: 2, left: 14, right: 14, bottom: 8, gap: 4 },
  byline: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  flag: { width: 20, height: 20, borderRadius: 10, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  ai: { borderWidth: 1, borderColor: color.line, borderRadius: 999, paddingHorizontal: 6 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: color.line },
  card: { backgroundColor: color.card, borderRadius: 30, ...shadow },
  front: { zIndex: 1, flex: 1 },
  behind: { ...StyleSheet.absoluteFill, overflow: "hidden" },
  content: { flex: 1, paddingHorizontal: 16, paddingTop: 30, paddingBottom: 116, gap: 6, alignItems: "center", justifyContent: "center" },
  centre: { textAlign: "center" },
  known: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 16 },
  stamp: { position: "absolute", top: 24, borderWidth: 3, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 3, backgroundColor: "#fff" },
  end: { minHeight: 300, alignItems: "center", justifyContent: "center", gap: 8 },
});
