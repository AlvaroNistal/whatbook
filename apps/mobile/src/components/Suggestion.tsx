import type { ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cautions, plotIn, primaryEdition, similarAtHome, type Child, type Recommendation, type Work } from "@whatbook/shared";
import { AMAZON_APP_TAG, aiNote, cautionText, dnaSentence, fullReason } from "@whatbook/shared/src/phrases";
import { useApp } from "../session";
import { color } from "../theme";
import { Amazon, AmazonNotice } from "./Amazon";
import { Cover } from "./Cover";
import { Traits } from "./Dna";
import { REASON_ICONS } from "./icons";
import { PublicLibrary } from "./PublicLibrary";
import { ReadAloud } from "./ReadAloud";
import { Button, Icon, IconButton, Text } from "./ui";

/** One recommendation opened up: why, what to know first, what it is like, and the same three answers. */
export function Suggestion({ item, works, readers, why, wanted = false, onClose, onWant, onRefuse, onKnow }: {
  item: Recommendation;
  works: Work[];
  /** Who it is for. */
  readers: Child[];
  /** In place of the reasons, when it was looked for rather than recommended. */
  why?: ReactNode;
  /** Already on their list: the main button takes it off. */
  wanted?: boolean;
  onClose: () => void;
  onWant: () => void;
  onRefuse: () => void;
  /** Missing when there is nothing to tell: together, a book already at home. */
  onKnow?: () => void;
}) {
  const { t, locale } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const work = works.find((w) => w.id === item.workId)!;
  const edition = work.editions.find((e) => e.id === item.editionId)!;
  const other = work.editions.find((e) => e.owned && e.language !== edition.language);
  const nameOf = (id: string) => readers.find((c) => c.id === id)!.nickname;
  const titleOf = (id: string) => primaryEdition(works.find((w) => w.id === id)!).title;
  const warnings = cautions(readers, work, edition);
  const similar = similarAtHome(work, works);
  const plot = plotIn(work, locale);
  const note = aiNote(work, t);
  // The sheet lies above every page, so it goes before another page comes.
  const go = (id: string) => {
    onClose();
    router.push(`/book/${id}`);
  };
  const answer = (then: () => void) => () => {
    onClose();
    // iOS shows nothing new over the page while a sheet is still going down.
    if (Platform.OS === "ios") setTimeout(then, 500);
    else then();
  };

  return (
    // On iOS a sheet that a pull downwards closes; elsewhere the whole screen.
    <Modal visible animationType="slide" presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: color.paper, paddingTop: Platform.OS === "android" ? insets.top : 0 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 10, width: "100%", maxWidth: 640, alignSelf: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 14 }}>
            <Cover edition={edition} author={work.author} width={96} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text kind="heading" accessibilityLanguage={edition.language}>{edition.title}</Text>
              <Text kind="muted">{[work.author, t.bookLanguage[edition.language]].filter(Boolean).join(" · ")}</Text>
              {(work.ageMin !== null || work.ageMax !== null) && <Text kind="muted">{t.book.ages(work.ageMin, work.ageMax)}</Text>}
              {(edition.owned || other) && <Text kind="muted">{edition.owned ? t.discover.atHome : t.discover.otherOwned(t.bookLanguage[other!.language])}</Text>}
            </View>
            <IconButton icon={{ ios: "xmark", android: "close", web: "close" }} label={t.phone.close} onPress={onClose} />
          </View>

          {plot && <Text accessibilityLanguage={plot.language} style={{ marginTop: 4 }}>{plot.text}</Text>}
          <ReadAloud work={work} edition={edition} />
          {why ?? (
            <>
              <Text kind="heading" style={{ marginTop: 12 }}>{readers.length > 1 ? t.suggestion.whyAll : t.suggestion.why(readers[0].nickname)}</Text>
              {item.because.flatMap((b) => b.reasons.map((r) => (
                <View key={b.childId + r.kind} style={{ flexDirection: "row", gap: 9 }}>
                  <View style={{ marginTop: 2 }}><Icon name={REASON_ICONS[r.kind]} size={19} tint={color.green} /></View>
                  <Text style={{ flex: 1 }}>{fullReason(r, nameOf(b.childId), t, locale, titleOf)}</Text>
                </View>
              )))}
            </>
          )}

          {warnings.length > 0 && <Text kind="heading" style={{ marginTop: 12 }}>{t.suggestion.before}</Text>}
          {warnings.map((c) => (
            <View key={c.kind + ("childId" in c ? c.childId : "")} style={{ flexDirection: "row", gap: 14, paddingLeft: 5 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 8, backgroundColor: color.accent }} />
              <Text style={{ flex: 1 }}>{cautionText(c, t, nameOf)}</Text>
            </View>
          ))}

          <Text kind="heading" style={{ marginTop: 12 }}>{t.suggestion.about}</Text>
          <Text>{dnaSentence(work.dna!, t, locale)}</Text>
          <Traits dna={work.dna!} />
          {note && <Text kind="muted">{note}</Text>}

          {similar.length > 0 && (
            <>
              <Text kind="heading" style={{ marginTop: 12 }}>{t.suggestion.similar}</Text>
              <View style={{ flexDirection: "row", gap: 12 }}>
                {similar.map((w) => {
                  const main = primaryEdition(w);
                  return (
                    <Pressable key={w.id} accessibilityRole="link" accessibilityLabel={main.title} onPress={() => go(w.id)} style={{ width: 92, gap: 6 }}>
                      <Cover edition={main} author={w.author} width={92} />
                      <Text kind="small">{main.title}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}
          {/* Never buying alone: borrowing it is free, and comes first. */}
          {AMAZON_APP_TAG !== "" && !edition.owned && (
            <>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
                <PublicLibrary work={work} edition={edition} short />
                <Amazon work={work} edition={edition} />
              </View>
              <AmazonNotice />
            </>
          )}
          <Pressable accessibilityRole="link" onPress={() => go(work.id)} style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, marginTop: 8 }}>
            <Text style={{ color: color.accent, fontWeight: "600" }}>{t.suggestion.full}</Text>
            <Icon name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} size={16} tint={color.accent} />
          </Pressable>
        </ScrollView>
        <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 14), width: "100%", maxWidth: 640, alignSelf: "center" }}>
          <Button column style={{ flex: 1 }} label={t.deck.no} icon={{ ios: "xmark", android: "close", web: "close" }} onPress={answer(onRefuse)} />
          {onKnow && <Button column style={{ flex: 1 }} label={t.discover.known} icon={{ ios: "checkmark", android: "check", web: "check" }} onPress={answer(onKnow)} />}
          <Button column primary style={{ flex: 1 }} label={wanted ? t.explore.saved : t.discover.save} icon={wanted ? { ios: "bookmark.fill", android: "bookmark_added", web: "bookmark_added" } : { ios: "bookmark", android: "bookmark", web: "bookmark" }} onPress={answer(onWant)} />
        </View>
      </View>
    </Modal>
  );
}
