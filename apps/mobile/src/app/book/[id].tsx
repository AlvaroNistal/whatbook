import { useEffect, useState } from "react";
import { Switch, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { plotIn, primaryEdition, type Edition } from "@whatbook/shared";
import { dnaSentence } from "@whatbook/shared/src/phrases";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../../api";
import { Cover } from "../../components/Cover";
import { TraitBars } from "../../components/Dna";
import { Page } from "../../components/Page";
import { Judge } from "../../components/Judge";
import { PublicLibrary } from "../../components/PublicLibrary";
import { Button, Card, ErrorNote, IconButton, Loading, Pill, Text } from "../../components/ui";
import { useFamily } from "../../fresh";
import { useApp } from "../../session";
import { color } from "../../theme";

export default function Book() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useApp();
  const router = useRouter();
  const { family, checked, error: unreachable, refresh } = useFamily();
  const work = family?.works.find((w) => w.id === id);
  const [error, setError] = useState<ApiError | null>(null);
  const [canDescribe, setCanDescribe] = useState(false);
  const [describing, setDescribing] = useState(false);
  useEffect(() => {
    api.features().then((f) => setCanDescribe(f.describe), () => {});
  }, []);

  if (!work) return <Page>{checked ? <Text>{t.library.notFound}</Text> : unreachable ? <ErrorNote error={unreachable} onRetry={refresh} /> : <Loading />}</Page>;
  const main = primaryEdition(work);

  /** The switch moves at once, and goes back if it could not be saved. */
  const own = (edition: Edition, owned: boolean) => {
    setError(null);
    api.updateEdition(id, edition.id, { ...edition, owned }).catch((err) => setError(toApiError(err)));
  };

  /** Fills in the plot and the Book DNA. Only when a parent taps the button: each new book costs a call. */
  const describe = () => {
    setError(null);
    setDescribing(true);
    api.describeWork(id).catch((err) => setError(toApiError(err))).finally(() => setDescribing(false));
  };
  const askable = canDescribe && error?.code !== "aiUnknown";
  const plot = plotIn(work, locale);

  const edit = (part: string) => router.push(`/edit/${id}/${part}`);
  const pencil = { ios: "pencil", android: "edit", web: "edit" } as const;

  return (
    <Page>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <Cover edition={main} author={work.author} width={116} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text kind="title" accessibilityLanguage={main.language}>{main.title}</Text>
          {work.author && <Text kind="strong">{work.author}</Text>}
          {work.illustrator && work.illustrator !== work.author && <Text kind="muted">{t.book.illustrator}: {work.illustrator}</Text>}
          {(work.ageMin !== null || work.ageMax !== null) && <Text kind="muted">{t.book.ages(work.ageMin, work.ageMax)}</Text>}
          {work.originalLanguage && <Text kind="muted">{t.book.originalLanguage}: {t.bookLanguage[work.originalLanguage].toLowerCase()}</Text>}
        </View>
        <View style={{ alignSelf: "flex-start" }}><IconButton icon={pencil} label={t.book.edit} onPress={() => edit("work")} /></View>
      </View>
      <ErrorNote error={error ?? unreachable} />
      {work.notes && <Text>{work.notes}</Text>}
      <Card style={{ gap: 8 }}>
        <Text kind="heading">{t.plot.title}</Text>
        {plot ? (
          <>
            <Text accessibilityLanguage={plot.language}>{plot.text}</Text>
            <Judge key={plot.text} work={work} />
          </>
        ) : (
          <>
            <Text kind="muted">{t.plot.none}</Text>
            {askable && <Button primary label={t.plot.write} busy={describing} onPress={describe} />}
            <Button label={t.plot.byHand} onPress={() => edit("work")} />
          </>
        )}
      </Card>
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Text kind="heading" style={{ flex: 1 }}>{t.dna.title}</Text>
          {work.dna && <IconButton icon={pencil} label={`${t.dna.edit}: ${t.dna.title}`} onPress={() => edit("dna")} />}
        </View>
        {work.dna ? (
          <>
            <Text>{dnaSentence(work.dna, t, locale)}</Text>
            <View><TraitBars traits={work.dna.traits} /></View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {[t.genres[work.dna.genre], t.formats[work.dna.format], ...work.dna.topics.map((v) => t.topics[v]), ...work.dna.themes.map((v) => t.themes[v])].map((v) => <Pill key={v}>{v}</Pill>)}
            </View>
            <Text kind="muted">{t.dna[work.dna.source]}</Text>
          </>
        ) : (
          <>
            <Text kind="muted">{t.dna.none}</Text>
            {askable && <Button label={t.dna.describe} busy={describing} onPress={describe} />}
            <Button label={askable ? t.dna.byHand : t.dna.add} onPress={() => edit("dna")} />
          </>
        )}
      </Card>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Text kind="heading" style={{ flex: 1 }}>{t.book.editions}</Text>
          <IconButton icon={{ ios: "plus", android: "add", web: "add" }} label={t.book.addEdition} onPress={() => edit("new")} />
        </View>
        {work.editions.map((e) => (
          <View key={e.id} style={{ gap: 10, marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: color.line }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text kind="strong" accessibilityLanguage={e.language}>{e.title}</Text>
                <Text kind="muted">{[t.bookLanguage[e.language], e.publisher, e.translator && `${t.book.translator}: ${e.translator}`, e.isbn && `ISBN ${e.isbn}`].filter(Boolean).join(" · ")}</Text>
              </View>
              <IconButton icon={pencil} label={`${t.book.editEdition}: ${e.title}`} onPress={() => edit(e.id)} />
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Switch accessibilityLabel={`${t.book.owned}: ${e.title}`} value={e.owned} onValueChange={(v) => own(e, v)} trackColor={{ true: color.accent }} />
              <Text kind="muted" style={{ flex: 1 }}>{e.owned ? t.book.owned : t.book.notOwned}</Text>
              {!e.owned && <PublicLibrary work={work} edition={e} short />}
            </View>
          </View>
        ))}
      </Card>
    </Page>
  );
}
