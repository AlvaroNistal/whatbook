import { useEffect } from "react";
import { Platform, View } from "react-native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Button, ErrorNote } from "../components/ui";
import { AppProvider, useApp } from "../session";
import { color } from "../theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Root() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppProvider>
        <StatusBar style="dark" />
        <Screens />
      </AppProvider>
    </GestureHandlerRootView>
  );
}

function Screens() {
  const { t, session, error, refresh } = useApp();
  useEffect(() => {
    if (session || error) SplashScreen.hideAsync().catch(() => {});
  }, [session, error]);

  if (!session) {
    return error && (
      <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 16, backgroundColor: color.paper }}>
        <ErrorNote error={error} />
        <Button primary label={t.retry} onPress={refresh} />
      </View>
    );
  }
  const { family } = session;
  /** The page for this moment; every closed one leads to it. */
  const home = !family ? "welcome" : family.consented ? "(tabs)" : "consent";
  return (
    <Stack screenOptions={{ headerTransparent: Platform.OS === "ios", headerStyle: Platform.OS === "ios" ? undefined : { backgroundColor: color.paper }, headerShadowVisible: false, headerTitle: "", headerBackButtonDisplayMode: "minimal", headerTintColor: color.ink, contentStyle: { backgroundColor: color.paper } }}>
      <Stack.Protected guard={!!family?.consented} redirectTo={home}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="book/[id]" />
        <Stack.Screen name="child/[id]" />
        <Stack.Screen name="profile/[id]" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="edit/[id]/[part]" options={{ headerShown: false }} />
        <Stack.Screen name="camera" options={{ presentation: "fullScreenModal", headerShown: false, gestureEnabled: false, contentStyle: { backgroundColor: "#141312" } }} />
      </Stack.Protected>
      <Stack.Protected guard={!!family && !family.consented} redirectTo={home}>
        <Stack.Screen name="consent" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!family} redirectTo={home}>
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Screen name="privacy" options={{ presentation: "modal", headerShown: false }} />
    </Stack>
  );
}
