import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ageOf, primaryEdition, type Child, type DeckItem, type Feedback, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { shortReason } from "@whatbook/shared/src/phrases";
import { api } from "../../../api";
import { Cover } from "../../../components/Cover";
import { Deck } from "../../../components/Deck";
import { GiftList } from "../../../components/GiftList";
import { Page } from "../../../components/Page";
import { Button, Card, Chip, ErrorNote, Loading, Text } from "../../../components/ui";
import { useFresh } from "../../../fresh";
import { useApp } from "../../../session";

interface Data { children: Child[]; works: Work[]; feedback: Feedback[]; deck: DeckItem[]; childId: string | null }

export default function Discover() {
  const { t, locale } = useApp();
  const router = useRouter();
  /** A profile just created goes straight to its first books. */
  const { child: fresh } = useLocalSearchParams<{ child?: string }>();
  const [wanted, setWanted] = useState<string | null>(null);
  useEffect(() => {
    if (fresh) setWanted(fresh);
  }, [fresh]);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [pulling, setPulling] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    // Only the last request counts: an earlier child's answer may arrive later.
    const mine = ++latest.current;
    try {
      const [children, works, feedback] = await Promise.all([api.listChildren(), api.listWorks(""), api.listFeedback()]);
      const childId = (children.find((c) => c.id === wanted) ?? children[0])?.id ?? null;
      const deck = childId ? await api.today(childId) : [];
      if (mine !== latest.current) return;
      // A book deleted or changed on another phone in between may be missing from one of the answers.
      const byId = new Map(works.map((w) => [w.id, w]));
      setData({
        children, works, feedback, childId,
        deck: deck.filter((d) => byId.get(d.workId)?.editions.some((e) => e.id === d.editionId)
          && d.because.every((b) => b.reasons.every((r) => r.kind !== "like" || byId.has(r.workId)))),
      });
      setError(null);
    } catch (err) {
      if (mine === latest.current) setError(toApiError(err));
    }
  }, [wanted]);
  useFresh(load);

  if (!data) return <Page>{error ? <ErrorNote error={error} onRetry={load} /> : <Loading />}</Page>;
  const { children, works, feedback, deck, childId } = data;
  if (!childId) {
    return (
      <Page onRefresh={load}>
        <Text>{t.discover.noChildren}</Text>
        <Button primary label={t.family.add} onPress={() => router.push("/profile/new")} />
      </Page>
    );
  }
  const byId = new Map(works.map((w) => [w.id, w]));
  const child = children.find((c) => c.id === childId)!;
  const saved = feedback.filter((f) => f.childId === childId && f.saved && byId.has(f.workId)).map((f) => byId.get(f.workId)!)
    // Once it is at home, it is no longer on the list of books to get.
    .filter((w) => !w.editions.some((e) => e.owned));

  return (
    <Page refreshing={pulling} onRefresh={() => {
      setPulling(true);
      load().finally(() => setPulling(false));
    }}>
      {children.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {children.map((c) => <Chip key={c.id} label={c.nickname} selected={c.id === childId} onPress={() => setWanted(c.id)} />)}
        </ScrollView>
      )}
      <ErrorNote error={error} />
      {deck.length ? (
        <Deck key={childId} childId={childId} name={child.nickname} items={deck} works={byId} onChange={load}
          reason={(item) => shortReason(item.because[0].reasons[0], t, locale, (id) => primaryEdition(byId.get(id)!).title)} />
      ) : <Text kind="muted" style={{ textAlign: "center", padding: 32 }}>{ageOf(child) > 8 ? t.discover.tooOld : t.phone.empty}</Text>}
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
            <Button label={t.discover.unsave} hint={`${t.discover.unsave}: ${edition.title}`} onPress={() => void api.setFeedback(childId, work.id, { saved: false }).then(load, (err) => setError(toApiError(err)))} />
          </Card>
        );
      })}
      <GiftList key={`gift-${childId}`} childId={childId} name={child.nickname} empty={!saved.length} />
    </Page>
  );
}
