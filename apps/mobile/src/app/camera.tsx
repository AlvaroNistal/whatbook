import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentRef } from "react";
import { Alert, AppState, BackHandler, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import Animated, { FadeOut, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MAX_PHOTOS } from "@whatbook/shared";
import { isBookCode, scannedOf } from "@whatbook/shared/src/adding";
import { adding } from "../api";
import { Cover } from "../components/Cover";
import { Button, Icon, Text } from "../components/ui";
import { canChoose, choosePhotos, discard, readPhotos, useCanRead, type Photo } from "../photos";
import { useApp } from "../session";
import { color } from "../theme";

/** Around twice as close. Each system counts it in its own way. */
const CLOSER = Platform.OS === "ios" ? 0.15 : 0.25;
const cream = "#f7f1e6";
const buzz = (kind: "found" | "photo") => void (kind === "found" ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.impactAsync()).catch(() => {});

/** One camera for everything: it notices barcodes on its own, and the shutter is there for covers and spines. Each book lands on the shelf below. */
export default function Camera() {
  const { t } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [permission, request, check] = useCameraPermissions();
  /** The system's question has been answered, whatever the answer. */
  const [asked, setAsked] = useState(false);
  const ask = () => request().catch(() => {}).finally(() => setAsked(true));
  const canRead = useCanRead();
  const { rows } = useSyncExternalStore(adding.subscribe, adding.get);
  const scanned = scannedOf(rows);
  const camera = useRef<CameraView>(null);
  const row = useRef<ComponentRef<typeof ScrollView>>(null);
  const view = useRef({ width: 0, height: 0 });
  const seen = useRef(new Set<string>());
  /** One photo at a time, and nothing once we are on our way out. */
  const taking = useRef(false);
  const gone = useRef(false);
  const [live, setLive] = useState(false);
  const [broken, setBroken] = useState(false);
  const [missed, setMissed] = useState(false);
  const [torch, setTorch] = useState(false);
  const [closer, setCloser] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  /** Goes up with each book found, to replay the frame around the picture. */
  const [hits, setHits] = useState(0);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain && !asked) void ask();
  }, [permission?.granted, permission?.canAskAgain]);
  // They may come back from the settings having allowed it.
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => state === "active" && void check().catch(() => {}));
    return () => listener.remove();
  }, [check]);

  const leave = useCallback(() => {
    if (gone.current) return;
    gone.current = true;
    router.back();
  }, []);
  /** Photos not read yet would be lost. */
  const close = useCallback(() => {
    const drop = () => {
      discard(photos.map((p) => p.uri));
      leave();
    };
    if (!photos.length) return leave();
    if (Platform.OS === "web") return void (window.confirm(t.add.confirmClose(photos.length)) && drop());
    Alert.alert(t.add.close, t.add.confirmClose(photos.length), [{ text: t.form.cancel, style: "cancel" }, { text: t.add.close, style: "destructive", onPress: drop }]);
  }, [photos, t]);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => back.remove();
  }, [close]);

  const onBarcode = ({ data }: BarcodeScanningResult) => {
    if (gone.current || !isBookCode(data) || seen.current.has(data)) return;
    seen.current.add(data);
    setHits((n) => n + 1);
    buzz("found");
    void adding.addIsbn(data);
  };

  const shoot = async () => {
    if (taking.current || photos.length >= MAX_PHOTOS) return;
    taking.current = true;
    setMissed(false);
    try {
      const { uri, width, height } = await camera.current!.takePictureAsync({ quality: 0.9, exif: false, shutterSound: false });
      if (gone.current) return discard([uri]);
      buzz("photo");
      setPhotos((ps) => [...ps, { uri, width, height, crop: onScreen(width, height, view.current) }]);
    } catch {
      setMissed(true);
    } finally {
      taking.current = false;
    }
  };
  const read = (chosen: Photo[]) => {
    if (gone.current) return;
    void readPhotos(photos, chosen, canRead);
    leave();
  };
  const choose = async () => {
    setMissed(false);
    const chosen = await choosePhotos(MAX_PHOTOS - photos.length).catch(() => (setMissed(true), null));
    if (chosen) read(chosen);
  };

  const full = photos.length >= MAX_PHOTOS;
  const latest = scanned[0];
  const status = broken ? t.phone.noCamera
    : missed ? t.phone.noPhoto
    : !live ? t.add.opening
    : photos.length ? t.add.taken(photos.length, MAX_PHOTOS)
    : latest ? (latest.title ? t.add.got(latest.title) : latest.title === null ? t.add.noDetails : t.add.lookingOne)
    : canRead ? t.add.aim : t.add.aimBarcode;
  const denied = permission && !permission.granted && (asked || !permission.canAskAgain);

  return (
    <View style={{ flex: 1, backgroundColor: "#141312", paddingTop: insets.top + 6, paddingBottom: insets.bottom + 10 }}>
      <StatusBar style="light" />
      <View style={styles.top}>
        <Round label={t.add.close} icon={{ ios: "xmark", android: "close", web: "close" }} onPress={close} />
        <Text accessibilityLiveRegion="polite" numberOfLines={3} style={{ color: cream, flex: 1, fontWeight: "600" }}>{denied ? "" : status}</Text>
      </View>

      <View style={styles.view} onLayout={(e) => void (view.current = e.nativeEvent.layout)}>
        {permission?.granted && (
          <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} zoom={closer ? CLOSER : 0} animateShutter
            barcodeScannerSettings={{ barcodeTypes: ["ean13"] }} onBarcodeScanned={onBarcode} onCameraReady={() => setLive(true)} onMountError={() => setBroken(true)} />
        )}
        {denied && (
          <View style={{ flex: 1, justifyContent: "center", gap: 16, padding: 24 }}>
            <Text style={{ color: cream, textAlign: "center" }}>{t.phone.blocked}</Text>
            {permission.canAskAgain ? <Button label={t.phone.allow} onPress={ask} />
              : Platform.OS !== "web" && <Button label={t.phone.openSettings} onPress={() => void Linking.openSettings().catch(() => {})} />}
          </View>
        )}
        {hits > 0 && <Frame key={hits} />}
        {live && !broken && (
          <View style={styles.tools}>
            <Round label={t.add.zoom} on={closer} icon={closer ? { ios: "minus.magnifyingglass", android: "zoom_out", web: "zoom_out" } : { ios: "plus.magnifyingglass", android: "zoom_in", web: "zoom_in" }} onPress={() => setCloser(!closer)} />
            <Round label={t.add.torch} on={torch} icon={torch ? { ios: "bolt.fill", android: "flash_on", web: "flash_on" } : { ios: "bolt.slash", android: "flash_off", web: "flash_off" }} onPress={() => setTorch(!torch)} />
          </View>
        )}
      </View>

      <View style={styles.shelf} accessibilityLabel={t.add.shelf}>
        <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => row.current?.scrollToEnd()} contentContainerStyle={styles.row}>
          {!scanned.length && !photos.length && <Text kind="muted" style={{ color: "#c9c1b4" }}>{t.add.shelfEmpty}</Text>}
          {[...scanned].reverse().map((s) => (
            <Animated.View key={s.id} testID="scanned" entering={ZoomIn} style={{ opacity: s.title === undefined ? 0.5 : 1 }}>
              <Cover edition={{ title: s.title || s.isbn, coverUrl: s.coverUrl }} author={s.author} width={52} />
            </Animated.View>
          ))}
          {photos.map((p, i) => (
            <Animated.View key={p.uri} entering={ZoomIn}>
              <Pressable accessibilityRole="button" accessibilityLabel={t.add.removePhoto(i + 1)} hitSlop={4} onPress={() => {
                setPhotos((ps) => ps.filter((x) => x.uri !== p.uri));
                discard([p.uri]);
              }}>
                <Image source={p.uri} style={{ width: 52, height: 65, borderRadius: 7 }} contentFit="cover" />
                <View style={styles.cross}><Icon name={{ ios: "xmark", android: "close", web: "close" }} size={11} tint="#fff" /></View>
              </Pressable>
            </Animated.View>
          ))}
        </ScrollView>
      </View>

      <View style={styles.bar}>
        <View style={{ flex: 1, alignItems: "flex-start" }}>
          {canChoose(canRead) && <Round label={t.add.gallery} icon={{ ios: "photo.on.rectangle", android: "photo_library", web: "photo_library" }} onPress={choose} disabled={full} />}
        </View>
        {canRead && permission?.granted && <Shutter used={photos.length} disabled={!live || broken || full} label={t.add.shoot} onPress={shoot} />}
        <View style={{ flex: 1, alignItems: "flex-end" }}>
          <Button primary={photos.length > 0} label={photos.length ? t.add.read(photos.length) : t.add.finish} onPress={() => (photos.length ? read([]) : leave())} />
        </View>
      </View>
    </View>
  );
}

