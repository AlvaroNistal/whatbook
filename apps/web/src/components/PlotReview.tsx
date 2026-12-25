import { useEffect, useState } from "react";
import { LANGUAGES } from "@whatbook/shared";
import { toApiError } from "@whatbook/shared/src/client";
import { adminApi, ApiError, type PlotReport } from "../api";
import { useI18n } from "../i18n";
import { ErrorNote } from "./ErrorNote";
import { FormCard } from "./Forms";

type Admin = ReturnType<typeof adminApi>;
type Judged = PlotReport["flagged"][number];
const PROBLEMS = ["wrong", "spoils", "unclear", "down"] as const;
const bad = (v: Judged["votes"]) => PROBLEMS.reduce((sum, p) => sum + v[p], 0);

/** Where a person sees which plots families find wrong, and corrects them for everyone. */
export function PlotReview({ admin }: { admin: Admin }) {
  const { t } = useI18n();
  const [report, setReport] = useState<PlotReport | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => {
    admin.plots().then(setReport, (err) => setError(toApiError(err)));
    // The key does not change while this is open.
  }, []);
  if (!report) return error ? <ErrorNote error={error} /> : <p className="muted">{t.loading}</p>;
  return (
    <>
      <p className="muted">{t.plots.intro}</p>
      <ul>
        {(["estimate", "ai"] as const).map((s) => <li key={s}>{t.plots.sources[s]}: {t.plots.score(report.totals[s].up, bad(report.totals[s]))}</li>)}
        <li>{t.plots.fixed(report.fixed)}</li>
      </ul>
      {!report.flagged.length && <p>{t.plots.none}</p>}
      <ul className="editions">
        {report.flagged.map((p) => (editing === p.was ? (
          <li key={p.was}><Correct judged={p} admin={admin} canDraft={report.canDraft} onCancel={() => setEditing(null)} onDone={(r) => { setReport(r); setEditing(null); }} /></li>
        ) : (
          <li key={p.was} className="card">
            <div>
              <strong>{p.title}</strong>
              <p className="muted">{[p.author, t.plots.score(p.votes.up, bad(p.votes))].filter(Boolean).join(" · ")}</p>
              {LANGUAGES.map((l) => <p key={l} lang={l}>{p.plot[l]}</p>)}
              <p className="tags">{PROBLEMS.filter((v) => p.votes[v]).map((v) => <span key={v}>{t.plot.votes[v]}: {p.votes[v]}</span>)}</p>
              <button onClick={() => setEditing(p.was)}>{t.plots.fix}</button>
            </div>
          </li>
        )))}
      </ul>
    </>
  );
}

function Correct({ judged, admin, canDraft, onCancel, onDone }: { judged: Judged; admin: Admin; canDraft: boolean; onCancel: () => void; onDone: (r: PlotReport) => void }) {
  const { t } = useI18n();
  const [plot, setPlot] = useState({ es: judged.plot.es ?? "", en: judged.plot.en ?? "" });
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const draft = () => {
    setError(null);
    setDrafting(true);
    admin.draftPlot(judged.was).then((d) => setPlot({ es: d.es ?? "", en: d.en ?? "" }), (err) => setError(toApiError(err))).finally(() => setDrafting(false));
  };
  return (
    <FormCard heading={judged.title} onCancel={onCancel} onSubmit={async () => onDone(await admin.fixPlot(judged.was, plot))}>
      {canDraft && <p><button type="button" disabled={drafting} onClick={draft}>{drafting ? t.plots.drafting : t.plots.draft}</button></p>}
      <ErrorNote error={error} />
      {LANGUAGES.map((l) => (
        <label key={l}>{t.bookLanguage[l]}
          <textarea name={`plot-${l}`} lang={l} rows={4} maxLength={1000} required value={plot[l]} onChange={(e) => setPlot({ ...plot, [l]: e.target.value })} />
        </label>
      ))}
      <p className="muted">{t.plots.note}</p>
    </FormCard>
  );
}
