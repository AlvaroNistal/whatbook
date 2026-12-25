import { useCallback, useRef, useState, type ReactNode } from "react";
import { Alert, Platform, Pressable, ScrollView, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ageOf, LANGUAGES, primaryEdition, RATINGS, summarizeFavourites, type Child, type Feedback, type Rating, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../../api";
import { Cover } from "../../components/Cover";
import { Page } from "../../components/Page";
import { Button, Card, Chip, ErrorNote, Loading, Pill, Text } from "../../components/ui";
import { useFresh } from "../../fresh";
import { useApp } from "../../session";

export default function ChildPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useApp();
  const router = useRouter();
  const [data, setData] = useState<{ child: Child; works: Work[]; rated: Feedback[] } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  /** The rated book whose rating is being changed. */
  const [changing, setChanging] = useState<string | null>(null);
  const latest = useRef(0);
  const load = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const [child, works, feedback] = await Promise.all([api.getChild(id), api.listWorks(""), api.listFeedback()]);
      if (mine !== latest.current) return;
      setData({ child, works, rated: feedback.filter((f) => f.childId === id && f.rating && works.some((w) => w.id === f.workId)) });
      setError(null);
    } catch (err) {
      if (mine === latest.current) setError(toApiError(err));
    }
  }, [id]);
  useFresh(load);

  if (!data) return <Page>{!error ? <Loading /> : error.code === "notFound" ? <Text>{t.family.notFound}</Text> : <ErrorNote error={error} onRetry={load} />}</Page>;
  const { child, works, rated } = data;
  const favourites = works.filter((w) => child.favouriteWorkIds.includes(w.id));
  const undescribed = favourites.filter((w) => !w.dna);
  const summary = summarizeFavourites(favourites.map((w) => w.dna));
  const common = [...summary.topics.map((v) => t.topics[v]), ...summary.themes.map((v) => t.themes[v]), ...summary.traits.map((v) => t.traits[v])];
  const open = (workId: string) => router.push(`/book/${workId}`);
  const remove = () => void api.deleteChild(id).then(() => router.dismissTo("/family"), (err) => setError(toApiError(err)));

  return (
    <Page>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text kind="title">{child.nickname}</Text>
          <Text kind="muted">{t.family.age(ageOf(child))}</Text>
        </View>
        <Button icon={{ ios: "pencil", android: "edit", web: "edit" }} label={t.family.edit} onPress={() => router.push(`/profile/${id}`)} />
      </View>
      <ErrorNote error={error} />

      <Part title={t.family.languages}>
        {LANGUAGES.map((l) => (
          <Card key={l}>
            <Text kind="strong">{t.bookLanguage[l]}</Text>
            <Text kind="muted">{t.family.exposures[child.languages[l].exposure]} · {t.family.readings[child.languages[l].reading]}</Text>
          </Card>
        ))}
      </Part>
      {child.interests.length > 0 && <Part title={t.family.interests}><Pills items={child.interests.map((v) => t.topics[v])} /></Part>}
      {child.styles.length > 0 && <Part title={t.family.styles}><Pills items={child.styles.map((v) => t.traits[v])} /></Part>}
      {!!child.avoid?.length && <Part title={t.build.avoid}><Pills items={child.avoid.map((v) => (v === "scary" ? t.build.scary : t.topics[v]))} /></Part>}

      <Part title={t.family.favourites}>
        {favourites.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 14, paddingHorizontal: 16, paddingVertical: 6 }}>
            {favourites.map((w) => (
              <Pressable key={w.id} accessibilityRole="link" accessibilityLabel={primaryEdition(w).title} onPress={() => open(w.id)} style={{ width: 110, gap: 8 }}>
                <Cover edition={primaryEdition(w)} author={w.author} width={110} />
                <Text kind="small" numberOfLines={2}>{primaryEdition(w).title}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : <Text kind="muted">{t.family.noFavourites}</Text>}
      </Part>
      <Part title={t.family.pattern}>
        {undescribed.length > 0 && <Text kind="muted">{t.family.undescribed} {undescribed.map((w) => primaryEdition(w).title).join(", ")}</Text>}
        {summary.books < 2 ? <Text kind="muted">{t.family.needMore}</Text> : common.length ? <Pills items={common} /> : <Text kind="muted">{t.family.noPattern}</Text>}
      </Part>
      {child.favouriteAuthors.length > 0 && <Part title={t.family.authors}><Text>{child.favouriteAuthors.join(", ")}</Text></Part>}
      {child.notes && <Part title={t.family.notes}><Text>{child.notes}</Text></Part>}

      {rated.length > 0 && (
        <Part title={t.discover.history}>
          {rated.map((f) => {
            const { title } = primaryEdition(works.find((w) => w.id === f.workId)!);
            const rate = (rating: Rating | null) => {
              setChanging(null);
              void api.setFeedback(id, f.workId, { rating }).then(load, (err) => setError(toApiError(err)));
            };
            return (
              <Card key={f.workId} style={{ gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Pressable accessibilityRole="link" onPress={() => open(f.workId)} style={{ flex: 1, minHeight: 44, justifyContent: "center" }}><Text kind="strong">{title}</Text></Pressable>
                  <Button label={t.ratings[f.rating!]} hint={`${title}: ${t.ratings[f.rating!]}`} onPress={() => setChanging(changing === f.workId ? null : f.workId)} />
                </View>
                {changing === f.workId && (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {RATINGS.map((r) => <Chip key={r} label={t.ratings[r]} selected={r === f.rating} onPress={() => rate(r)} />)}
                    <Chip label={t.discover.noRating} selected={false} onPress={() => rate(null)} />
                  </View>
                )}
              </Card>
            );
          })}
        </Part>
      )}
      <Button danger label={t.family.remove} style={{ marginTop: 24 }} onPress={() => {
        const question = t.family.confirmRemove(child.nickname);
        if (Platform.OS === "web") return void (window.confirm(question) && remove());
        Alert.alert(t.family.remove, question, [{ text: t.form.cancel, style: "cancel" }, { text: t.family.remove, style: "destructive", onPress: remove }]);
      }} />
    </Page>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => <View style={{ gap: 10, marginTop: 10 }}><Text kind="heading">{title}</Text>{children}</View>;
const Pills = ({ items }: { items: string[] }) => <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{items.map((i) => <Pill key={i}>{i}</Pill>)}</View>;
