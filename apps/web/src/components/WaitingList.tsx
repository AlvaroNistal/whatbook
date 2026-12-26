import { useEffect, useState } from "react";
import { toApiError } from "@whatbook/shared/src/client";
import { adminApi, type ApiError, type Waiting } from "../api";
import { useI18n } from "../i18n";
import { ErrorNote } from "./ErrorNote";

/** Who is waiting for Cuentiboo to open: to write to them, and to take off whoever asks. */
export function WaitingList({ admin }: { admin: ReturnType<typeof adminApi> }) {
  const { t, locale } = useI18n();
  const [people, setPeople] = useState<Waiting[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const load = () => admin.waitlist().then((list) => { setPeople(list); setError(null); }, (err) => setError(toApiError(err)));
  useEffect(() => { load(); }, []);

  if (!people) return error ? <ErrorNote error={error} /> : <p className="muted">{t.loading}</p>;
  return (
    <>
      <div className="page-head">
        <h2>{t.admin.waitlist} ({people.length})</h2>
        {people.length > 0 && <button onClick={() => navigator.clipboard.writeText(people.map((p) => p.email).join("\n")).then(() => setCopied(true), () => {})}>{copied ? t.admin.copied : t.admin.copyEmails}</button>}
      </div>
      <ErrorNote error={error} />
      {people.length === 0 && <p className="muted">{t.admin.waitlistEmpty}</p>}
      <ul className="editions">
        {people.map((p) => (
          <li key={p.email} className="card">
            <div>
              <strong>{p.email}</strong>
              <div className="muted">{new Date(p.joinedAt).toLocaleDateString(locale)} · {t.bookLanguage[p.language]}</div>
            </div>
            <button className="danger" onClick={() => window.confirm(t.admin.confirmOff(p.email)) && admin.leaveWaitlist(p.email).then(load, (err) => setError(toApiError(err)))}>{t.admin.delete}</button>
          </li>
        ))}
      </ul>
    </>
  );
}
