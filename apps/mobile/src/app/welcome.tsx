import { useState } from "react";
import { KeyboardAvoidingView, Platform, TextInput, View } from "react-native";
import { getStringAsync } from "expo-clipboard";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { Page } from "../components/Page";
import { Button, ErrorNote, Text } from "../components/ui";
import { useApp } from "../session";
import { color } from "../theme";

export default function Welcome() {
  const { t, enter } = useApp();
  const router = useRouter();
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [note, setNote] = useState("");

  async function go(value: string) {
    if (!value.trim() || busy) return;
    setBusy(true);
    setError(null);
    setNote("");
    try {
      await enter(value);
    } catch (err) {
      setError(toApiError(err));
      setBusy(false);
    }
  }
  async function paste() {
    setError(null);
    const text = await getStringAsync().catch(() => "");
    if (!text.trim()) return setNote(t.phone.nothingToPaste);
    // Whatever else was copied stays off the screen.
    if (!text.includes("#")) return setNote(t.errors.link);
    setLink(text.trim());
    go(text);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Page bare contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, gap: 16, width: "100%", maxWidth: 480, alignSelf: "center" }}>
        <View style={{ alignItems: "center", gap: 16 }}>
          <Image source={require("../../assets/icon.png")} style={{ width: 88, height: 88, borderRadius: 22 }} accessible={false} />
          <Text kind="title" style={{ textAlign: "center" }}>{t.access.welcome}</Text>
          <Text kind="muted" style={{ textAlign: "center" }}>{t.access.needLink}</Text>
        </View>
        <Button primary busy={busy} label={t.phone.paste} icon={{ ios: "doc.on.clipboard", android: "content_paste", web: "content_paste" }} onPress={paste} />
        <TextInput value={link} onChangeText={setLink} accessibilityLabel={t.phone.link} placeholder={t.phone.link} placeholderTextColor={color.muted} autoCapitalize="none" autoCorrect={false} spellCheck={false}
          returnKeyType="go" onSubmitEditing={() => go(link)} style={{ minHeight: 50, borderRadius: 25, paddingHorizontal: 18, fontSize: 16, backgroundColor: "#fff", color: color.ink }} />
        {link.trim() !== "" && <Button label={t.phone.enter} disabled={busy} onPress={() => go(link)} />}
        {note !== "" && <Text accessibilityRole="alert" style={{ color: color.danger }}>{note}</Text>}
        <ErrorNote error={error} />
        <Button label={t.privacy.title} onPress={() => router.push("/privacy")} />
      </Page>
    </KeyboardAvoidingView>
  );
}
