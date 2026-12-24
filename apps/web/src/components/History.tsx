import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { primaryEdition, RATINGS, type Feedback, type Rating, type Work } from "@whatbook/shared";
import { api, ApiError } from "../api";
import { useI18n } from "../i18n";

export function History({ childId, works }: { childId: string; works: Work[] }) {
  const { t } = useI18n();
  const [rated, setRated] = useState<Feedback[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const load = () =>
    api.listFeedback().then((all) => setRated(all.filter((f) => f.childId === childId && f.rating)), setError);
  useEffect(() => {
    load();
  }, [childId]);

  if (error) return <p className="error" role="alert">{t.errors[error.code]}</p>;
  if (!rated.length) return null;
  return (
    <>
      <h2>{t.discover.history}</h2>
      <ul className="list">
        {rated.map((f) => {
          const work = works.find((w) => w.id === f.workId);
          if (!work) return null;
          const title = primaryEdition(work).title;
          return (
            <li key={f.workId}>
              <Link to={`/biblioteca/${work.id}`}>{title}</Link>
              <select aria-label={`${t.discover.rate} ${title}`} value={f.rating!}
                onChange={(e) => api.setFeedback(childId, f.workId, { rating: (e.target.value || null) as Rating | null }).then(load, setError)}>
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
