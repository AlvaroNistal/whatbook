import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { LANGUAGES, type Language } from "@whatbook/shared";
import { MESSAGES, type Messages } from "@whatbook/shared/src/messages";

export type { Messages };

const Context = createContext<{ t: Messages; locale: Language; setLocale: (l: Language) => void }>(null!);
export const useI18n = () => useContext(Context);

const STORAGE_KEY = "whatbook.locale";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Language>(() => {
    const saved = localStorage.getItem(STORAGE_KEY) as Language | null;
    return saved && LANGUAGES.includes(saved) ? saved : "es";
  });
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, locale);
    document.documentElement.lang = locale;
  }, [locale]);
  return <Context.Provider value={{ t: MESSAGES[locale], locale, setLocale }}>{children}</Context.Provider>;
}
