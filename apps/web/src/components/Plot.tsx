import { Link } from "react-router-dom";
import { plotIn, primaryEdition, type Work } from "@whatbook/shared";
import { useI18n } from "../i18n";
import { ErrorNote } from "./ErrorNote";
import { ReadAloud } from "./ReadAloud";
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
          {work.plot!.source === "ai" && <p className="muted small">{t.plot.ai}</p>}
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
      <ReadAloud work={work} edition={primaryEdition(work)} />
    </section>
  );
}
