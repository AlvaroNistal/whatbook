import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, ActivityIndicator, Alert, BackHandler, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import Slider from "@react-native-community/slider";
import { randomUUID } from "expo-crypto";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ageOf, AVOIDS, birthYearFor, EXPOSURES, LANGUAGES, primaryEdition, READING_LEVELS, STYLES, TOPICS, type Child, type ChildInput, type HeardLanguage, type HeardProfile, type Language, type Topic, type Work } from "@whatbook/shared";
import { toApiError, type ApiError, type Recording } from "@whatbook/shared/src/client";
import {
  acceptLanguages, assumed, booksToPick, done, EMPTY, enoughAt, exposure, factsOf, finish, FIRST_AGE, merge, missing, OLDEST, REQUIRED, spoken, STEPS,
  toDraft, toggle, TOPIC_HUES, withNewBook, YOUNGEST, type Draft, type Step,
} from "@whatbook/shared/src/profile";
import { api } from "../api";
import { drafts } from "../drafts";
import { useRecorder } from "../recorder";
import { useApp } from "../session";
import { color } from "../theme";
import { Cover } from "./Cover";
import { TRAIT_ICONS } from "./Dna";
import { Page } from "./Page";
import { Button, Card, Chip, ErrorNote, field, Icon, Text, type IconName } from "./ui";

const STEP_ICONS: Record<Step, IconName> = {
  name: { ios: "face.smiling", android: "sentiment_satisfied", web: "sentiment_satisfied" },
  age: { ios: "birthday.cake", android: "cake", web: "cake" },
  books: { ios: "heart", android: "favorite", web: "favorite" },
  listens: { ios: "ear", android: "hearing", web: "hearing" },
  reads: { ios: "book", android: "menu_book", web: "menu_book" },
  interests: { ios: "sparkles", android: "auto_awesome", web: "auto_awesome" },
  styles: { ios: "wand.and.stars", android: "auto_fix_high", web: "auto_fix_high" },
  more: { ios: "ellipsis.bubble", android: "chat", web: "chat" },
};
const TOPIC_ICONS: Record<Topic, IconName> = {
  animals: { ios: "pawprint.fill", android: "pets", web: "pets" },
  dinosaurs: { ios: "lizard.fill", android: "footprint", web: "footprint" },
  science: { ios: "testtube.2", android: "science", web: "science" },
  space: { ios: "moon.stars.fill", android: "rocket_launch", web: "rocket_launch" },
  nature: { ios: "leaf.fill", android: "eco", web: "eco" },
  sea: { ios: "water.waves", android: "waves", web: "waves" },
  family: { ios: "house.fill", android: "home", web: "home" },
  school: { ios: "backpack.fill", android: "backpack", web: "backpack" },
  food: { ios: "fork.knife", android: "restaurant", web: "restaurant" },
  bedtime: { ios: "bed.double.fill", android: "bedtime", web: "bedtime" },
  monsters: { ios: "eyes", android: "visibility", web: "visibility" },
  magic: { ios: "wand.and.stars", android: "auto_fix_high", web: "auto_fix_high" },
  colours: { ios: "paintpalette.fill", android: "palette", web: "palette" },
  books: { ios: "books.vertical.fill", android: "auto_stories", web: "auto_stories" },
};
const READING_ICONS: Record<(typeof READING_LEVELS)[number], IconName> = {
  notYet: { ios: "ear", android: "hearing", web: "hearing" }, starting: { ios: "leaf", android: "eco", web: "eco" }, confident: { ios: "graduationcap", android: "school", web: "school" },
};
const MIC: IconName = { ios: "mic.fill", android: "mic", web: "mic" };
const CHECK: IconName = { ios: "checkmark", android: "check", web: "check" };
const tick = () => void Haptics.selectionAsync().catch(() => {});

