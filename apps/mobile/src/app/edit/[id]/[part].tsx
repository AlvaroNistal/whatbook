import { useState, type ReactNode } from "react";
import { Alert, KeyboardAvoidingView, Platform, Switch, TextInput, View, type TextInputProps } from "react-native";
import Slider from "@react-native-community/slider";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FORMATS, GENRES, LANGUAGES, primaryEdition, THEMES, TOPICS, TRAITS, type Edition, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { BLANK_DNA, editionDraft, toEditionInput, toWorkInput, workDraft } from "@whatbook/shared/src/drafts";
import { api } from "../../../api";
import { TRAIT_ICONS } from "../../../components/Dna";
import { Page } from "../../../components/Page";
import { ReportPlot } from "../../../components/ReportPlot";
import { Button, Chip, ErrorNote, field, Icon, IconButton, Loading, Text } from "../../../components/ui";
import { useFamily } from "../../../fresh";
import { useApp } from "../../../session";
import { color } from "../../../theme";

/** Everything about a book that can be edited, each on its own screen: "work", "dna", "new" for another edition, or an edition's id. */
export default function Edit() {
  const { id, part } = useLocalSearchParams<{ id: string; part: string }>();
  const { t } = useApp();
  const router = useRouter();
  const { family, checked, error, refresh } = useFamily();
  const work = family?.works.find((w) => w.id === id);
  const edition = work?.editions.find((e) => e.id === part);
  const close = () => (router.canGoBack() ? router.back() : router.replace(`/book/${id}`));

  if (!work || !(edition || ["work", "dna", "new"].includes(part))) {
    return (
      <Page bare>
        {checked ? <Text>{t.library.notFound}</Text> : error ? <ErrorNote error={error} onRetry={refresh} /> : <Loading />}
        {(checked || error) && <Button label={t.build.back} onPress={close} />}
      </Page>
    );
  }
  if (part === "work") return <EditWork work={work} onClose={close} />;
  if (part === "dna") return <EditDna work={work} onClose={close} />;
  return <EditEdition work={work} edition={edition} onClose={close} />;
}

/** Close, title and save stay at the top. */
function EditScreen({ heading, onSave, onClose, ready = true, children, remove }: {
  heading: string;
  onSave: () => Promise<unknown>;
  onClose: () => void;
  /** Whether what is needed has been filled in. */
  ready?: boolean;
  children: ReactNode;
  remove?: { label: string; question: string; action: () => Promise<unknown>; then: () => void };
}) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const run = (action: () => Promise<unknown>, then: () => void) => {
    setError(null);
    setSaving(true);
    action().then(then, (err) => {
      setError(toApiError(err));
      setSaving(false);
    });
  };
  const confirm = () => {
    const { label, question, action, then } = remove!;
    if (Platform.OS === "web") return void (window.confirm(question) && run(action, then));
    Alert.alert(label, question, [{ text: t.form.cancel, style: "cancel" }, { text: label, style: "destructive", onPress: () => run(action, then) }]);
  };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "android" ? "height" : undefined} style={{ flex: 1, backgroundColor: color.paper }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: insets.top + 8, paddingBottom: 8, paddingHorizontal: 16, width: "100%", maxWidth: 640, alignSelf: "center" }}>
        <IconButton icon={{ ios: "xmark", android: "close", web: "close" }} label={t.form.cancel} onPress={onClose} disabled={saving} />
        <Text kind="heading" style={{ flex: 1, textAlign: "center", fontSize: 18 }}>{heading}</Text>
        <Button primary label={t.form.save} busy={saving} disabled={!ready} onPress={() => run(onSave, onClose)} />
      </View>
      <Page contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}>
        <ErrorNote error={error} />
        {children}
        {remove && <Button danger icon={{ ios: "trash", android: "delete", web: "delete" }} label={remove.label} disabled={saving} onPress={confirm} style={{ marginTop: 24 }} />}
      </Page>
    </KeyboardAvoidingView>
  );
}

const Field = ({ label, half = false, style, ...props }: TextInputProps & { label: string; /** Beside another one. */ half?: boolean }) => (
  <View style={{ gap: 6, flex: half ? 1 : undefined }}>
    <Text kind="muted">{label}</Text>
    <TextInput accessibilityLabel={label} maxLength={200} autoCorrect={false} style={[field, style]} {...props} />
  </View>
);
function Options<T extends string>({ label, options, name, chosen, onPick }: { label: string; options: readonly T[]; name: (v: T) => string; chosen: (v: T) => boolean; onPick: (v: T) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Text kind="muted">{label}</Text>
      <View accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((v) => <Chip key={v} label={name(v)} selected={chosen(v)} onPress={() => onPick(v)} />)}
      </View>
    </View>
  );
}

