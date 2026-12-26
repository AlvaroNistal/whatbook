import { useEffect, useState } from "react";
import { Check, Copy, Gift, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api";
import { useI18n } from "../i18n";
import { ErrorNote } from "./ErrorNote";

/** Lets grandparents and friends see what a child would like. Off until a parent creates the link. */
export function GiftList({ childId, name, empty }: { childId: string; name: string; empty: boolean }) {
  const { t } = useI18n();
  /** undefined until we know whether there is a link. */
  const [token, setToken] = useState<string | null | undefined>();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let here = true;
    // Without an answer the section stays out: the rest of the page does not need it.
    api.giftLink(childId).then((g) => here && setToken(g.token), () => {});
    return () => {
      here = false;
    };
  }, [childId]);

  // An active link can always be switched off, even with nothing on the list.
  if (token === undefined || (token === null && empty)) return null;

  async function change(action: () => Promise<string | null>) {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      setToken(await action());
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
    }
    setBusy(false);
  }
  const url = `${window.location.origin}/lista#${token}`;

  return (
    <section className="gift" aria-label={t.gift.title}>
      <h3><Gift size={20} aria-hidden="true" /> {t.gift.title}</h3>
      <p>{token ? t.gift.on(name) : t.gift.off(name)}</p>
      <ErrorNote error={error} />
      {token ? (
        <>
          <a className="button primary whatsapp" href={`https://wa.me/?text=${encodeURIComponent(t.gift.message(name, url))}`} target="_blank" rel="noreferrer">
            <MessageCircle size={20} aria-hidden="true" /> {t.gift.send}
          </a>
          <p className="muted small">{t.gift.sendNote}</p>
          <div className="actions">
            <button onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => window.prompt(t.gift.copy, url))}>
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} {copied ? t.admin.copied : t.gift.copy}
            </button>
            <Link className="button" to={`/lista#${token}`}>{t.gift.look}</Link>
            <button disabled={busy} onClick={() => window.confirm(t.gift.confirmStop(name)) && change(() => api.removeGiftLink(childId).then(() => null))}>{t.gift.stop}</button>
          </div>
        </>
      ) : (
        <button className="primary" disabled={busy} onClick={() => change(() => api.createGiftLink(childId).then((g) => g.token))}>{t.gift.create}</button>
      )}
    </section>
  );
}