/** Creates or edits a profile: by talking, one question at a time, or both. */
export function ProfileBuilder({ child, works: library, onSave, onCancel }: {
  child?: Child;
  works: Work[];
  onSave: (input: ChildInput) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useApp();
  const draftId = child?.id ?? "new";
  /** Left halfway. */
  const [kept] = useState(() => drafts.get(draftId));
  const [draft, setDraft] = useState<Draft>(() => kept ?? (child ? toDraft(child) : EMPTY));
  /** Null until the server says. */
  const [canTalk, setCanTalk] = useState<boolean | null>(null);
  const [view, setView] = useState<"start" | "talk" | "summary" | Step>(child || kept ? "summary" : "start");
  /** Favourites added to the library while saving. */
  const [created, setCreated] = useState<Work[]>([]);
  const works = [...library, ...created];
  /** Walking through every question, rather than fixing one from the summary. */
  const [touring, setTouring] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const untouched = useRef(draft);

  useEffect(() => {
    api.features().then((f) => setCanTalk(f.listen), () => setCanTalk(false));
  }, []);
  useEffect(() => {
    if (draft !== untouched.current) drafts.set(draftId, draft);
  }, [draft]);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const name = draft.nickname.trim();
  const gaps = missing(draft);
  const index = STEPS.indexOf(view as Step);

  const cancel = () => {
    const leave = () => {
      drafts.delete(draftId);
      onCancel();
    };
    if (!kept && draft === untouched.current) return leave();
    if (Platform.OS === "web") return void (window.confirm(t.build.confirmCancel) && leave());
    Alert.alert(child ? child.nickname : t.family.add, t.build.confirmCancel, [{ text: t.build.back, style: "cancel" }, { text: t.phone.discard, style: "destructive", onPress: leave }]);
  };
  const back = () => {
    if (saving) return;
    if (view === "start" || view === "summary") return cancel();
    if (view === "talk") return setView(messages.length || child || draft !== EMPTY ? "summary" : "start");
    setView(!touring ? "summary" : index ? STEPS[index - 1] : "start");
  };
  const goBack = useRef(back);
  goBack.current = back;
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      goBack.current();
      return true;
    });
    return () => listener.remove();
  }, []);

  async function save() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(await finish(draft, api, (work, change) => {
        setCreated((c) => [...c, work]);
        set(change);
      }));
      drafts.delete(draftId);
    } catch (err) {
      setError(toApiError(err));
      setSaving(false);
    }
  }

  if (view === "start") {
    return (
      <Frame title={t.build.start} view={view} bar={<Button style={{ flex: 1 }} label={t.form.cancel} onPress={cancel} />}>
        <Text>{t.build.startHint}</Text>
        {canTalk === null ? <ActivityIndicator color={color.accent} style={{ height: 120 }} /> : (
          <>
            {canTalk && <Path icon={MIC} title={t.build.talk} hint={t.build.talkHint} onPress={() => setView("talk")} strong />}
            <Path icon={STEP_ICONS.interests} title={t.build.steps} hint={t.build.stepsHint} strong={!canTalk} onPress={() => {
              setTouring(true);
              setView("name");
            }} />
          </>
        )}
      </Frame>
    );
  }

  if (view === "talk") {
    return (
      <Talk draft={draft} onBack={back} onHeard={(heard) => {
        setDraft((d) => merge(d, heard, works, randomUUID));
        setMessages((m) => [...m, heard.text]);
        setTouring(false);
        setView("summary");
      }} />
    );
  }

  if (view === "summary") {
    const required = gaps.filter((s) => REQUIRED.includes(s));
    const facts = factsOf(draft, works, t);
    return (
      <Frame title={name || t.build.summary} view={view} bar={
        <>
          <Button label={t.form.cancel} onPress={cancel} disabled={saving} />
          {required.length
            ? <Button primary style={{ flex: 1 }} label={t.build.complete(t.build.short[required[0]])} onPress={() => setView(required[0])} />
            : <Button primary style={{ flex: 1 }} busy={saving} label={saving ? t.form.saving : t.build.save} onPress={save} />}
        </>
      }>
        {kept && !messages.length && <Text kind="muted">{t.build.resumed}</Text>}
        {messages.map((m, i) => <Text key={i} style={[styles.bubble, styles.mine]}>{m}</Text>)}
        {!child && <Text accessibilityLiveRegion="polite" style={styles.bubble}>{gaps.length ? t.build.replyMissing(name, gaps.slice(0, 3).map((s) => t.build.need[s])) : t.build.replyDone(name)}</Text>}
        {canTalk && <Button icon={MIC} label={messages.length ? t.build.anotherMessage : t.build.talkShort} disabled={saving} onPress={() => setView("talk")} />}
        <Card style={{ padding: 0, gap: 0 }}>
          {STEPS.map((s, i) => {
            const complete = done[s](draft);
            const tag = complete ? (s === "listens" && assumed(draft) ? t.build.assumed : null) : s === "more" ? null : t.build.missing;
            const value = facts[s].length ? facts[s].join(" · ") : s === "more" ? t.build.optional : t.build.tapToAnswer;
            return (
              <Pressable key={s} accessibilityRole="button" accessibilityLabel={[t.build.short[s], value, tag].filter(Boolean).join(", ")} disabled={saving} style={({ pressed }) => [styles.fact, i > 0 && styles.line, pressed && { opacity: 0.6 }]} onPress={() => {
                setTouring(false);
                setView(s);
              }}>
                <Icon name={STEP_ICONS[s]} tint={color.accent} />
                <View style={{ flex: 1 }}>
                  <Text kind="strong">{t.build.short[s]}</Text>
                  <Text kind="muted">{value}</Text>
                </View>
                {tag ? <Text kind="small" style={styles.tag}>{tag}</Text> : complete && <Icon name={CHECK} size={18} tint={color.green} />}
              </Pressable>
            );
          })}
        </Card>
        <ErrorNote error={error} />
      </Frame>
    );
  }

  const enough = !child && touring && enoughAt(draft, view);
  const complete = done[view](draft);
  const needed = REQUIRED.includes(view);
  const next = () => {
    if (!complete && needed) return;
    if (view === "listens") setDraft(acceptLanguages);
    if (!touring || index === STEPS.length - 1) return setView("summary");
    setView(STEPS[index + 1]);
  };
  return (
    <Frame title={t.build.ask[view](name)} view={view} top={touring && (
      <View accessible accessibilityLabel={t.build.progress(index + 1, STEPS.length)} style={{ flexDirection: "row", gap: 5, marginBottom: 8 }}>
        {STEPS.map((s, i) => <View key={s} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= index ? color.accent : color.line }} />)}
      </View>
    )} bar={
      <>
        <Button label={t.build.back} onPress={back} disabled={saving} />
        <Button primary style={{ flex: 1 }} disabled={saving || (!complete && needed)} onPress={next} label={!touring ? t.build.ready : complete || needed ? t.build.next : t.build.skip} />
      </>
    }>
      {!!t.build.hint[view] && <Text kind="muted">{t.build.hint[view]}</Text>}
      {view === "listens" && !complete && <Text accessibilityLiveRegion="polite" style={{ color: color.danger }}>{t.build.oneLanguage}</Text>}
      <StepFields key={view} step={view} draft={draft} set={set} works={works} onNext={next} />
      {enough && (
        <Card style={{ gap: 8 }}>
          <Button icon={STEP_ICONS.interests} busy={saving} label={saving ? t.form.saving : t.build.early(name)} onPress={save} />
          <Text kind="small" style={{ color: color.muted }}>{assumed(draft) ? t.build.earlyAssumed : t.build.earlyHint}</Text>
        </Card>
      )}
      <ErrorNote error={error} />
    </Frame>
  );
}

