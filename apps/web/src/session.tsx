import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { adding, api, ApiError, store, type Session } from "./api";

interface Value {
  session: Session | null;
  error: ApiError | null;
  refresh: () => Promise<void>;
  /** False in the preview, where there is no account to leave or delete. */
  account: boolean;
}
const MEMBER_KEY = "whatbook.member";
/** Whoever has never logged in here sees the public page at once, without waiting for the server. */
export const wasMember = () => localStorage.getItem(MEMBER_KEY) !== null;

const Context = createContext<Value>(null!);
export const useSession = () => useContext(Context);

export function SessionProvider({ account, children }: { account: boolean; children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  // Another family must not find anything of this one.
  useEffect(() => () => {
    adding.clear();
    store.clear();
  }, [session?.family?.id]);

  const refresh = useCallback(async () => {
    try {
      const now = await api.session();
      if (now.family) localStorage.setItem(MEMBER_KEY, "1");
      else localStorage.removeItem(MEMBER_KEY);
      setSession(now);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
    }
  }, []);

  useEffect(() => {
    refresh();
    // Any request can find that the session has ended, for example because the link was replaced.
    window.addEventListener("whatbook:session", refresh);
    return () => window.removeEventListener("whatbook:session", refresh);
  }, [refresh]);

  return <Context.Provider value={{ session, error, refresh, account }}>{children}</Context.Provider>;
}
