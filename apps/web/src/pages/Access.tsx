import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AMAZON_TAG } from "@whatbook/shared/src/phrases";
import { api, ApiError } from "../api";
import { Back } from "../components/Back";
import { ErrorNote } from "../components/ErrorNote";
import { forgetDrafts } from "../draft";
import { useI18n } from "../i18n";
import { useSession } from "../session";

const toError = (err: unknown) => (err instanceof ApiError ? err : new ApiError("server"));

export function Welcome() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [pasted, setPasted] = useState("");
  return (
    <section className="soon">
      <h1>{t.access.welcome}</h1>
      <p>{t.access.needLink}</p>
      {/* On the home screen there is no address bar to open the link from. */}
      <form className="paste" onSubmit={(e) => {
        e.preventDefault();
        navigate(`/entrar#${pasted.trim().split("#").pop()}`);
      }}>
        <label>{t.access.paste}<input value={pasted} onChange={(e) => setPasted(e.target.value)} type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" required /></label>
        <button className="primary">{t.admin.open}</button>
      </form>
      <p><Link to="/privacidad">{t.privacy.title}</Link></p>
    </section>
  );
}

/** Opened from a family's private link. The secret is after the #, which browsers never send to servers or link previews. */
export function Enter() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { refresh } = useSession();
  const [link] = useState(() => window.location.hash.slice(1));
  const [error, setError] = useState<ApiError | null>(null);

  const enter = useCallback(async () => {
    setError(null);
    // Keep the secret out of the browser history once it has been used, or is known to be wrong.
    const forget = () => window.history.replaceState(window.history.state, "", window.location.pathname);
    try {
      await api.login(link);
      forget();
      await refresh();
      navigate("/", { replace: true });
    } catch (err) {
      const failure = toError(err);
      if (failure.code === "link") forget();
      setError(failure);
    }
  }, [link]);
  useEffect(() => {
    enter();
  }, [enter]);

  if (!error) return <p className="muted">{t.access.entering}</p>;
  return (
    <>
      <ErrorNote error={error} />
      {error.code !== "link" && <button className="primary" onClick={enter}>{t.retry}</button>}
    </>
  );
}

export function Consent() {
  const { t } = useI18n();
  const { session, refresh } = useSession();
  const returning = session?.family?.returning ?? false;
  const [accepted, setAccepted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function accept() {
    setSaving(true);
    try {
      await api.consent();
      await refresh();
    } catch (err) {
      setError(toError(err));
      setSaving(false);
    }
  }

  return (
    <section className="prose">
      <h1>{returning ? t.consent.changed : t.consent.title}</h1>
      <p>{returning ? t.consent.changedIntro : t.consent.intro}</p>
      <ul>{t.consent.points.map((p) => <li key={p}>{p}</li>)}</ul>
      <p><Link to="/privacidad">{t.consent.more}</Link></p>
      <label className="check">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
        <span>{t.consent.accept}</span>
      </label>
      <ErrorNote error={error} />
      <button className="primary" disabled={!accepted || saving} onClick={accept}>{saving ? t.form.saving : t.consent.start}</button>
      {/* Saying no must not stand between a family and its data. */}
      {returning && <YourData />}
    </section>
  );
}

export function Privacy() {
  const { t } = useI18n();
  const contact = useSession().session?.contact;
  return (
    <section className="prose">
      <Back to="/">{t.privacy.back}</Back>
      <h1>{t.privacy.title}</h1>
      <h2>{t.privacy.who}</h2>
      {contact ? <p>{contact.name}, <a href={`mailto:${contact.email}`}>{contact.email}</a></p> : <p>{t.privacy.noContact}</p>}
      {[...t.privacy.sections, ...(AMAZON_TAG ? [t.amazon.privacy] : [])].map(([heading, text]) => (
        <div key={heading}>
          <h2>{heading}</h2>
          <p>{text}</p>
        </div>
      ))}
    </section>
  );
}

/** Shown under Family: take the data away, leave this device, or delete everything. */
export function YourData() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { refresh, account } = useSession();
  const [error, setError] = useState<ApiError | null>(null);
  if (!account) return null;

  const run = (action: () => Promise<unknown>) => action().then(() => setError(null), (err) => setError(toError(err)));
  const leave = async (action: () => Promise<unknown>) => {
    await action();
    forgetDrafts();
    await refresh();
    navigate("/", { replace: true });
  };

  return (
    <section className="danger-zone">
      <h2>{t.data.title}</h2>
      <p className="muted">{t.data.hint} <Link to="/privacidad">{t.privacy.title}</Link></p>
      <ErrorNote error={error} />
      <div className="actions">
        <a className="button" href="/api/export" download="whatbook.json">{t.data.download}</a>
        <button onClick={() => run(() => leave(api.logout))}>{t.data.logout}</button>
        <button className="danger" onClick={() => window.confirm(t.data.confirmDelete) && run(() => leave(api.deleteFamily))}>{t.data.delete}</button>
      </div>
    </section>
  );
}
