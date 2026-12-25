import { useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { Link } from "react-router-dom";
import { plotIn, type PlotVote, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { useI18n } from "../i18n";
import { ErrorNote } from "./ErrorNote";
import { Question } from "./Question";
import type { Describing } from "./useDescribe";

/** What the story is about, or a way of writing it. */
export function Plot({ work, ai }: { work: Work; ai: Describing }) {
  const { t, locale } = useI18n();
  const plot = plotIn(work, locale);
  return (
    <section className="card plot">
      <h2>{t.plot.title}</h2>
      {plot ? (
        <>
          <p lang={plot.language}>{plot.text}</p>
          <Judge key={plot.text} work={work} />
        </>
      ) : <p className="muted">{t.plot.none}</p>}
      {/* Also when it is the description below that failed: the same tap writes both. */}
      <ErrorNote error={ai.error} />
      {!plot && (
        <div className="actions">
          {ai.able && <button className="primary" onClick={ai.describe} disabled={ai.busy}>{ai.busy ? t.plot.writing : t.plot.write}</button>}
          {!ai.able && <Link className="button" to={`/biblioteca/${work.id}/editar`}>{t.plot.byHand}</Link>}
        </div>
      )}
    </section>
  );
}

const PROBLEMS = ["wrong", "spoils", "unclear", "down"] as const;

/** Who wrote it, and whether it is any good. A thumb down counts at once; saying why is optional. */
function Judge({ work }: { work: Work }) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const [thanked, setThanked] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const { source, vote } = work.plot!;
  if (source === "parent") return <p className="muted small">{t.plot.parent}</p>;
  const say = (next: PlotVote | null) => {
    setError(null);
    setThanked(false);
    api.votePlot(work.id, next).catch((err) => {
      setError(toApiError(err));
      setAsking(false);
      setThanked(false);
    });
  };
  const down = !!vote && vote !== "up";
  return (
    <>
      <div className="judge">
        <p className="muted small" role="status">{thanked ? t.plot.thanks : t.plot[source]}</p>
        <button className="thumb" aria-pressed={vote === "up"} aria-label={t.plot.up} title={t.plot.up} onClick={() => { say(vote === "up" ? null : "up"); setAsking(false); }}>
          <ThumbsUp size={16} aria-hidden="true" />
        </button>
        <button className="thumb" aria-pressed={down} aria-label={t.plot.down} title={t.plot.down} onClick={() => { say(down ? null : "down"); setAsking(!down); }}>
          <ThumbsDown size={16} aria-hidden="true" />
        </button>
      </div>
      {asking && (
        <Question title={t.plot.ask} cancel={t.phone.close} onCancel={() => setAsking(false)}
          options={PROBLEMS.map((p) => [p, t.plot.votes[p], () => { say(p); setAsking(false); setThanked(true); }])} />
      )}
      <ErrorNote error={error} />
    </>
  );
}