/** One screen of the wizard: what it asks, and its buttons always within reach, above the keyboard. */
function Frame({ title, view, top, bar, children }: { title: string; view: string; top?: ReactNode; bar: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  // Screen readers hear each new question.
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) AccessibilityInfo.announceForAccessibility(title);
    first.current = false;
  }, [view]);
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: color.paper }}>
      <Page key={view} contentInsetAdjustmentBehavior="never" automaticallyAdjustKeyboardInsets={false} contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: 24 }}>
        {top}
        <Text kind="title">{title}</Text>
        {children}
      </Page>
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>{bar}</View>
    </KeyboardAvoidingView>
  );
}

const Path = ({ icon, title, hint, onPress, strong }: { icon: IconName; title: string; hint: string; onPress: () => void; strong: boolean }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${hint}`} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
    <Card style={{ alignItems: "center", gap: 8, paddingVertical: 26 }}>
      <View style={[styles.round, { backgroundColor: strong ? color.accent : color.wash }]}><Icon name={icon} size={32} tint={strong ? "#fff" : color.accent} /></View>
      <Text kind="heading" accessibilityRole="text" style={{ textAlign: "center" }}>{title}</Text>
      <Text kind="muted" style={{ textAlign: "center" }}>{hint}</Text>
    </Card>
  </Pressable>
);

/** The prompts stay in view while they talk, and tick off what we already know. */
function Talk({ draft, onHeard, onBack }: { draft: Draft; onHeard: (heard: HeardProfile) => void; onBack: () => void }) {
  const { t } = useApp();
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [thinking, setThinking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** Kept so that a failed upload can be sent again without repeating it aloud. */
  const [unsent, setUnsent] = useState<{ message: Recording | string; label: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  async function send(message: Recording | string) {
    setThinking(true);
    setNotice(null);
    setUnsent(null);
    try {
      const heard = await api.listen(message);
      if (alive.current) onHeard(heard);
    } catch (err) {
      if (!alive.current) return;
      const { code } = toApiError(err);
      setNotice(t.errors[code] ?? t.errors.server);
      if (code !== "noSpeech" && code !== "audio" && code !== "aiLimit") setUnsent({ message, label: t.build.sendAgain });
      setThinking(false);
    }
  }
  const { recording, seconds, level, start, stop, cancel } = useRecorder({
    onDone: send,
    onCut: (message) => {
      setNotice(t.phone.interrupted);
      setUnsent({ message, label: t.phone.sendIt });
    },
    onFail: () => setNotice(t.errors.audio),
  });
  const begin = () => {
    setNotice(null);
    setUnsent(null);
    start().then(tick, () => {
      setNotice(t.phone.noMic);
      setTyping(true);
    });
  };
  const leave = () => void cancel().finally(onBack);

  return (
    <Frame title={recording ? t.build.listening : t.build.tellUs(draft.nickname.trim())} view="talk" bar={
      <>
        <Button label={t.build.back} onPress={leave} disabled={thinking} />
        {typing && !thinking && <Button primary style={{ flex: 1 }} label={t.build.send} disabled={!text.trim()} onPress={() => void send(text.trim())} />}
      </>
    }>
      {thinking ? (
        <View accessibilityLiveRegion="polite" style={{ alignItems: "center", gap: 12, padding: 24 }}><ActivityIndicator size="large" color={color.accent} /><Text>{t.build.understanding}</Text></View>
      ) : typing ? (
        <>
          <TextInput accessibilityLabel={t.build.tellUs(draft.nickname.trim())} multiline autoFocus maxLength={4000} value={text} onChangeText={setText} placeholder={t.build.placeholder} placeholderTextColor={color.muted} style={[field, { minHeight: 130, textAlignVertical: "top" }]} />
          <Button icon={MIC} label={t.build.talkShort} onPress={() => setTyping(false)} />
        </>
      ) : (
        <View style={{ alignItems: "center", gap: 14, paddingVertical: 8 }}>
          <View style={{ width: 160, height: 160, alignItems: "center", justifyContent: "center" }}>
            {recording && <View style={[StyleSheet.absoluteFill, { borderRadius: 80, backgroundColor: color.accent, opacity: 0.2, transform: [{ scale: 0.72 + level * 0.28 }] }]} />}
            <Pressable accessibilityRole="button" accessibilityLabel={recording ? t.build.stop : t.build.record} onPress={recording ? stop : begin} style={({ pressed }) => [styles.mic, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
              <Icon name={recording ? { ios: "stop.fill", android: "stop", web: "stop" } : MIC} size={42} tint="#fff" />
            </Pressable>
          </View>
          <Text>{recording ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} · ${t.build.tapToSend}` : t.build.tapToTalk}</Text>
          {!recording && <Button icon={{ ios: "keyboard", android: "keyboard", web: "keyboard" }} label={t.build.typeInstead} onPress={() => setTyping(true)} />}
        </View>
      )}
      {notice && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: color.danger }}>{notice}</Text>}
      {unsent && !thinking && !recording && <Button primary label={unsent.label} onPress={() => void send(unsent.message)} />}
      <Card style={{ gap: 10 }}>
        {STEPS.map((s) => {
          const known = done[s](draft) && !(s === "listens" && assumed(draft));
          return (
            <View key={s} style={{ flexDirection: "row", gap: 10, opacity: known ? 0.55 : 1 }}>
              <Icon name={known ? CHECK : STEP_ICONS[s]} tint={known ? color.green : color.accent} />
              <Text style={{ flex: 1 }}><Text kind="strong">{t.build.short[s]}</Text> <Text kind="muted">{t.build.example[s]}</Text></Text>
            </View>
          );
        })}
      </Card>
      <Text kind="small" style={{ color: color.muted }}>{t.build.privacy}</Text>
    </Frame>
  );
}

