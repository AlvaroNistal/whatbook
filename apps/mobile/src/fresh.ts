import { useCallback, useEffect } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";

/** Loads when the screen appears and when the app comes back: other devices and new days change things. */
export function useFresh(load: () => void) {
  useFocusEffect(useCallback(() => load(), [load]));
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => state === "active" && load());
    return () => listener.remove();
  }, [load]);
}
