import { useEffect, useState } from "react";
import { toApiError } from "@whatbook/shared/src/client";
import { adminApi, type ApiError, type LearningReport } from "../api";
import { useI18n } from "../i18n";
import { ErrorNote } from "./ErrorNote";

/** Whether the daily books are getting better, for whoever runs Cuentiboo. */
export function Learning({ admin }: { admin: ReturnType<typeof adminApi> }) {
  const { t, locale } = useI18n();
  const [report, setReport] = useState<LearningReport | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => {
    admin.learning().then(setReport, (err) => setError(toApiError(err)));
    // The key does not change while this is open.
  }, []);
  if (!report) return error ? <ErrorNote error={error} /> : <p className="muted">{t.loading}</p>;
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const table = (caption: string, rows: { name: string; offered: number; yes: number; no: number }[]) => (
    <table className="results">
      <caption>{caption}</caption>
      <thead><tr><td />{t.learning.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.name}><th scope="row">{r.name}</th><td>{r.offered}</td><td>{r.yes}</td><td>{r.no}</td></tr>)}</tbody>
    </table>
  );
  return (
    <>
      <p className="muted">{t.learning.intro}</p>
      {!report.weeks.length ? <p>{t.learning.none}</p> : (
        <>
          {table(t.learning.weeks, report.weeks.map((w) => ({ ...w, name: t.learning.week(day.format(new Date(w.week))) })))}
          {table(t.learning.why, report.reasons.map((r) => ({ ...r, name: t.learning.kinds[r.kind] })))}
        </>
      )}
    </>
  );
}