/** The part of the photo that was on screen: the picture fills the view, so its edges are cut off. What nobody saw is not sent. */
function onScreen(width: number, height: number, seen: { width: number; height: number }): Photo["crop"] {
  if (!seen.width || !seen.height || !width || !height) return undefined;
  // Some phones hand over the photo lying down.
  const shape = (width > height) === (seen.width > seen.height) ? seen.width / seen.height : seen.height / seen.width;
  const [w, h] = width / height > shape ? [Math.round(height * shape), height] : [width, Math.round(width / shape)];
  return { originX: Math.floor((width - w) / 2), originY: Math.floor((height - h) / 2), width: w, height: h };
}

/** Lights up for a moment when a barcode is read. */
function Frame() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setOn(false), 350);
    return () => clearTimeout(timer);
  }, []);
  return on && <Animated.View exiting={FadeOut} pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 5, borderColor: "#ffd08a", borderRadius: 28 }]} />;
}

const Round = ({ label, icon, onPress, on = false, disabled = false }: { label: string; icon: Parameters<typeof Icon>[0]["name"]; onPress: () => void; on?: boolean; disabled?: boolean }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on, disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.round, on && { backgroundColor: cream }, { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}>
    <Icon name={icon} size={21} tint={on ? color.ink : cream} />
  </Pressable>
);

