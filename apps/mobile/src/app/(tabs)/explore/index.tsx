import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, FlatList, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import {
  ageOf, ANYTHING, explore, familiarBooks, nextWords, primaryEdition, setBook, setWord, STARTERS,
  type Choices, type Found, type Wish, type Work,
} from "@whatbook/shared";
import { TOPIC_HUES } from "@whatbook/shared/src/profile";
import { agesName, highlights, joinList, pointLines, wishName } from "@whatbook/shared/src/phrases";
import { Cover } from "../../../components/Cover";
import { TRAIT_ICONS } from "../../../components/Dna";
import { AgeSheet, BAN, BooksSheet, LanguageSheet, NOT, WordsSheet, YES, type Edit } from "../../../components/ExploreSheets";
import { WORD_ICONS } from "../../../components/icons";
import { Page } from "../../../components/Page";
import { Undo, type Answer } from "../../../components/Recommendations";
import { Suggestion } from "../../../components/Suggestion";
import { Tile, Tiles } from "../../../components/Tile";
import { Button, Card, Chip, ErrorNote, Glass, Icon, Loading, Text, tick, type IconName } from "../../../components/ui";
import { useAnswers } from "../../../components/useAnswers";
import { useFamily } from "../../../fresh";
import { TOGETHER, useApp } from "../../../session";
import { color, glow } from "../../../theme";
import type { ApiError } from "@whatbook/shared/src/client";

const NOTHING: Work[] = [];
const WORDS_ICON: IconName = { ios: "slider.horizontal.3", android: "tune", web: "tune" };
const BOOK_ICON: IconName = { ios: "text.book.closed", android: "book", web: "book" };
const DOWN: IconName = { ios: "chevron.down", android: "keyboard_arrow_down", web: "keyboard_arrow_down" };
const CLOSE: IconName = { ios: "xmark", android: "close", web: "close" };
const PLUS: IconName = { ios: "plus", android: "add", web: "add" };

