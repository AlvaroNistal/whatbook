import { useEffect, useState } from "react";
import { LANGUAGES } from "@whatbook/shared";
import { useI18n } from "../i18n";
import { useSession } from "../session";

export function LanguageSwitch() {
  const { t, locale, setLocale } = useI18n();
  return (
    <div className="lang" role="group" aria-label={t.uiLanguage}>
      {LANGUAGES.map((l) => (
        <button key={l} lang={l} aria-pressed={locale === l} aria-label={t.bookLanguage[l]} onClick={() => setLocale(l)}>{l.toUpperCase()}</button>
      ))}
    </div>
  );
}

/** Android offers installing through this event, once and early, so it is kept for when the parent asks. */
type InstallEvent = Event & { prompt: () => Promise<unknown> };
let offer: InstallEvent | null = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  offer = e as InstallEvent;
});
const installed = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** On phones the header is hidden, so its language switch lives here. */
export function Settings() {
  const { t } = useI18n();
  const { account } = useSession();
  const [canInstall, setCanInstall] = useState(false);
  useEffect(() => setCanInstall(account && !installed() && window.matchMedia("(pointer: coarse)").matches), [account]);
  return (
    <section className={`settings${canInstall ? "" : " phone-only"}`}>
      <h2>{t.settings.title}</h2>
      <div className="setting phone-only"><span>{t.uiLanguage}</span><LanguageSwitch /></div>
      {canInstall && (
        <div className="setting">
          <span><strong>{t.settings.install}</strong><span className="muted">{offer ? t.settings.installHint : t.settings.installSteps}</span></span>
          {offer && <button onClick={() => { offer?.prompt(); offer = null; setCanInstall(false); }}>{t.settings.installNow}</button>}
        </div>
      )}
    </section>
  );
}
