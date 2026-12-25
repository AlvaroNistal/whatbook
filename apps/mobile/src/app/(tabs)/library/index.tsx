import { useCallback, useMemo, useState } from "react";
import { FlatList, Linking, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { LANGUAGES, primaryEdition, words, type Language, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api, SERVER } from "../../../api";
import { Cover } from "../../../components/Cover";
import { Button, Chip, ErrorNote, Loading, Pill, Text } from "../../../components/ui";
import { useFresh } from "../../../fresh";
import { useApp } from "../../../session";
import { color, glow } from "../../../theme";

const GAP = 16;

export default function Library() {
  const { t } = useApp();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [works, setWorks] = useState<Work[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Language | "all" | "missing">("all");
  const [pulling, setPulling] = useState(false);

  const load = useCallback(() => api.listWorks("").then((w) => (setWorks(w), setError(null)), (err) => setError(toApiError(err))), []);
  useFresh(load);

  // The whole library is already here, so searching never waits for the network.
  const visible = useMemo(() => {
    const wanted = words(query).split(" ").filter(Boolean);
    const isbn = query.replace(/[\s-]/g, "");
    return works?.filter((w) => {
      const kept = filter === "missing" ? !w.editions.some((e) => e.owned) : w.editions.some((e) => e.owned && (filter === "all" || e.language === filter));
      const text = words([w.author, w.illustrator, ...w.editions.map((e) => e.title)].filter(Boolean).join(" "));
      return kept && (wanted.every((part) => text.includes(part)) || (isbn.length > 5 && w.editions.some((e) => e.isbn?.includes(isbn))));
    });
  }, [works, query, filter]);

  const columns = width > 700 ? 4 : 2;
  const cover = Math.floor((Math.min(width, 960) - 32 - GAP * (columns - 1)) / columns);
  return (
    <>
      <Stack.Screen options={{ headerSearchBarOptions: { placeholder: t.library.search, hideWhenScrolling: false, onChangeText: (e) => setQuery(e.nativeEvent.text), onCancelButtonPress: () => setQuery("") } }} />
      <FlatList
        key={columns} data={visible ?? []} numColumns={columns} keyExtractor={(w) => w.id} contentInsetAdjustmentBehavior="automatic" keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: color.paper, experimental_backgroundImage: glow }} contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 24, width: "100%", maxWidth: 960, alignSelf: "center" }} columnWrapperStyle={{ gap: GAP }}
        refreshing={pulling} onRefresh={() => {
          setPulling(true);
          load().finally(() => setPulling(false));
        }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            {/* Browsers have no system search bar; there this only serves the automatic checks. */}
            {Platform.OS === "web" && <TextInput accessibilityLabel={t.library.search} value={query} onChangeText={setQuery} style={{ backgroundColor: "#fff", borderRadius: 22, padding: 12 }} />}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
              {(["all", ...LANGUAGES, "missing"] as const).map((l) => (
                <Chip key={l} label={l === "all" || l === "missing" ? t.library[l] : t.bookLanguage[l]} selected={filter === l} onPress={() => setFilter(l)} />
              ))}
            </ScrollView>
            <ErrorNote error={error} onRetry={load} />
          </View>
        }
        ListEmptyComponent={works ? <Text kind="muted" style={{ textAlign: "center", padding: 32 }}>{query || filter !== "all" ? t.library.noMatches : t.library.empty}</Text> : error ? undefined : <Loading />}
        ListFooterComponent={works ? (
          <View style={{ gap: 10, marginTop: 8 }}>
            <Text kind="muted" style={{ textAlign: "center" }}>{t.phone.addOnWeb}</Text>
            <Button label={t.phone.openWeb} onPress={() => void Linking.openURL(`${SERVER}/biblioteca/nuevo`).catch(() => {})} />
          </View>
        ) : undefined}
        renderItem={({ item: work }) => {
          const owned = work.editions.filter((e) => e.owned);
          const edition = owned.find((e) => e.language === filter) ?? primaryEdition(work);
          return (
            <Pressable accessibilityRole="link" style={{ width: cover, gap: 4 }} onPress={() => router.push(`/book/${work.id}`)}>
              <Cover edition={edition} author={work.author} width={cover} />
              <Text kind="strong" numberOfLines={3} style={{ marginTop: 6 }}>{edition.title}</Text>
              {work.author && <Text kind="muted" numberOfLines={2}>{work.author}</Text>}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {LANGUAGES.filter((l) => owned.some((e) => e.language === l)).map((l) => <Pill key={l}>{t.bookLanguage[l]}</Pill>)}
                {!owned.length && <Pill>{t.book.notOwned}</Pill>}
              </View>
            </Pressable>
          );
        }}
      />
    </>
  );
}
