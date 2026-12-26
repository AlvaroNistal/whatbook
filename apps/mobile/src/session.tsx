import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { LANGUAGES, type Language } from "@whatbook/shared";
import { toApiError, type ApiError, type Session } from "@whatbook/shared/src/client";
import { MESSAGES, type Messages } from "@whatbook/shared/src/messages";
import { drafts } from "./drafts";
import { adding, api, onSessionEnd, setToken, store } from "./api";
import { storage } from "./storage";

interface Value {
  t: Messages;
  locale: Language;
  setLocale: (l: Language) => void;
  /** Null until the server has answered. */
  session: Session | null;
  /** Who books are being looked for: a child, TOGETHER, or null for the first one. The same on every screen. */
  who: string | null;
  setWho: (who: string) => void;
  error: ApiError | null;
  refresh: () => Promise<void>;
  /** Takes the family's private link, or just the secret at its end. */
  enter: (link: string) => Promise<void>;
  /** Forgets the family on this phone, after whatever the server has to do. */
  leave: (action: () => Promise<unknown>) => Promise<void>;
}
export const TOGETHER = "together";
const Context = createContext<Value>(null!);
export const useApp = () => useContext(Context);

export function AppProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Language>("es");
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [who, setWho] = useState<string | null>(null);

  // Another family must not find what this one was adding.
  useEffect(() => () => {
    adding.clear();
    drafts.clear();
    store.clear();
    setWho(null);
  }, [session?.family?.id]);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      setSession(await api.session());
    } catch (err) {
      setError(toApiError(err));
    }
  }, []);

  useEffect(() => {
    onSessionEnd(refresh);
    (async () => {
      // A keychain that cannot be read is the same as an empty one: the family can come in again.
      const [token, saved] = await Promise.all([storage.get("session"), storage.get("locale")]).catch(() => [null, null]);
      if (LANGUAGES.includes(saved as Language)) setLocaleState(saved as Language);
      setToken(token);
      await refresh();
    })();
  }, [refresh]);

  const value: Value = {
    t: MESSAGES[locale], locale, session, error, refresh, who, setWho,
    setLocale: (l) => {
      setLocaleState(l);
      storage.set("locale", l).catch(() => {});
    },
    enter: async (link) => {
      const { token, ...rest } = await api.loginPhone(link.trim().split("#").pop()!);
      setToken(token);
      // If it cannot be kept, they come in now and are asked again next time.
      await storage.set("session", token).catch(() => {});
      setSession(rest);
    },
    leave: async (action) => {
      await action();
      setToken(null);
      await storage.set("session", null).catch(() => {});
      setSession((s) => s && { ...s, family: null });
    },
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
