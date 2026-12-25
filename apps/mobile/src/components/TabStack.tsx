import { Platform } from "react-native";
import { Stack } from "expo-router";
import { color } from "../theme";

/** A tab with the large title that shrinks into the bar as the page scrolls. */
export const TabStack = ({ title, large = true }: { title: string; large?: boolean }) => (
  <Stack screenOptions={{ title, headerLargeTitle: large, headerTransparent: Platform.OS === "ios", headerStyle: Platform.OS === "ios" ? undefined : { backgroundColor: color.paper }, headerShadowVisible: false, headerTintColor: color.ink, contentStyle: { backgroundColor: color.paper } }} />
);
