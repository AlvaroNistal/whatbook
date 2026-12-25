import { useCallback, useState } from "react";
import { Switch, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { primaryEdition, type Edition, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../../api";
import { Cover } from "../../components/Cover";
import { DnaLine, TraitBars } from "../../components/Dna";
import { Page } from "../../components/Page";
import { PublicLibrary } from "../../components/PublicLibrary";
import { Card, ErrorNote, Loading, Text } from "../../components/ui";
import { useFresh } from "../../fresh";
import { useApp } from "../../session";
import { color } from "../../theme";

export default function Book() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useApp();
  const [work, setWork] = useState<Work | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const load = useCallback(() => void api.getWork(id).then((w) => (setWork(w), setError(null)), (err) => setError(toApiError(err))), [id]);
  useFresh(load);

  if (!work) return <Page>{error?.code === "notFound" ? <Text>{t.library.notFound}</Text> : error ? <ErrorNote error={error} onRetry={load} /> : <Loading />}</Page>;
  const main = primaryEdition(work);

  /** The switch moves at once, and goes back if it could not be saved. */
  async function own(edition: Edition, owned: boolean) {
    const change = (value: boolean) => setWork((w) => w && { ...w, editions: w.editions.map((e) => (e.id === edition.id ? { ...e, owned: value } : e)) });
    change(owned);
    setError(null);
    try {
      await api.updateEdition(work!.id, edition.id, { ...edition, owned });
    } catch (err) {
      change(!owned);
      setError(toApiError(err));
    }
  }

  return (
    <Page>
      <View style={{ alignItems: "center", gap: 14 }}>
        <Cover edition={main} author={work.author} width={190} />
        <Text kind="title" accessibilityLanguage={main.language} style={{ textAlign: "center" }}>{main.title}</Text>
        <Text kind="muted" style={{ textAlign: "center" }}>
          {[work.author, work.illustrator && work.illustrator !== work.author && `${t.book.illustrator}: ${work.illustrator}`].filter(Boolean).join(" · ")}
        </Text>
        {(work.ageMin !== null || work.ageMax !== null) && <Text>{t.book.ages(work.ageMin, work.ageMax)}</Text>}
      </View>
      <ErrorNote error={error} />
      {work.notes && <Text>{work.notes}</Text>}
      <Text kind="heading">{t.dna.title}</Text>
      {work.dna ? (
        <>
          <DnaLine dna={work.dna} />
          <Card><TraitBars traits={work.dna.traits} /></Card>
          <Text kind="muted">{t.dna[work.dna.source]}</Text>
        </>
      ) : <Text kind="muted">{t.dna.none}</Text>}
      <Text kind="heading">{t.book.editions}</Text>
      {work.editions.map((e) => (
        <Card key={e.id} style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text kind="strong">{e.title}</Text>
              <Text kind="muted">{[t.bookLanguage[e.language], e.publisher, e.isbn && `ISBN ${e.isbn}`].filter(Boolean).join(" · ")}</Text>
            </View>
            <View style={{ alignItems: "center", gap: 2 }}>
              <Switch accessibilityLabel={`${t.book.owned}: ${e.title}`} value={e.owned} onValueChange={(v) => own(e, v)} trackColor={{ true: color.accent }} />
              <Text kind="small">{t.book.owned}</Text>
            </View>
          </View>
          {!e.owned && <PublicLibrary work={work} edition={e} />}
        </Card>
      ))}
    </Page>
  );
}
