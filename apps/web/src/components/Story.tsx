import { Link } from "react-router-dom";
import { plotIn, primaryEdition, type Work } from "@whatbook/shared";
import { aiNote, dnaSentence } from "@whatbook/shared/src/phrases";
import { useI18n } from "../i18n";
import { Pills } from "./Choices";
import { ErrorNote } from "./ErrorNote";
import { ReadAloud } from "./ReadAloud";
import { Traits } from "./Traits";
import type { Describing } from "./useDescribe";

/** What the story is about and what stands out in it, or a way of filling that in. */
export function Story({ work, ai }: { work: Work; ai: Describing }) {
  const { t, locale } = useI18n();
  const { dna } = work;
  const plot = plotIn(work, locale);
  const note = aiNote(work, t);
  const [editWork, editDna] = ["editar", "adn"].map((part) => `/biblioteca/${work.id}/${part}`);
  const readAloud = <ReadAloud work={work} edition={primaryEdition(work)} />;
  return (
    <section className="card about">
      <h2>{t.plot.title}</h2>
      {plot && <p lang={plot.language}>{plot.text}</p>}
      {/* The summary already says this, and better. */}
      {!plot && dna && <p>{dnaSentence(dna, t, locale)}</p>}
      {!plot && <p className="muted">{t.plot.none}</p>}
      {dna ? (
        <Traits dna={dna} beside={readAloud}>
          <Pills items={[t.genres[dna.genre], t.formats[dna.format], ...dna.topics.map((v) => t.topics[v]), ...dna.themes.map((v) => t.themes[v])]} />
          {dna.source !== "ai" && <p className="muted small">{t.dna[dna.source]}</p>}
          <Link className="button" to={editDna}>{t.dna.edit}</Link>
        </Traits>
      ) : readAloud}
      {note && <p className="muted small">{note}</p>}
      <ErrorNote error={ai.error} />
      {(!plot || !dna) && (
        <div className="actions">
          {/* One tap fills in whatever is missing. */}
          {ai.able && <button className="primary" onClick={ai.describe} disabled={ai.busy}>{ai.busy ? t.plot.writing : plot ? t.dna.describe : t.plot.write}</button>}
          {!ai.able && !plot && <Link className="button" to={editWork}>{t.plot.byHand}</Link>}
          {!ai.able && !dna && <Link className="button" to={editDna}>{t.dna.add}</Link>}
        </div>
      )}
    </section>
  );
}
