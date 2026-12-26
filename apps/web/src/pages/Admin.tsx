import { useState, type FormEvent } from "react";
import { adminApi, ApiError, type AdminView } from "../api";
import { Catalogue } from "../components/Catalogue";
import { Learning } from "../components/Learning";
import { PlotReview } from "../components/PlotReview";
import { WaitingList } from "../components/WaitingList";
import { useI18n } from "../i18n";

/** For whoever runs Cuentiboo: creates, replaces and cancels family links. The key is kept only while the page is open. */
export function Admin() {
  const { t, locale } = useI18n();
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [view, setView] = useState<AdminView | null>(null);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<"families" | "waitlist" | "catalogue" | "plots" | "learning">("families");
  const [error, setError] = useState<ApiError | null>(null);
  const admin = adminApi(key);

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
      setView(await admin.list());
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server"));
    }
  }
  const show = (family: string, token: string) => {
    setCopied(false);
    setLink({ name: family, url: `${window.location.origin}/entrar#${token}` });
  };
  const submit = (action: () => Promise<void>) => (e: FormEvent) => {
    e.preventDefault();
    run(action);
  };
  const errorLine = error && <p className="error" role="alert">{t.errors[error.code]}</p>;

  if (!view) {
    return (
      <form className="card form" onSubmit={submit(async () => {})}>
        <h1>{t.admin.title}</h1>
        <label>{t.admin.key}<input type="password" value={key} onChange={(e) => setKey(e.target.value)} required autoComplete="current-password" /></label>
        {errorLine}
        <button className="primary">{t.admin.open}</button>
      </form>
    );
  }
  const tabs = (
    <div className="chips">
      {(["families", "waitlist", "catalogue", "plots", "learning"] as const).map((v) => (
        <button key={v} aria-pressed={v === tab} className={v === tab ? "primary" : ""} onClick={() => setTab(v)}>{t.admin[v]}</button>
      ))}
    </div>
  );
  if (tab === "waitlist") return <><h1>{t.admin.title}</h1>{tabs}<WaitingList admin={admin} /></>;
  if (tab === "learning") return <><h1>{t.admin.title}</h1>{tabs}<Learning admin={admin} /></>;
  if (tab === "plots") return <><h1>{t.admin.title}</h1>{tabs}<PlotReview admin={admin} /></>;
  if (tab === "catalogue") return <><h1>{t.admin.title}</h1>{tabs}<Catalogue admin={admin} families={view.families.filter((f) => f.consented).length} /></>;
  return (
    <>
      <h1>{t.admin.title}</h1>
      {tabs}
      {!view.ready.contact && <p className="error">{t.admin.noContact}</p>}
      {!view.ready.ai && <p className="muted">{t.admin.noAi}</p>}
      {errorLine}
      {link && (
        <div className="card form" role="status">
          <strong>{t.admin.linkFor(link.name)}</strong>
          <p className="muted">{t.admin.once}</p>
          <input readOnly value={link.url} aria-label={t.admin.linkFor(link.name)} onFocus={(e) => e.target.select()} />
          <p><button onClick={() => navigator.clipboard.writeText(link.url).then(() => setCopied(true), () => {})}>{copied ? t.admin.copied : t.admin.copy}</button></p>
        </div>
      )}
      {view.ready.contact && (
        <form className="card form" onSubmit={submit(async () => {
          show(name, (await admin.create(name)).link);
          setName("");
        })}>
          <label>{t.admin.name}<input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} /></label>
          <button className="primary">{t.admin.create}</button>
        </form>
      )}
      <h2>{t.admin.families} ({view.families.length})</h2>
      <ul className="editions">
        {view.families.map((f) => (
          <li key={f.id} className="card">
            <div>
              <strong>{f.name}</strong>
              <div className="muted">{new Date(f.createdAt).toLocaleDateString(locale)} · {f.consented ? t.admin.accepted : t.admin.pending}</div>
            </div>
            <div className="actions">
              <button onClick={() => window.confirm(t.admin.confirmRenew(f.name)) && run(async () => show(f.name, (await admin.renew(f.id)).link))}>{t.admin.renew}</button>
              <button className="danger" onClick={() => window.confirm(t.admin.confirmDelete(f.name)) && run(() => admin.remove(f.id))}>{t.admin.delete}</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
