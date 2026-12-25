import { useState } from "react";
import { Alert, Platform, Share } from "react-native";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { useApp } from "../session";
import { Button, ErrorNote, Text } from "./ui";

/** Take the data away, leave this phone, or delete everything. */
export function YourData() {
  const { t, leave } = useApp();
  const [error, setError] = useState<ApiError | null>(null);
  const run = (action: () => Promise<unknown>) => {
    setError(null);
    action().catch((err) => setError(toApiError(err)));
  };
  const remove = () => run(() => leave(api.deleteFamily));
  return (
    <>
      <Text kind="heading" style={{ marginTop: 14 }}>{t.data.title}</Text>
      <Text kind="muted">{t.data.hint}</Text>
      <ErrorNote error={error} />
      <Button label={t.data.download} onPress={() => run(async () => Share.share({ message: JSON.stringify(await api.exportData(), null, 2), title: "cuentiboo.json" }))} />
      <Button label={t.data.logout} onPress={() => run(() => leave(api.logout))} />
      <Button danger label={t.data.delete} onPress={() => {
        if (Platform.OS === "web") return void (window.confirm(t.data.confirmDelete) && remove());
        Alert.alert(t.data.delete, t.data.confirmDelete, [{ text: t.form.cancel, style: "cancel" }, { text: t.data.delete, style: "destructive", onPress: remove }]);
      }} />
    </>
  );
}
