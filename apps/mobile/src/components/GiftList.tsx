import { useCallback, useState } from "react";
import { Alert, Linking, Platform, Share, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api, SERVER } from "../api";
import { useFresh } from "../fresh";
import { useApp } from "../session";
import { Button, Card, ErrorNote, Text } from "./ui";

/** Lets grandparents and friends see what a child would like. Off until a parent creates the link. */
export function GiftList({ childId, name, empty }: { childId: string; name: string; empty: boolean }) {
  const { t } = useApp();
  /** undefined until we know whether there is a link. */
  const [token, setToken] = useState<string | null | undefined>();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  // Without an answer the section stays out: the rest of the page does not need it.
  useFresh(useCallback(() => void api.giftLink(childId).then((g) => setToken(g.token), () => {}), [childId]));

  // An active link can always be switched off, even with nothing on the list.
  if (token === undefined || (token === null && empty)) return null;

  const change = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      setToken(await action());
    } catch (err) {
      setError(toApiError(err));
    }
    setBusy(false);
  };
  const stop = () => void change(() => api.removeGiftLink(childId).then(() => null));
  const url = `${SERVER}/lista#${token}`;
  const message = t.gift.message(name, url);

  return (
    <Card style={{ gap: 12, marginTop: 14 }}>
      <Text kind="heading">{t.gift.title}</Text>
      <Text>{token ? t.gift.on(name) : t.gift.off(name)}</Text>
      <ErrorNote error={error} />
      {token ? (
        <>
          {/* This address opens WhatsApp, or explains itself where it is not installed. */}
          <Button primary icon={{ ios: "message.fill", android: "chat", web: "chat" }} label={t.gift.send} onPress={() => void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`).catch(() => Share.share({ message }))} />
          <Text kind="muted">{t.gift.sendNote}</Text>
          <Button icon={copied ? { ios: "checkmark", android: "check", web: "check" } : { ios: "doc.on.doc", android: "content_copy", web: "content_copy" }} label={copied ? t.admin.copied : t.gift.copy} onPress={() => void Clipboard.setStringAsync(url).then(() => setCopied(true), () => Share.share({ message }))} />
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Button style={{ flex: 1 }} label={t.gift.look} onPress={() => void Linking.openURL(url).catch(() => {})} />
            <Button style={{ flex: 1 }} danger disabled={busy} label={t.gift.stop} onPress={() => {
              if (Platform.OS === "web") return void (window.confirm(t.gift.confirmStop(name)) && stop());
              Alert.alert(t.gift.title, t.gift.confirmStop(name), [{ text: t.form.cancel, style: "cancel" }, { text: t.gift.stop, style: "destructive", onPress: stop }]);
            }} />
          </View>
        </>
      ) : <Button primary busy={busy} label={t.gift.create} onPress={() => void change(() => api.createGiftLink(childId).then((g) => g.token))} />}
    </Card>
  );
}