const Tile = ({ on, icon, hue, onPress, label, columns }: { on: boolean; icon: IconName; hue: number; onPress: () => void; label: string; columns: 2 | 3 }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} aria-pressed={on} style={{ width: columns === 3 ? "31.5%" : "48.3%" }} onPress={() => {
    tick();
    onPress();
  }}>
    <View style={[styles.tile, on && { borderColor: `hsl(${hue}, 45%, 38%)`, backgroundColor: `hsl(${hue}, 55%, 93%)` }]}>
      <View style={[styles.spot, { backgroundColor: `hsl(${hue}, 55%, 88%)` }]}><Icon name={icon} size={26} tint={`hsl(${hue}, 45%, 32%)`} /></View>
      <Text kind="small" style={{ textAlign: "center", fontWeight: "600" }}>{label}</Text>
    </View>
  </Pressable>
);
const Tiles = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: "2.7%", rowGap: 10 }}>{children}</View>;

function AgeField({ age, onChange, onNext }: { age: number | null; onChange: (age: number | null) => void; onNext: () => void }) {
  const { t } = useApp();
  /** What they are typing, which may not be an age yet; otherwise the field shows the age. */
  const [typed, setTyped] = useState<string | null>(null);
  const wrong = age === null && !!typed;
  const step = (by: number) => {
    tick();
    setTyped(null);
    onChange(age === null ? FIRST_AGE : age + by);
  };
  const round = (label: string, icon: IconName, by: number, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} disabled={off} onPress={() => step(by)} style={({ pressed }) => [styles.round, { backgroundColor: "#fff", opacity: off ? 0.4 : pressed ? 0.7 : 1 }]}>
      <Icon name={icon} size={28} tint={color.accent} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 18, paddingVertical: 16 }}>
      {round(t.build.younger, { ios: "minus", android: "remove", web: "remove" }, -1, age !== null && age <= YOUNGEST)}
      <View style={{ alignItems: "center", width: 130 }}>
        <TextInput accessibilityLabel={t.build.short.age} keyboardType="number-pad" autoFocus selectTextOnFocus maxLength={2} value={typed ?? (age === null ? "" : String(age))} onSubmitEditing={onNext}
          style={[field, { width: 120, fontSize: 48, fontWeight: "700", textAlign: "center", borderRadius: 28 }]}
          onChangeText={(value) => {
            const digits = value.replace(/\D/g, "");
            setTyped(digits);
            onChange(digits && Number(digits) <= 18 ? Number(digits) : null);
          }} onBlur={() => age !== null && setTyped(null)} />
        <Text accessibilityLiveRegion="polite" style={{ marginTop: 6, color: wrong ? color.danger : color.ink }}>{wrong ? t.build.ageLimits : t.build.ageUnit(age)}</Text>
      </View>
      {round(t.build.older, { ios: "plus", android: "add", web: "add" }, 1, age !== null && age >= OLDEST)}
    </View>
  );
}