/** Describing the book they would like by tapping words. */
export default function Explore() {
  const { t, locale, who, setWho } = useApp();
  const x = t.explore;
  const router = useRouter();
  const { family, error: unreachable, refresh } = useFamily();
  const works = family?.works ?? NOTHING;
  const [said, setChoices] = useState<Choices>(ANYTHING);
  const [open, setOpen] = useState<"words" | "books" | "age" | "language" | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failed, setFailed] = useState<ApiError | null>(null);
  const [pulling, setPulling] = useState(false);
  const list = useRef<FlatList>(null);
  const narrow = useWindowDimensions().width < 360;
  const byId = useMemo(() => new Map(works.map((w) => [w.id, w])), [works]);
  /** Without the books that have been deleted since. */
  const choices = useMemo(() => ({ ...said, like: said.like.filter((id) => byId.has(id)), unlike: said.unlike.filter((id) => byId.has(id)) }), [said, byId]);
  const together = who === TOGETHER && (family?.children.length ?? 0) > 1;
  const readers = useMemo(() => {
    const children = family?.children ?? [];
    const one = children.find((c) => c.id === who) ?? children[0];
    return together ? children : one ? [one] : [];
  }, [family, who, together]);
  const found = useMemo(() => explore(works, choices, readers, family?.feedback ?? []), [works, choices, readers, family]);
  const { error, want, unwant, refuse, know, canTell, question } = useAnswers(readers, setAnswer);
  const count = x.count(found.exact.length);
  const before = useRef(choices);
  useEffect(() => {
    if (before.current === choices) return;
    before.current = choices;
    AccessibilityInfo.announceForAccessibility(count);
  }, [choices, count]);

  if (!family) return <Page>{unreachable ? <ErrorNote error={unreachable} onRetry={refresh} /> : <Loading />}</Page>;
  if (!readers.length) {
    return (
      <Page onRefresh={refresh}>
        <Text>{t.discover.noChildren}</Text>
        <Button primary label={t.family.add} onPress={() => router.push("/profile/new")} />
      </Page>
    );
  }

  const titleOf = (id: string) => primaryEdition(byId.get(id)!, locale).title;
  const own = readers.map((c) => ageOf(c));
  const change = (edit: Edit) => setChoices(edit);
  const close = () => {
    setOpen(null);
    // Seen from the start, the new list makes sense.
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };
  const wishes: Wish[] = [...choices.yes.map((word) => ({ word, wanted: true })), ...choices.no.map((word) => ({ word, wanted: false }))];
  const books = [...choices.like.map((id) => ({ id, alike: true })), ...choices.unlike.map((id) => ({ id, alike: false }))];
  const begun = wishes.length + books.length > 0;
  const next = begun ? nextWords(found, choices) : [];
  const { exact, near } = found;
  const isWanted = (id: string) => readers.every((c) => family.feedback.some((f) => f.childId === c.id && f.workId === id && f.saved));
  const lines = (f: Found, met: boolean) => pointLines(met ? f.hits : f.misses, met, f, t, locale, titleOf);

  const chosen = (key: string, label: string, wanted: boolean, onPress: () => void) => {
    const look = wanted ? YES : NOT;
    return (
      <Pressable key={key} accessibilityRole="button" accessibilityLabel={x.remove(label)} onPress={() => {
        tick();
        onPress();
      }} style={[styles.chip, { backgroundColor: look.back, borderColor: look.line }]}>
        {!wanted && <Icon name={BAN} size={14} tint={look.ink} />}
        <Text numberOfLines={1} style={[styles.chipText, { color: look.ink }]}>{label}</Text>
        <Icon name={CLOSE} size={14} tint={look.ink} />
      </Pressable>
    );
  };
  const setting = (label: string, sheet: "age" | "language") => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(sheet)} style={styles.chip}>
      <Text style={styles.chipText}>{label}</Text>
      <Icon name={DOWN} size={15} />
    </Pressable>
  );

  const card = (f: Found) => {
    const { work, edition } = f;
    const saved = isWanted(work.id);
    const other = work.editions.find((e) => e.owned && e.language !== edition.language);
    const rating = !together && family.feedback.find((i) => i.workId === work.id && i.childId === readers[0].id)?.rating;
    const state = [edition.owned ? t.discover.atHome : other && t.discover.otherOwned(t.bookLanguage[other.language]), rating && t.ratings[rating]].filter(Boolean).join(" · ");
    const lacks = lines(f, false);
    return (
      <Card style={{ padding: 12 }}>
        <Pressable accessibilityRole="button" accessibilityHint={t.suggestion.full} onPress={() => setOpened(work.id)} style={{ flexDirection: "row", gap: 14 }}>
          <Cover edition={edition} author={work.author} width={96} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text kind="strong" accessibilityLanguage={edition.language} style={{ fontSize: 17, lineHeight: 22, fontWeight: "700" }}>{edition.title}</Text>
            <Text kind="muted">{[work.author, t.bookLanguage[edition.language]].filter(Boolean).join(" · ")}</Text>
            {!!state && <Text kind="muted" style={{ fontWeight: "600" }}>{state}</Text>}
            {lacks.length > 0 && <Text style={styles.lacks}>{lacks.join(" · ")}</Text>}
            {pointLines(f.hits.filter((p) => p.kind === "book" && p.alike), true, f, t, locale, titleOf).map((l) => <Text key={l} style={{ fontSize: 14, lineHeight: 19, color: color.accent, fontWeight: "600" }}>{l}</Text>)}
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 2, marginTop: 2 }}>
              {highlights(work.dna!, choices.yes).map((trait) => (
                <View key={trait} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Icon name={TRAIT_ICONS[trait]} size={15} tint={color.accent} /><Text kind="small">{t.traitWords[trait]}</Text></View>
              ))}
            </View>
            {/* Room for the button, which lies over the card and not inside its link. */}
            <View style={{ height: 50 }} />
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${saved ? x.saved : t.discover.save}: ${edition.title}`} accessibilityState={{ selected: saved }} aria-pressed={saved} onPress={() => (saved ? unwant : want)(work.id)}
          style={[styles.chip, styles.save, saved && { backgroundColor: YES.back, borderColor: YES.line }]}>
          <Icon name={saved ? { ios: "bookmark.fill", android: "bookmark_added", web: "bookmark_added" } : { ios: "bookmark", android: "bookmark", web: "bookmark" }} size={16} tint={saved ? YES.ink : color.ink} />
          <Text style={[styles.chipText, saved && { color: YES.ink }]}>{saved ? x.saved : t.discover.save}</Text>
        </Pressable>
      </Card>
    );
  };

  const current = opened && [...exact, ...near].find((f) => f.work.id === opened);
  const avoided = found.avoided.map((v) => (v === "scary" ? t.build.scary : t.topics[v]).toLocaleLowerCase(locale));
  const changed = begun || choices.ages !== null || choices.language !== null;
  /** In the bar as well, to be at hand however far down the list. */
  const shortcut = (label: string, icon: IconName, sheet: "words" | "books") => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(sheet)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={21} /></Pressable>
  );
  const way = (label: string, icon: IconName, sheet: "words" | "books") => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(sheet)} style={{ flex: 1 }}>
      <Glass interactive style={styles.way}><Icon name={icon} size={19} tint={color.accent} /><Text numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1, fontSize: narrow ? 14.5 : 16, fontWeight: "500" }}>{label}</Text></Glass>
    </Pressable>
  );
  const header = (
    <View style={{ gap: 12 }}>
      {family.children.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {family.children.map((c) => <Chip key={c.id} label={c.nickname} selected={!together && c.id === readers[0].id} onPress={() => setWho(c.id)} />)}
          <Chip label={t.discover.together} selected={together} onPress={() => setWho(TOGETHER)} />
        </ScrollView>
      )}
      <ErrorNote error={failed ?? error ?? unreachable} />
      <View accessibilityLabel={x.chosen} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {setting(agesName(choices.ages ?? own, t, locale), "age")}
        {setting(choices.language ? t.bookLanguage[choices.language] : x.anyLanguage, "language")}
        {wishes.map((w) => chosen(w.word, wishName(w, t), w.wanted, () => change((c) => setWord(c, w.word, null))))}
        {books.map(({ id, alike }) => chosen(id, (alike ? x.likeBook : x.unlikeBook)(titleOf(id)), alike, () => change((c) => setBook(c, id, null))))}
      </View>
      {!begun ? (
        <Tiles>
          {STARTERS.map((w, i) => (
            <Tile key={w.word} compact columns={3} on={false} icon={WORD_ICONS[w.word]} hue={TOPIC_HUES[w.word as keyof typeof TOPIC_HUES] ?? (i * 77 + 20) % 360} label={wishName(w, t)} onPress={() => change((c) => setWord(c, w.word, w.wanted))} />
          ))}
        </Tiles>
      ) : next.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={x.next} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {next.map((w) => (
            <Pressable key={w.word} accessibilityRole="button" accessibilityLabel={wishName(w, t)} onPress={() => {
              tick();
              change((c) => setWord(c, w.word, w.wanted));
            }} style={[styles.chip, { borderStyle: "dashed" }]}>
              <Icon name={PLUS} size={15} tint={color.accent} />
              <Text style={styles.chipText}>{wishName(w, t)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {way(x.words, WORDS_ICON, "words")}
        {way(x.like, BOOK_ICON, "books")}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
        <Text kind="heading" accessibilityLiveRegion="polite" style={{ flex: 1 }}>{count}</Text>
        {changed && (
          <Pressable accessibilityRole="button" accessibilityLabel={x.clear} onPress={() => {
            tick();
            change(() => ANYTHING);
          }} style={{ minHeight: 44, justifyContent: "center" }}><Text kind="muted" style={{ textDecorationLine: "underline" }}>{x.clear}</Text></Pressable>
        )}
      </View>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ headerRight: () => <View style={{ flexDirection: "row" }}>{shortcut(x.words, WORDS_ICON, "words")}{shortcut(x.like, BOOK_ICON, "books")}</View> }} />
      <FlatList
        ref={list} data={[...exact, ...(near.length ? ["near" as const] : []), ...near]} keyExtractor={(f) => (f === "near" ? f : f.work.id)} initialNumToRender={6} windowSize={7}
        contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ backgroundColor: color.paper, experimental_backgroundImage: glow }}
        contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 12, width: "100%", maxWidth: 640, alignSelf: "center" }}
        refreshing={pulling} onRefresh={() => {
          setPulling(true);
          refresh().finally(() => setPulling(false));
        }}
        ListHeaderComponent={header}
        ListFooterComponent={found.discarded > 0 || avoided.length > 0 ? (
          <Text kind="muted">{[found.discarded > 0 && x.discarded(found.discarded), avoided.length > 0 && x.avoided(joinList(avoided, locale))].filter(Boolean).join(" ")}</Text>
        ) : undefined}
        renderItem={({ item }) => (item === "near" ? <Text kind="heading" style={exact.length ? { marginTop: 12 } : { fontSize: 16, lineHeight: 22, color: color.muted, marginTop: -8 }}>{x.near}</Text> : card(item))}
      />
      <Undo answer={answer} onDone={() => setAnswer(null)} onFail={setFailed} />
      {open === "words" && <WordsSheet choices={choices} count={exact.length} onChange={change} onClose={close} />}
      {open === "books" && <BooksSheet works={works} first={familiarBooks(works, readers, family.feedback)} choices={choices} onChange={change} onClose={close} />}
      {open === "age" && <AgeSheet readers={readers} own={own} choices={choices} onChange={change} onClose={close} />}
      {open === "language" && <LanguageSheet choices={choices} onChange={change} onClose={close} />}
      {current && (
        <Suggestion item={{ workId: current.work.id, editionId: current.edition.id, label: "explore", because: [] }} works={works} readers={readers} wanted={isWanted(current.work.id)} onClose={() => setOpened(null)}
          why={begun && (
            <>
              <Text kind="heading" style={{ marginTop: 12 }}>{x.asked}</Text>
              {[true, false].flatMap((met) => lines(current, met).map((l) => (
                <View key={l} style={{ flexDirection: "row", gap: 9 }}>
                  <View style={{ marginTop: 2 }}><Icon name={met ? { ios: "checkmark", android: "check", web: "check" } : CLOSE} size={19} tint={met ? color.green : NOT.ink} /></View>
                  <Text style={{ flex: 1 }}>{l}</Text>
                </View>
              )))}
            </>
          )}
          onWant={() => (isWanted(current.work.id) ? unwant : want)(current.work.id)} onRefuse={() => refuse(current.work, current.edition)}
          onKnow={canTell(current.edition) ? () => know(current.work, current.edition) : undefined} />
      )}
      {question}
    </>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, maxWidth: "100%", paddingHorizontal: 13, borderRadius: 22, borderWidth: 1, borderColor: color.line, backgroundColor: "rgba(255,255,255,0.8)" },
  chipText: { flexShrink: 1, fontSize: 15, lineHeight: 20, fontWeight: "500" },
  lacks: { alignSelf: "flex-start", marginVertical: 2, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: "hidden", backgroundColor: "rgba(60,50,40,0.07)", fontSize: 14, lineHeight: 19, fontWeight: "500" },
  way: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 10, borderRadius: 25 },
  save: { position: "absolute", left: 122, bottom: 12 },
});
