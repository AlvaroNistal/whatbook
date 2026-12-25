import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { ageOf, LANGUAGES, type Child } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../../../api";
import { Page } from "../../../components/Page";
import { Button, Card, Chip, ErrorNote, Loading, Pill, Text } from "../../../components/ui";
import { YourData } from "../../../components/YourData";
import { useFresh } from "../../../fresh";
import { useApp } from "../../../session";
import { color } from "../../../theme";

export default function Family() {
  const { t, locale, setLocale } = useApp();
  const router = useRouter();
  const [children, setChildren] = useState<Child[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const load = useCallback(() => void api.listChildren().then((c) => (setChildren(c), setError(null)), (err) => setError(toApiError(err))), []);
  useFresh(load);

  return (
    <Page>
      <ErrorNote error={error} onRetry={load} />
      {!children && !error && <Loading />}
      {children?.map((child) => (
        <Pressable key={child.id} accessibilityRole="link" onPress={() => router.push(`/child/${child.id}`)}><Card style={{ flexDirection: "row", gap: 14 }}>
          <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: color.accent, alignItems: "center", justifyContent: "center" }}>
            <Text kind="heading" accessibilityRole="text" style={{ color: "#fff" }}>{child.nickname[0].toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text kind="strong">{child.nickname}</Text>
            <Text kind="muted">{t.family.age(ageOf(child))}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{child.interests.map((i) => <Pill key={i}>{t.topics[i]}</Pill>)}</View>
          </View>
        </Card></Pressable>
      ))}
      {children && (
        <>
          {!children.length && <Text kind="muted">{t.family.empty}</Text>}
          <Button primary={!children.length} icon={{ ios: "plus", android: "add", web: "add" }} label={t.family.add} onPress={() => router.push("/profile/new")} />
        </>
      )}
      <Text kind="heading" style={{ marginTop: 14 }}>{t.phone.language}</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {LANGUAGES.map((l) => <Chip key={l} label={l === "es" ? "Español" : "English"} selected={locale === l} onPress={() => setLocale(l)} />)}
      </View>
      <YourData />
      <Button label={t.privacy.title} onPress={() => router.push("/privacy")} />
    </Page>
  );
}
