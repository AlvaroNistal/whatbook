import { useEffect, useState, useSyncExternalStore } from "react";
import { store } from "./api";

/** What the family has: at once if we already know it, and refreshed when the page opens or comes back into view. */
export function useFamily({ decks = false } = {}) {
  const view = useSyncExternalStore(store.subscribe, store.get);
  const [before] = useState(view.refreshed);
  useEffect(() => {
    store.refresh(decks);
    // Phones keep pages open for days, and there are new books every morning.
    const back = () => {
      if (document.visibilityState === "visible") store.refresh(decks);
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [decks]);
  return { ...view, /** Something missing now really is not there. */ checked: view.refreshed > before };
}
