import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ageOf, primaryEdition } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { shortReason } from "@whatbook/shared/src/phrases";
import { feedFor } from "@whatbook/shared/src/store";
import { api, store } from "../../../api";
import { storage } from "../../../storage";
import { Cover } from "../../../components/Cover";
import { Deck } from "../../../components/Deck";
import { Recommendations, Undo, type Answer } from "../../../components/Recommendations";
import { Views } from "../../../components/Views";
import { GiftList } from "../../../components/GiftList";
import { Page } from "../../../components/Page";
import { Button, Card, Chip, ErrorNote, IconButton, Loading, Text } from "../../../components/ui";
import { useFamily } from "../../../fresh";
import { TOGETHER, useApp } from "../../../session";

export default function Discover() {
  const { t, locale, who: wanted, setWho: setWanted } = useApp();
  const router = useRouter();
  /** A profile just created goes straight to its first books. */
  const { child: fresh } = useLocalSearchParams<{ child?: string }>();
  useEffect(() => {
    if (fresh) setWanted(fresh);
  }, [fresh, setWanted]);
  const { family, error: unreachable, refresh } = useFamily({ decks: true });
  const [error, setError] = useState<ApiError | null>(null);
  const [pulling, setPulling] = useState(false);
  /** The day's five one at a time, or everything at once. Remembered on this phone. */
  const [list, setList] = useState(false);
  useEffect(() => {
    storage.get("view").then((v) => setList(v === "list"), () => {});
  }, []);
  const show = (asList: boolean) => {
    setList(asList);
    storage.set("view", asList ? "list" : "cards").catch(() => {});
  };
  const [answer, setAnswer] = useState<Answer | null>(null);
  const together = wanted === TOGETHER && (family?.children.length ?? 0) > 1;
  const childId = (family?.children.find((c) => c.id === wanted) ?? family?.children[0])?.id ?? null;
  const sections = useMemo(() => (family ? feedFor(family, together ? null : childId) : []), [family, together, childId]);
  if (!family) return <Page>{unreachable ? <ErrorNote error={unreachable} onRetry={refresh} /> : <Loading />}</Page>;
  const { children, works, feedback } = family;
  if (!childId) {
    return (
      <Page onRefresh={refresh}>
        <Text>{t.discover.noChildren}</Text>
        <Button primary label={t.family.add} onPress={() => router.push("/profile/new")} />
      </Page>
    );
  }
  const byId = new Map(works.map((w) => [w.id, w]));
  const child = children.find((c) => c.id === childId)!;
  /** Null until today's books arrive. */
  const deck = store.deck(family, childId);
  /** Together, or with nothing for today, there is only the list. */
  const views = !together && (!deck || deck.length > 0) ? <Views list={list} onChange={show} /> : null;
  const asList = list || !views;
  const undo = <Undo answer={answer} over={!asList} onDone={() => setAnswer(null)} onFail={setError} />;
  const saved = together ? [] : feedback.filter((f) => f.childId === childId && f.saved && byId.has(f.workId)).map((f) => byId.get(f.workId)!)
    // Once it is at home, it is no longer on the list of books to get.
    .filter((w) => !w.editions.some((e) => e.owned));

  return (
    <>
    <Page refreshing={pulling} onRefresh={() => {
      setPulling(true);
      refresh().finally(() => setPulling(false));
    }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        {/* Always there: it is where the screen says whose books these are. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginLeft: -16, flex: 1 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {children.map((c) => <Chip key={c.id} label={c.nickname} selected={!together && c.id === childId} onPress={() => setWanted(c.id)} />)}
            {children.length > 1 && <Chip label={t.discover.together} selected={together} onPress={() => setWanted(TOGETHER)} />}
        </ScrollView>
        {!asList && views}
      </View>
      <ErrorNote error={error ?? unreachable} />
      {asList ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Text kind="title" style={{ flex: 1 }}>{together ? t.discover.together : t.deck.listTitle}</Text>
            {views}
          </View>
          {sections.length
            ? <Recommendations key={wanted} sections={sections} works={byId} readers={together ? children : [child]} onAnswer={setAnswer} />
            : <Text kind="muted" style={{ textAlign: "center", padding: 32 }}>{ageOf(child) > 8 ? t.discover.tooOld : t.phone.empty}</Text>}
        </>
      ) : !deck ? !unreachable && <Loading /> : (
        <Deck key={childId} childId={childId} child={child} name={child.nickname} items={deck} works={byId}
          reason={(item) => shortReason(item.because[0].reasons[0], t, locale, (id) => primaryEdition(byId.get(id)!).title)}
          onMore={() => show(true)} onAnswer={setAnswer} undo={undo} />
      )}
      {saved.length > 0 && <Text kind="heading" style={{ marginTop: 14 }}>{t.discover.savedList}</Text>}
      {saved.map((work) => {
        const edition = primaryEdition(work);
        return (
          <Card key={work.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable accessibilityRole="link" style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }} onPress={() => router.push(`/book/${work.id}`)}>
              <Cover edition={edition} author={work.author} width={48} />
              <View style={{ flex: 1 }}>
                <Text kind="strong">{edition.title}</Text>
                <Text kind="muted">{work.author}</Text>
              </View>
            </Pressable>
            <IconButton icon={{ ios: "xmark", android: "close", web: "close" }} label={`${t.discover.unsave}: ${edition.title}`} onPress={() => {
              setError(null);
              api.setFeedback(childId, work.id, { saved: false }).catch((err) => setError(toApiError(err)));
            }} />
          </Card>
        );
      })}
      {!together && <GiftList key={`gift-${childId}`} childId={childId} name={child.nickname} empty={!saved.length} />}
    </Page>
    {asList && undo}
    </>
  );
}
