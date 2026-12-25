import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ageOf, primaryEdition } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { shortReason } from "@whatbook/shared/src/phrases";
import { api, store } from "../../../api";
import { Cover } from "../../../components/Cover";
import { Deck } from "../../../components/Deck";
import { GiftList } from "../../../components/GiftList";
import { Page } from "../../../components/Page";
import { Button, Card, Chip, ErrorNote, Loading, Text } from "../../../components/ui";
import { useFamily } from "../../../fresh";
import { useApp } from "../../../session";

export default function Discover() {
  const { t, locale } = useApp();
  const router = useRouter();
  /** A profile just created goes straight to its first books. */
  const { child: fresh } = useLocalSearchParams<{ child?: string }>();
  const [wanted, setWanted] = useState<string | null>(null);
  useEffect(() => {
    if (fresh) setWanted(fresh);
  }, [fresh]);
  const { family, error: unreachable, refresh } = useFamily({ decks: true });
  const [error, setError] = useState<ApiError | null>(null);
  const [pulling, setPulling] = useState(false);
  if (!family) return <Page>{unreachable ? <ErrorNote error={unreachable} onRetry={refresh} /> : <Loading />}</Page>;
  const { children, works, feedback } = family;
  const childId = (children.find((c) => c.id === wanted) ?? children[0])?.id ?? null;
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
  const saved = feedback.filter((f) => f.childId === childId && f.saved && byId.has(f.workId)).map((f) => byId.get(f.workId)!)
    // Once it is at home, it is no longer on the list of books to get.
    .filter((w) => !w.editions.some((e) => e.owned));

  return (
    <Page refreshing={pulling} onRefresh={() => {
      setPulling(true);
      refresh().finally(() => setPulling(false));
    }}>
      {children.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {children.map((c) => <Chip key={c.id} label={c.nickname} selected={c.id === childId} onPress={() => setWanted(c.id)} />)}
        </ScrollView>
      )}
      <ErrorNote error={error ?? unreachable} />
      {!deck ? !unreachable && <Loading /> : deck.length ? (
        <Deck key={childId} childId={childId} name={child.nickname} items={deck} works={byId}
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
            <Button label={t.discover.unsave} hint={`${t.discover.unsave}: ${edition.title}`} onPress={() => {
              setError(null);
              api.setFeedback(childId, work.id, { saved: false }).catch((err) => setError(toApiError(err)));
            }} />
          </Card>
        );
      })}
      <GiftList key={`gift-${childId}`} childId={childId} name={child.nickname} empty={!saved.length} />
    </Page>
  );
}
