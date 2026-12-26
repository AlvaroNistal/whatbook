import { useState } from "react";
import { Keyboard, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import {
  KINDS, LANGUAGES, primaryEdition, searchWorks, setBook, setWord, THEMES, TOPICS, TRAITS,
  type Child, type Choices, type Work,
} from "@whatbook/shared";
import { agesName, wordName } from "@whatbook/shared/src/phrases";
import { useApp } from "../session";
import { color, shadow } from "../theme";
import { Cover } from "./Cover";
import { WORD_ICONS } from "./icons";
import { Sheet } from "./Sheet";
import { Button, field, Icon, Text, tick, type IconName } from "./ui";

export type Edit = (choices: Choices) => Choices;
interface Props { choices: Choices; onChange: (edit: Edit) => void; onClose: () => void }

export const YES = { back: "#e3f0e7", line: "#bcd6c4", ink: "#2a5a3c" };
export const NOT = { back: "#fbe6e2", line: "#efc4bb", ink: "#9c2a1f" };
export const BAN: IconName = { ios: "nosign", android: "block", web: "block" };
const CHECK: IconName = { ios: "checkmark", android: "check", web: "check" };

/** Whether what is tapped next is wanted or not. */
function Mode({ wanted, labels, onChange }: { wanted: boolean; labels: [yes: string, no: string]; onChange: (wanted: boolean) => void }) {
  return (
    <View style={styles.switch}>
      {[true, false].map((v) => {
        const on = wanted === v;
        const look = v ? YES : NOT;
        const label = labels[v ? 0 : 1];
        return (
          <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} aria-pressed={on} onPress={() => {
            tick();
            onChange(v);
          }} style={[styles.half, { flexGrow: Math.max(label.length, 12), flexBasis: 0 }, on && { backgroundColor: look.back }]}>
            <Icon name={v ? CHECK : BAN} size={17} tint={on ? look.ink : color.muted} />
            <Text style={{ flexShrink: 1, fontSize: 14.5, lineHeight: 18, textAlign: "center", fontWeight: "500", color: on ? look.ink : color.ink }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const GROUPS = { topics: TOPICS, traits: [...TRAITS, ...KINDS], themes: THEMES } as const;

/** Every word, wanted or unwanted, with the number of books they leave. */
export function WordsSheet({ choices, count, onChange, onClose }: Props & { count: number }) {
  const { t } = useApp();
  const [wanted, setWanted] = useState(true);
  const [group, setGroup] = useState<keyof typeof GROUPS>("topics");
  /** On the narrowest phones the words matter more than their pictures. */
  const narrow = useWindowDimensions().width < 360;
  const names = { topics: t.dna.topics, traits: t.explore.traitsTab, themes: t.explore.themesTab };
  return (
    <Sheet title={t.explore.start} onClose={onClose} footer={<View accessibilityLiveRegion="polite"><Button primary label={t.explore.see(count)} onPress={onClose} /></View>}>
      <Mode wanted={wanted} labels={[t.explore.want, t.explore.avoid]} onChange={setWanted} />
      <View style={styles.switch}>
        {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((g) => {
          const n = GROUPS[g].filter((w) => choices.yes.includes(w) || choices.no.includes(w)).length;
          return (
            <Pressable key={g} accessibilityRole="button" accessibilityLabel={n ? `${names[g]}: ${n}` : names[g]} accessibilityState={{ selected: group === g }} aria-pressed={group === g} onPress={() => setGroup(g)} style={[styles.half, group === g && { backgroundColor: "#fff", ...shadow }]}>
              <Text style={{ fontSize: 14, fontWeight: "500" }}>{names[g]}</Text>
              {n > 0 && <View style={styles.badge}><Text style={{ color: "#fff", fontSize: 11, lineHeight: 14, fontWeight: "600" }}>{n}</Text></View>}
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
        {GROUPS[group].map((word) => {
          const state = choices.yes.includes(word) ? true : choices.no.includes(word) ? false : null;
          const look = state === null ? null : state ? YES : NOT;
          const name = wordName(word, t);
          return (
            <Pressable key={word} accessibilityRole="button" accessibilityState={{ selected: state !== null }} aria-pressed={state !== null}
              accessibilityLabel={state === null ? name : `${name}: ${state ? t.explore.want : t.explore.avoid}`} onPress={() => {
                tick();
                // The same answer again takes it back.
                onChange((c) => setWord(c, word, (wanted ? c.yes : c.no).includes(word) ? null : wanted));
              }} style={[styles.word, look && { backgroundColor: look.back, borderColor: look.line }]}>
              {(!narrow || state === false) && <Icon name={state === false ? BAN : WORD_ICONS[word]} size={17} tint={look?.ink ?? color.accent} />}
              <Text style={{ fontSize: 14.5, fontWeight: "500", color: look?.ink ?? color.ink, textDecorationLine: state === false ? "line-through" : "none" }}>{name}</Text>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

/** Real books to look for something like them, or nothing like them. */
export function BooksSheet({ works, first, choices, onChange, onClose }: Props & { works: Work[]; /** Shown before typing. */ first: Work[] }) {
  const { t, locale } = useApp();
  const [alike, setAlike] = useState(true);
  const [query, setQuery] = useState("");
  const chosen = [...choices.like, ...choices.unlike];
  const shown = (query.trim() ? searchWorks(works, query) : first).filter((w) => w.dna && !chosen.includes(w.id)).slice(0, 12);
  return (
    <Sheet title={t.explore.book} onClose={onClose}>
      <Mode wanted={alike} labels={[t.explore.like, t.explore.unlike]} onChange={setAlike} />
      <TextInput accessibilityLabel={t.explore.findBook} placeholder={t.explore.findBook} placeholderTextColor={color.muted} value={query} onChangeText={setQuery} returnKeyType="search" autoCorrect={false} clearButtonMode="while-editing" maxLength={200} style={field} />
      {shown.map((w) => {
        const edition = primaryEdition(w, locale);
        return (
          <Pressable key={w.id} accessibilityRole="button" accessibilityLabel={[edition.title, w.author].filter(Boolean).join(", ")} onPress={() => {
            tick();
            Keyboard.dismiss();
            onChange((c) => setBook(c, w.id, alike));
            onClose();
          }} style={({ pressed }) => [styles.book, pressed && { opacity: 0.6 }]}>
            <Cover edition={edition} author={w.author} width={44} />
            <View style={{ flex: 1 }}>
              <Text kind="strong" accessibilityLanguage={edition.language}>{edition.title}</Text>
              {w.author && <Text kind="muted">{w.author}</Text>}
            </View>
          </Pressable>
        );
      })}
      {!shown.length && !!query.trim() && <Text kind="muted" accessibilityLiveRegion="polite">{t.explore.noBook}</Text>}
    </Sheet>
  );
}

function Pick({ label, hint, on, onPress, centred = false }: { label: string; hint?: string; on: boolean; onPress: () => void; centred?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={hint ?? label} accessibilityState={{ selected: on }} aria-pressed={on} onPress={() => {
      tick();
      onPress();
    }} style={({ pressed }) => [styles.pick, centred && { width: "31.5%", alignItems: "center" }, on && { backgroundColor: color.ink }, pressed && { opacity: 0.6 }]}>
      <Text style={{ fontWeight: "500", fontSize: centred ? 18 : 16, color: on ? "#fff" : color.ink }}>{label}</Text>
    </Pressable>
  );
}

const AGES = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** One tap: the age of whoever it is for, another one, or any. */
export function AgeSheet({ readers, own, choices, onChange, onClose }: Props & { readers: Child[]; /** Their ages. */ own: number[] }) {
  const { t, locale } = useApp();
  const pick = (ages: number[] | null) => () => {
    onChange((c) => ({ ...c, ages }));
    onClose();
  };
  const theirs = agesName(own, t, locale);
  return (
    <Sheet small title={t.explore.age} onClose={onClose}>
      <Pick label={readers.length === 1 ? t.explore.ageOf(readers[0].nickname, theirs) : t.explore.ageOfAll(theirs)} on={choices.ages === null} onPress={pick(null)} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: "2.7%", rowGap: 8 }}>
        {AGES.map((n) => <Pick key={n} centred label={String(n)} hint={agesName([n], t, locale)} on={choices.ages?.length === 1 && choices.ages[0] === n} onPress={pick([n])} />)}
      </View>
      <Pick label={t.explore.anyAge} on={choices.ages?.length === 0} onPress={pick([])} />
    </Sheet>
  );
}

export function LanguageSheet({ choices, onChange, onClose }: Props) {
  const { t } = useApp();
  return (
    <Sheet small title={t.explore.language} onClose={onClose}>
      {[null, ...LANGUAGES].map((language) => (
        <Pick key={language ?? "any"} label={language ? t.bookLanguage[language] : t.explore.anyLanguage} on={choices.language === language} onPress={() => {
          onChange((c) => ({ ...c, language }));
          onClose();
        }} />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  switch: { flexDirection: "row", gap: 3, padding: 3, borderRadius: 26, backgroundColor: "rgba(60,50,40,0.08)" },
  half: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: 4, borderRadius: 23 },
  badge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, backgroundColor: color.ink },
  word: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, borderColor: color.line, backgroundColor: "#fff" },
  book: { flexDirection: "row", alignItems: "center", gap: 14, padding: 10, borderRadius: 20, backgroundColor: "#fff" },
  pick: { minHeight: 52, justifyContent: "center", paddingHorizontal: 18, borderRadius: 26, backgroundColor: "#fff" },
});
