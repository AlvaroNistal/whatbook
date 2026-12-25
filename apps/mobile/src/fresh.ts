import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { store } from "./api";

/** Loads when the screen appears and when the app comes back: other devices and new days change things. */
export function useFresh(load: () => void) {
  useFocusEffect(useCallback(() => load(), [load]));
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => state === "active" && load());
    return () => listener.remove();
  }, [load]);
}

/** What the family has: at once if we already know it, and refreshed behind the screen. */
export function useFamily({ decks = false } = {}) {
  const view = useSyncExternalStore(store.subscribe, store.get);
  const [before] = useState(view.refreshed);
  const refresh = useCallback(() => store.refresh(decks), [decks]);
  useFresh(refresh);
  return { ...view, refresh, /** Something missing now really is not there. */ checked: view.refreshed > before };
}
