import { useState } from "react";
import { Link } from "react-router-dom";
import { primaryEdition, RATINGS, type Feedback, type Rating, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { useI18n } from "../i18n";
import { ErrorNote } from "./ErrorNote";

export function History({ childId, works, feedback }: { childId: string; works: Work[]; feedback: Feedback[] }) {
  const { t } = useI18n();
  const [error, setError] = useState<ApiError | null>(null);
  const rated = feedback.filter((f) => f.childId === childId && f.rating);
  if (!rated.length) return error && <ErrorNote error={error} />;
  return (
    <>
      <h2>{t.discover.history}</h2>
      <ErrorNote error={error} />
      <ul className="list">
        {rated.map((f) => {
          const id = f.workId;
          const { title } = primaryEdition(works.find((w) => w.id === id)!);
          return (
            <li key={id}>
              <Link to={`/biblioteca/${id}`}>{title}</Link>
              <select aria-label={`${t.discover.rate} ${title}`} value={f.rating!} onChange={(e) => {
                setError(null);
                api.setFeedback(childId, id, { rating: (e.target.value || null) as Rating | null }).catch((err) => setError(toApiError(err)));
              }}>
                {RATINGS.map((r) => <option key={r} value={r}>{t.ratings[r]}</option>)}
                <option value="">{t.discover.noRating}</option>
              </select>
            </li>
          );
        })}
      </ul>
    </>
  );
}
