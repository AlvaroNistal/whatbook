import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { LANGUAGES, MAX_PHOTOS } from "@whatbook/shared";
import { needsTitle, ready, type Row } from "@whatbook/shared/src/adding";
import { ApiError } from "@whatbook/shared/src/client";
import { adding } from "../../../api";
import { Cover } from "../../../components/Cover";
import { Page } from "../../../components/Page";
import { TitleSearch } from "../../../components/TitleSearch";
import { Button, Card, Chip, ErrorNote, field, Icon, IconButton, Text } from "../../../components/ui";
import { canChoose, choosePhotos, readPhotos, useCanRead } from "../../../photos";
import { useApp } from "../../../session";
import { color } from "../../../theme";

let cameraOpen = false;

/** Everything starts from the camera or a search; the parent only confirms. */
export default function Add() {
  const { t } = useApp();
  const router = useRouter();
  const { camera } = useLocalSearchParams<{ camera?: string }>();
  const { rows, busy, notice, error, unread } = useSyncExternalStore(adding.subscribe, adding.get);
  const canRead = useCanRead();
  const [pickError, setPickError] = useState<ApiError | null>(null);

  const open = () => {
    adding.say(null);
    cameraOpen = true;
    router.push("/camera");
  };
  // "Añadir libros" in the library goes straight to the camera.
  useEffect(() => {
    if (camera) open();
  }, [camera]);
  // The camera covers this page, but nobody has left it.
  useFocusEffect(useCallback(() => {
    cameraOpen = false;
    return () => void (cameraOpen || adding.tidy());
  }, []));

  const choose = async () => {
    setPickError(null);
    try {
      const chosen = await choosePhotos(MAX_PHOTOS);
      if (chosen) await readPhotos([], chosen, canRead);
    } catch {
      setPickError(new ApiError("photo", "picker"));
    }
  };

  const looking = rows.some((r) => r.match === undefined);
  const count = rows.filter(ready).length;
  const added = rows.filter((r) => r.added).length;
  return (
    <Page>
      <Stack.Screen options={{ title: t.add.title }} />
      <Button primary icon={{ ios: "barcode.viewfinder", android: "barcode_scanner", web: "barcode_scanner" }} label={t.add.open} onPress={open} disabled={busy !== null} />
      {canChoose(canRead) && <Button icon={{ ios: "photo.on.rectangle", android: "photo_library", web: "photo_library" }} label={busy === "reading" ? t.add.reading : t.phone.choose} onPress={choose} disabled={busy !== null} />}
      <Text kind="muted">{canRead ? t.phone.hint : t.add.hintBarcode}</Text>
      {notice && <Text accessibilityLiveRegion="polite">{notice(t)}</Text>}
      <ErrorNote error={error ?? pickError} />
      {unread && !busy && <Button primary label={t.build.sendAgain} onPress={() => void adding.read(async () => unread)} />}

      {rows.length > 0 && (
        <>
          <Text kind="heading" style={{ marginTop: 10 }}>{t.add.confirm}</Text>
          {looking && <Text kind="muted" accessibilityLiveRegion="polite">{t.add.looking}</Text>}
          {rows.map((r) => <Found key={r.id} row={r} saving={busy === "saving"} />)}
          {added > 0 && !count ? (
            <>
              <Text accessibilityLiveRegion="polite">{t.add.done(added)}</Text>
              <Button label={t.goToLibrary} onPress={() => router.dismissTo("/library")} />
            </>
          ) : rows.some((r) => !r.owned) && (
            <Button primary busy={busy === "saving"} label={busy === "saving" ? t.form.saving : t.add.submit(count)} onPress={() => void adding.save()} disabled={busy !== null || looking || !count} />
          )}
        </>
      )}
      <TitleSearch />
    </Page>
  );
}

function Found({ row: r, saving }: { row: Row; saving: boolean }) {
  const { t } = useApp();
  const fixed = r.owned || r.added;
  const shown = r.match ?? { title: r.title, author: r.author, coverUrl: null };
  const languages = (
    <View accessibilityLabel={t.form.language} style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
      {LANGUAGES.map((l) => <Chip key={l} label={t.bookLanguage[l]} selected={r.language === l} onPress={() => !saving && adding.patch(r.id, { language: l })} />)}
    </View>
  );
  if (needsTitle(r)) {
    return (
      <Card>
        {r.match === undefined ? <Text kind="muted">ISBN {r.isbn} · {t.add.lookingOne}</Text> : (
          <>
            <Text kind="muted">{t.add.unknownIsbn(r.isbn!)}</Text>
            <TextInput accessibilityLabel={t.form.title} placeholder={t.form.title} placeholderTextColor={color.muted} value={r.title} onChangeText={(title) => adding.patch(r.id, { title })} editable={!saving} maxLength={200} style={field} />
            {languages}
          </>
        )}
        <View style={{ alignItems: "flex-end", marginTop: 8 }}><IconButton icon={{ ios: "trash", android: "delete", web: "delete" }} label={`${t.add.remove}: ISBN ${r.isbn}`} disabled={saving} onPress={() => adding.remove(r.id)} /></View>
      </Card>
    );
  }
  const status = r.added ? t.add.added : r.owned ? t.add.alreadyHome : r.match === undefined ? t.add.lookingOne : null;
  return (
    <Card>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={[shown.title, shown.author, status].filter(Boolean).join(", ")} accessibilityState={{ checked: r.chosen, disabled: fixed || saving }} aria-checked={r.chosen}
        disabled={fixed || saving} onPress={() => adding.patch(r.id, { chosen: !r.chosen })} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Cover edition={shown} author={shown.author} width={52} />
        <View style={{ flex: 1 }}>
          <Text kind="strong">{shown.title}</Text>
          {shown.author && <Text kind="muted">{shown.author}</Text>}
          {status && <Text kind="small" style={{ color: fixed ? color.green : color.muted }}>{status}</Text>}
        </View>
        {!r.owned && <Icon size={28} tint={r.added ? color.green : r.chosen ? color.accent : color.muted} name={r.chosen || r.added
          ? { ios: "checkmark.circle.fill", android: "check_circle", web: "check_circle" } : { ios: "circle", android: "radio_button_unchecked", web: "radio_button_unchecked" }} />}
      </Pressable>
      {!fixed && languages}
    </Card>
  );
}
