import { parsePlot, PLOT_VOTES, ValidationError, type Plot, type PlotVote } from "@whatbook/shared";
import type { Database } from "./db.js";
import { object, type Ask } from "./openai.js";

type Votes = Record<PlotVote, number>;
export interface JudgedPlot {
  /** Its own words identify it: the same in every family that has it. */
  was: string;
  title: string;
  author: string | null;
  plot: Plot;
  votes: Votes;
}
export interface PlotReport {
  /** Those that somebody finds wrong, the worst first. */
  flagged: JudgedPlot[];
  totals: Record<"estimate" | "ai", Votes>;
  fixed: number;
  canDraft: boolean;
}

/** The words that identify a plot, in SQL and here. */
const keyOf = (column: string) => `coalesce(${column} ->> 'es', ${column} ->> 'en')`;
const key = (p: Plot) => (p.es ?? p.en)!;
const none = (): Votes => Object.fromEntries(PLOT_VOTES.map((v) => [v, 0])) as Votes;
const bad = (v: Votes) => v.down + v.wrong + v.spoils + v.unclear;

const PROBLEMS: Partial<Record<PlotVote, string>> = {
  wrong: "it says something that does not happen in the book",
  spoils: "it gives away the ending",
  unclear: "it is hard to follow",
};
const INSTRUCTIONS = `Families found fault with the summary of a published children's book (ages 2 to 8). Write a better one.
Set "known" to true only if you recognise this exact book and remember its content; otherwise false, and the rest is ignored.
Two short sentences in your own words, for a parent deciding whether to read it: first in natural Spanish from Spain ("es"), then in English ("en").
Tell only what you are sure happens; leave out anything you doubt, even if the old summary says it. Do not give away the ending and do not praise the book.`;
const SCHEMA = object({ known: { type: "boolean" }, es: { type: "string" }, en: { type: "string" } });

/** Learns from what families say about the plots, and corrects them for everyone. */
export function createPlots(db: Database, ask?: Ask) {
  const store = {
    /** Only totals, and never a plot that a family wrote itself. */
    async report(): Promise<PlotReport> {
      const [judged, fixes] = await db.batch<{ was: string; plot: string; vote: PlotVote; n: number; title: string; author: string | null } & { votes: string }>([
        db.prepare(
          `SELECT ${keyOf("w.plot")} AS was, w.plot, w.plot ->> 'vote' AS vote, count(*) AS n, w.author,
             (SELECT title FROM editions e WHERE e.work_id = w.id ORDER BY language DESC, title LIMIT 1) AS title
           FROM works w WHERE w.plot ->> 'vote' IS NOT NULL AND w.plot ->> 'source' <> 'parent' GROUP BY was, vote`,
        ),
        db.prepare("SELECT plot, votes FROM plot_fixes"),
      ]);
      const plots = new Map<string, JudgedPlot>();
      const totals = { estimate: none(), ai: none() };
      for (const r of judged.results) {
        const { vote: _vote, ...plot } = JSON.parse(r.plot) as Plot;
        const p = plots.get(r.was) ?? { was: r.was, title: r.title, author: r.author, plot, votes: none() };
        p.votes[r.vote] += r.n;
        plots.set(r.was, p);
        totals[plot.source as "estimate" | "ai"][r.vote] += r.n;
      }
      // What was said about plots since corrected still tells how good our writing is.
      for (const r of fixes.results) {
        const { source, ...votes } = JSON.parse(r.votes) as Votes & { source: "estimate" | "ai" };
        for (const v of PLOT_VOTES) totals[source][v] += votes[v];
      }
      const flagged = [...plots.values()].filter((p) => bad(p.votes)).sort((a, b) => bad(b.votes) - b.votes.up - (bad(a.votes) - a.votes.up));
      return { flagged, totals, fixed: fixes.results.length, canDraft: !!ask };
    },

    async find(was: string): Promise<JudgedPlot> {
      const found = (await store.report()).flagged.find((p) => p.was === was);
      if (!found) throw new ValidationError("notFound");
      return found;
    },

    /** Another version, for a person to check. Nothing changes until it is saved. */
    async draft(was: string): Promise<Pick<Plot, "es" | "en">> {
      const { title, author, plot, votes } = await store.find(was);
      if (!ask) throw new ValidationError("aiOff");
      const answer = await ask({
        name: "book_plot", instructions: INSTRUCTIONS, schema: SCHEMA, maxOutputTokens: 2000,
        input: JSON.stringify({
          title, author, oldSummary: { es: plot.es, en: plot.en },
          problems: Object.entries(PROBLEMS).filter(([v]) => votes[v as PlotVote]).map(([, text]) => text),
        }),
      }, null);
      const better = answer.known ? parsePlot({ es: answer.es, en: answer.en }) : null;
      if (!better) throw new ValidationError("aiUnknown");
      return { es: better.es, en: better.en };
    },

    /** Replaces a plot wherever it is, except where a family wrote its own. */
    async fix(was: string, better: Plot): Promise<void> {
      const { votes, plot: old } = await store.find(was);
      const plot = JSON.stringify({ es: better.es, en: better.en, source: "estimate" });
      if (key(better) === was && better.en === old.en) throw new ValidationError("invalid", "plot");
      await db.batch([
        db.prepare("INSERT OR REPLACE INTO plot_fixes (was, plot, votes, at) VALUES (?, ?, ?, ?)")
          .bind(was, plot, JSON.stringify({ ...votes, source: old.source }), new Date().toISOString()),
        // A second correction also replaces the first one.
        db.prepare(`UPDATE plot_fixes SET plot = ? WHERE ${keyOf("plot")} = ?`).bind(plot, was),
        db.prepare(`UPDATE works SET plot = ? WHERE ${keyOf("plot")} = ? AND plot ->> 'source' <> 'parent'`).bind(plot, was),
        db.prepare(`UPDATE ai_books SET plot = ? WHERE ${keyOf("plot")} = ?`).bind(plot, was),
        db.prepare("UPDATE catalogue SET data = json_set(data, '$.plot', json(?)) WHERE coalesce(data ->> '$.plot.es', data ->> '$.plot.en') = ?").bind(plot, was),
      ]);
    },

    /** The books a new family starts with come with the app, so they need the corrections made since. */
    async correct(familyId: string): Promise<void> {
      await db.prepare(
        `UPDATE works SET plot = f.plot FROM plot_fixes f WHERE works.family_id = ? AND ${keyOf("works.plot")} = f.was AND works.plot ->> 'source' <> 'parent'`,
      ).bind(familyId).run();
    },
  };
  return store;
}
export type Plots = ReturnType<typeof createPlots>;
