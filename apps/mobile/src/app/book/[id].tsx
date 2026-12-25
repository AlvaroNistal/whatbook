import { useState } from "react";
import { Switch, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { primaryEdition, type Edition } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../../api";
import { Cover } from "../../components/Cover";
import { DnaLine, TraitBars } from "../../components/Dna";
import { Page } from "../../components/Page";
import { PublicLibrary } from "../../components/PublicLibrary";
import { Card, ErrorNote, Loading, Text } from "../../components/ui";
import { useFamily } from "../../fresh";
import { useApp } from "../../session";
import { color } from "../../theme";

export default function Book() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useApp();
  const { family, checked, error: unreachable, refresh } = useFamily();
  const work = family?.works.find((w) => w.id === id);
  const [error, setError] = useState<ApiError | null>(null);

  if (!work) return <Page>{checked ? <Text>{t.library.notFound}</Text> : unreachable ? <ErrorNote error={unreachable} onRetry={refresh} /> : <Loading />}</Page>;
  const main = primaryEdition(work);

  /** The switch moves at once, and goes back if it could not be saved. */
  const own = (edition: Edition, owned: boolean) => {
    setError(null);
    api.updateEdition(id, edition.id, { ...edition, owned }).catch((err) => setError(toApiError(err)));
  };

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