/** One stretch of the ring for each photo that fits. */
const Shutter = ({ used, disabled, label, onPress }: { used: number; disabled: boolean; label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ width: 84, height: 84, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.93 : 1 }] })}>
    {Array.from({ length: MAX_PHOTOS }, (_, i) => (
      <View key={i} pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", transform: [{ rotate: `${(i + 0.5) * (360 / MAX_PHOTOS)}deg` }] }]}>
        <View style={{ width: 28, height: 5, borderRadius: 3, backgroundColor: i < used ? color.accent : "rgba(247,241,230,0.45)" }} />
      </View>
    ))}
    <View style={styles.button}><Icon name={{ ios: "book.fill", android: "menu_book", web: "menu_book" }} size={28} tint={color.accent} /></View>
  </Pressable>
);

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 10, minHeight: 60 },
  view: { flex: 1, marginHorizontal: 8, borderRadius: 28, overflow: "hidden", backgroundColor: "#262321" },
  tools: { position: "absolute", right: 12, bottom: 12, gap: 10 },
  shelf: { height: 90, marginTop: 8, marginHorizontal: 16, borderBottomWidth: 3, borderColor: "rgba(247,241,230,0.25)" },
  row: { alignItems: "flex-end", gap: 10, paddingBottom: 6, paddingRight: 10, minHeight: 84 },
  cross: { position: "absolute", top: 3, right: 3, width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(20,19,18,0.75)" },
  bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 14, minHeight: 98 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(70,64,58,0.75)" },
  button: { position: "absolute", inset: 11, borderRadius: 40, alignItems: "center", justifyContent: "center", backgroundColor: cream },
});