function StepFields({ step, draft, set, works, onNext }: { step: Step; draft: Draft; set: (patch: Partial<Draft>) => void; works: Work[]; onNext: () => void }) {
  const { t } = useApp();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState("");
  /** Picked before arriving here; picking more must not move the covers around. */
  const atStart = useRef(draft.favouriteWorkIds);
  const [authors, setAuthors] = useState(draft.favouriteAuthors.join(", "));
  const setLanguage = (l: Language, patch: Partial<HeardLanguage>) => set({ languages: { ...draft.languages, [l]: { ...draft.languages[l], ...patch } } });

  switch (step) {
    case "name":
      return <TextInput accessibilityLabel={t.family.nickname} value={draft.nickname} onChangeText={(nickname) => set({ nickname })} onSubmitEditing={onNext} submitBehavior="submit" returnKeyType="next" maxLength={40} autoComplete="off" autoCorrect={false} autoCapitalize="words" autoFocus style={[field, { fontSize: 28, fontWeight: "700", paddingVertical: 18 }]} />;
    case "age":
      return <AgeField age={draft.birthYear === null ? null : ageOf({ birthYear: draft.birthYear })} onChange={(age) => set({ birthYear: age === null ? null : birthYearFor(age) })} onNext={onNext} />;
    case "listens": {
      // From nothing on the left to native on the right.
      const levels = [...EXPOSURES].reverse();
      return (
        <>
          {LANGUAGES.map((l) => {
            const value = exposure(draft, l);
            return (
              <Card key={l} style={{ gap: 6 }}>
                <Text kind="heading" accessibilityRole="text">{t.bookLanguage[l]}</Text>
                <Text kind="strong" style={{ color: color.accent }}>{t.build.exposures[value]}</Text>
                <Slider accessibilityLabel={`${t.bookLanguage[l]}: ${t.build.exposures[value]}`} minimumValue={0} maximumValue={levels.length - 1} step={1} value={levels.indexOf(value)} minimumTrackTintColor={color.accent} thumbTintColor={Platform.OS === "ios" ? undefined : color.accent} style={{ height: 44 }} onValueChange={(v) => {
                  const chosen = levels[Math.round(v)];
                  if (chosen === value) return;
                  tick();
                  setLanguage(l, { exposure: chosen });
                }} />
                <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", justifyContent: "space-between" }}><Text kind="small">{t.build.least}</Text><Text kind="small">{t.build.most}</Text></View>
              </Card>
            );
          })}
          <Text kind="muted">{t.build.moreLanguages}</Text>
        </>
      );
    }
    case "reads":
      return spoken(draft).map((l) => (
        <View key={l} style={{ gap: 10 }}>
          <Text kind="heading">{t.bookLanguage[l]}</Text>
          <Tiles>{READING_LEVELS.map((v, i) => <Tile key={v} columns={3} icon={READING_ICONS[v]} hue={[35, 95, 200][i]} on={draft.languages[l].reading === v} onPress={() => setLanguage(l, { reading: v })} label={t.family.readings[v]} />)}</Tiles>
        </View>
      ));
    case "interests":
      return <Tiles>{TOPICS.map((v) => <Tile key={v} columns={3} icon={TOPIC_ICONS[v]} hue={TOPIC_HUES[v]} on={draft.interests.includes(v)} onPress={() => set({ interests: toggle(draft.interests, v), avoid: draft.avoid.filter((x) => x !== v) })} label={t.topics[v]} />)}</Tiles>;
    case "styles":
      return <Tiles>{STYLES.map((v, i) => <Tile key={v} columns={2} icon={TRAIT_ICONS[v]} hue={(i * 77 + 20) % 360} on={draft.styles.includes(v)} onPress={() => set({ styles: toggle(draft.styles, v) })} label={t.build.styles[v]} />)}</Tiles>;
    case "books": {
      const { shown, exact } = booksToPick(draft, works, query, atStart.current);
      const wanted = query.trim();
      const add = () => {
        set(withNewBook(draft, wanted, randomUUID));
        setQuery("");
      };
      const cover = Math.floor((Math.min(width, 640) - 32 - 24) / 3);
      return (
        <>
          {draft.newBooks.length > 0 && <View style={styles.chips}>{draft.newBooks.map((b) => <Button key={b.id} icon={{ ios: "xmark", android: "close", web: "close" }} label={b.title} hint={t.build.removeBook(b.title)} onPress={() => set({ newBooks: draft.newBooks.filter((x) => x !== b) })} />)}</View>}
          <TextInput accessibilityLabel={t.build.findBook} placeholder={t.build.findBook} placeholderTextColor={color.muted} value={query} onChangeText={setQuery} onSubmitEditing={() => wanted && !shown.length && add()} returnKeyType="search" autoCorrect={false} clearButtonMode="while-editing" maxLength={200} style={field} />
          {!!wanted && !exact && <Button icon={{ ios: "plus", android: "add", web: "add" }} label={t.build.addBook(wanted)} onPress={add} />}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {shown.map((w) => {
              const { title } = primaryEdition(w);
              const picked = draft.favouriteWorkIds.includes(w.id);
              return (
                <Pressable key={w.id} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ selected: picked }} aria-pressed={picked} style={{ width: cover, gap: 6 }} onPress={() => {
                  tick();
                  set({ favouriteWorkIds: toggle(draft.favouriteWorkIds, w.id) });
                }}>
                  <View style={{ opacity: picked ? 0.75 : 1 }}><Cover edition={primaryEdition(w)} author={w.author} width={cover} /></View>
                  {picked && <View style={styles.picked}><Icon name={CHECK} size={17} tint="#fff" /></View>}
                  <Text kind="small" numberOfLines={2}>{title}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      );
    }
    case "more":
      return (
        <>
          <Text kind="heading">{t.build.avoid}</Text>
          <Text kind="muted">{t.build.avoidHint}</Text>
          <View style={styles.chips}>
            {AVOIDS.filter((v) => v === "scary" || !draft.interests.includes(v)).map((v) => <Chip key={v} label={v === "scary" ? t.build.scary : t.topics[v]} selected={draft.avoid.includes(v)} onPress={() => set({ avoid: toggle(draft.avoid, v) })} />)}
          </View>
          <Text kind="strong" style={{ marginTop: 8 }}>{t.family.favouriteAuthors}</Text>
          <TextInput accessibilityLabel={t.family.favouriteAuthors} value={authors} autoCapitalize="words" autoCorrect={false} maxLength={500} style={field} onChangeText={(value) => {
            setAuthors(value);
            set({ favouriteAuthors: value.split(",").map((a) => a.trim()).filter(Boolean) });
          }} />
          <Text kind="strong" style={{ marginTop: 8 }}>{t.build.notes}</Text>
          <Text kind="muted">{t.build.notesHint}</Text>
          <TextInput accessibilityLabel={t.build.notes} multiline maxLength={2000} value={draft.notes} onChangeText={(notes) => set({ notes })} style={[field, { minHeight: 110, textAlignVertical: "top" }]} />
        </>
      );
  }
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingTop: 10, width: "100%", maxWidth: 640, alignSelf: "center" },
  round: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  mic: { width: 112, height: 112, borderRadius: 56, alignItems: "center", justifyContent: "center", backgroundColor: color.accent },
  bubble: { alignSelf: "flex-start", maxWidth: "90%", paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20, overflow: "hidden", backgroundColor: "#fff" },
  mine: { alignSelf: "flex-end", backgroundColor: color.wash },
  fact: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, minHeight: 60 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.line },
  tag: { color: color.accent, fontWeight: "600" },
  tile: { alignItems: "center", gap: 8, padding: 10, minHeight: 108, borderRadius: 20, borderWidth: 2, borderColor: "transparent", backgroundColor: "rgba(255,255,255,0.8)", justifyContent: "center" },
  spot: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  picked: { position: "absolute", top: 6, right: 6, width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: color.accent },
});