function EditWork({ work, onClose }: { work: Work; onClose: () => void }) {
  const { t, locale } = useApp();
  const router = useRouter();
  const [draft, setDraft] = useState(workDraft(work, locale));
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }));
  return (
    <EditScreen heading={t.book.edit} onClose={onClose} onSave={() => api.updateWork(work.id, toWorkInput(draft, work, locale))}
      remove={{ label: t.book.remove, question: t.book.confirmRemove(primaryEdition(work).title), action: () => api.deleteWork(work.id), then: () => router.dismissTo("/library") }}>
      <Field label={t.form.author} value={draft.author} onChangeText={(author) => set({ author })} autoCapitalize="words" />
      <Field label={t.form.illustrator} value={draft.illustrator} onChangeText={(illustrator) => set({ illustrator })} autoCapitalize="words" />
      <Options label={t.form.originalLanguage} options={["", ...LANGUAGES]} name={(l) => (l ? t.bookLanguage[l] : t.form.unknown)} chosen={(l) => draft.originalLanguage === l} onPick={(originalLanguage) => set({ originalLanguage })} />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Field half label={t.form.ageMin} value={draft.ageMin} onChangeText={(v) => set({ ageMin: v.replace(/\D/g, "") })} keyboardType="number-pad" maxLength={2} />
        <Field half label={t.form.ageMax} value={draft.ageMax} onChangeText={(v) => set({ ageMax: v.replace(/\D/g, "") })} keyboardType="number-pad" maxLength={2} />
      </View>
      <Field label={t.plot.title} value={draft.plot} onChangeText={(plot) => set({ plot })} multiline autoCorrect maxLength={1000} style={{ minHeight: 130, textAlignVertical: "top" }} />
      <ReportPlot work={work} />
      <Field label={t.form.notes} value={draft.notes} onChangeText={(notes) => set({ notes })} multiline autoCorrect maxLength={2000} style={{ minHeight: 110, textAlignVertical: "top" }} />
    </EditScreen>
  );
}

function EditEdition({ work, edition, onClose }: { work: Work; edition?: Edition; onClose: () => void }) {
  const { t } = useApp();
  const [draft, setDraft] = useState(editionDraft(edition));
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }));
  return (
    <EditScreen heading={edition ? t.book.editEdition : t.book.addEdition} onClose={onClose} ready={draft.title.trim() !== ""}
      onSave={() => {
        const input = toEditionInput(draft);
        return edition ? api.updateEdition(work.id, edition.id, input) : api.addEdition(work.id, input);
      }}
      // A book always keeps one edition.
      remove={edition && work.editions.length > 1 ? { label: t.book.removeEdition, question: t.book.confirmRemoveEdition(edition.title), action: () => api.deleteEdition(work.id, edition.id), then: onClose } : undefined}>
      <Field label={t.form.title} value={draft.title} onChangeText={(title) => set({ title })} />
      <Options label={t.form.language} options={LANGUAGES} name={(l) => t.bookLanguage[l]} chosen={(l) => draft.language === l} onPick={(language) => set({ language })} />
      <Field label={t.form.publisher} value={draft.publisher} onChangeText={(publisher) => set({ publisher })} />
      <Field label={t.form.translator} value={draft.translator} onChangeText={(translator) => set({ translator })} autoCapitalize="words" />
      <Field label={t.form.isbn} value={draft.isbn} onChangeText={(isbn) => set({ isbn })} keyboardType="numbers-and-punctuation" maxLength={20} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
        <Text style={{ flex: 1 }}>{t.form.owned}</Text>
        <Switch accessibilityLabel={t.form.owned} value={draft.owned} onValueChange={(owned) => set({ owned })} trackColor={{ true: color.accent }} />
      </View>
    </EditScreen>
  );
}

function EditDna({ work, onClose }: { work: Work; onClose: () => void }) {
  const { t } = useApp();
  const [draft, setDraft] = useState(work.dna ?? BLANK_DNA);
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }));
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <EditScreen heading={t.dna.title} onClose={onClose} onSave={() => api.updateWork(work.id, { dna: { ...draft, source: "parent" } })}>
      <Options label={t.dna.genre} options={GENRES} name={(v) => t.genres[v]} chosen={(v) => draft.genre === v} onPick={(genre) => set({ genre })} />
      <Options label={t.dna.format} options={FORMATS} name={(v) => t.formats[v]} chosen={(v) => draft.format === v} onPick={(format) => set({ format })} />
      <Options label={t.dna.topics} options={TOPICS} name={(v) => t.topics[v]} chosen={(v) => draft.topics.includes(v)} onPick={(v) => set({ topics: toggle(draft.topics, v) })} />
      <Options label={t.dna.themes} options={THEMES} name={(v) => t.themes[v]} chosen={(v) => draft.themes.includes(v)} onPick={(v) => set({ themes: toggle(draft.themes, v) })} />
      <Text kind="muted">{t.dna.traits}</Text>
      {TRAITS.map((trait) => {
        const level = draft.traits[trait];
        return (
          <View key={trait}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Icon name={TRAIT_ICONS[trait]} />
              <Text style={{ flex: 1 }}>{t.traitsShort[trait]}</Text>
              <Text kind="muted">{t.levels[level]}</Text>
            </View>
            <Slider accessibilityLabel={`${t.traits[trait]}: ${t.levels[level]}`} minimumValue={0} maximumValue={3} step={1} value={level} minimumTrackTintColor={color.accent} thumbTintColor={Platform.OS === "ios" ? undefined : color.accent} style={{ height: 44 }}
              onValueChange={(v) => Math.round(v) !== level && set({ traits: { ...draft.traits, [trait]: Math.round(v) } })} />
          </View>
        );
      })}
    </EditScreen>
  );
}
