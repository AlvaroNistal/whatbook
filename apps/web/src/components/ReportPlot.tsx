import { useState } from "react";
import { PLOT_PROBLEMS, type PlotProblem, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { useI18n } from "../i18n";
import { ErrorNote } from "./ErrorNote";
import { Question } from "./Question";

/** Tells us that a summary we wrote is wrong, for when a parent would rather not rewrite it. */
export function ReportPlot({ work }: { work: Work }) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  if (!work.plot || work.plot.source === "parent") return null;
  const report = (problem: PlotProblem | null) => {
    setError(null);
    setAsking(false);
    api.reportPlot(work.id, problem).catch((err) => setError(toApiError(err)));
  };
  return (
    <div className="report">
      {asking && (
        <Question title={t.plot.ask} cancel={t.phone.close} onCancel={() => setAsking(false)}
          options={PLOT_PROBLEMS.map((p) => [p, t.plot.problems[p], () => report(p)])} />
      )}
      {work.plot.problem ? (
        <p className="muted small"><span role="status">{t.plot.thanks}</span> <button type="button" className="quiet" onClick={() => report(null)}>{t.plot.withdraw}</button></p>
      ) : <button type="button" className="quiet" onClick={() => setAsking(true)}>{t.plot.report}</button>}
      <ErrorNote error={error} />
    </div>
  );
}
