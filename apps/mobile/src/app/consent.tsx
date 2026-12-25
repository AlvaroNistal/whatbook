import { useState } from "react";
import { Switch, View } from "react-native";
import { useRouter } from "expo-router";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { Page } from "../components/Page";
import { Button, Card, ErrorNote, Text } from "../components/ui";
import { YourData } from "../components/YourData";
import { useApp } from "../session";
import { color } from "../theme";

export default function Consent() {
  const { t, session, refresh } = useApp();
  const router = useRouter();
  const returning = session?.family?.returning ?? false;
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await api.consent();
      await refresh();
    } catch (err) {
      setError(toApiError(err));
    }
    setBusy(false);
  }
  return (
    <Page bare>
      <Text kind="title">{returning ? t.consent.changed : t.consent.title}</Text>
      <Text>{returning ? t.consent.changedIntro : t.consent.intro}</Text>
      {t.consent.points.map((p) => <View key={p} style={{ flexDirection: "row", gap: 10 }}><Text aria-hidden style={{ color: color.accent }}>•</Text><Text style={{ flex: 1 }}>{p}</Text></View>)}
      <Button label={t.consent.more} onPress={() => router.push("/privacy")} />
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Text style={{ flex: 1 }}>{t.consent.accept}</Text>
        <Switch accessibilityLabel={t.consent.accept} value={accepted} onValueChange={setAccepted} trackColor={{ true: color.accent }} />
      </Card>
      <ErrorNote error={error} />
      <Button primary label={t.consent.start} disabled={!accepted} busy={busy} onPress={accept} />
      {/* Saying no must not stand between a family and its data. */}
      {returning && <YourData />}
    </Page>
  );
}
