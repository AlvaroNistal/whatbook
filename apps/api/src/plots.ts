import { parsePlot, PLOT_PROBLEMS, ValidationError, type Plot, type PlotProblem } from "@whatbook/shared";
import type { Database } from "./db.js";
import { object, type Ask } from "./openai.js";
import { changed } from "./shared.js";

type Counts = Record<PlotProblem, number>;
export interface JudgedPlot {
  /** Its own words identify it: the same in every family that has it. */
  was: string;
  title: string;
  author: string | null;
  plot: Plot;
  reports: Counts;
}
export interface PlotReport {
  /** Those that somebody has reported, the most reported first. */
  flagged: JudgedPlot[];
  totals: Record<"estimate" | "ai", Counts>;
  fixed: number;
  canDraft: boolean;
}

/** The words that identify a plot, in SQL and here. */
const keyOf = (column: string) => `coalesce(${column} ->> 'es', ${column} ->> 'en')`;
const key = (p: Plot) => (p.es ?? p.en)!;
const none = (): Counts => Object.fromEntries(PLOT_PROBLEMS.map((v) => [v, 0])) as Counts;
const total = (c: Counts) => PLOT_PROBLEMS.reduce((sum, p) => sum + c[p], 0);

const EXPLAINED: Partial<Record<PlotProblem, string>> = {
  wrong: "it says something that does not happen in the book",
  spoils: "it gives away the ending",
  unclear: "it is hard to follow",
};
const INSTRUCTIONS = `Families found fault with the summary of a published children's book (ages 2 to 8). Write a better one.
Set "known" to true only if you recognise this exact book and remember its content; otherwise false, and the rest is ignored.
Two short sentences in your own words, for a parent deciding whether to read it: first in natural Spanish from Spain ("es"), then in English ("en").
Tell only what you are sure happens; leave out anything you doubt, even if the old summary says it. Do not give away the ending and do not praise the book.`;
const SCHEMA = object({ known: { type: "boolean" }, es: { type: "string" }, en: { type: "string" } });

/** Learns from the mistakes families report in the plots, and corrects them for everyone. */
export function createPlots(db: Database, ask?: Ask) {
  const store = {
    /** Only totals, and never a plot that a family wrote itself. */
    async report(): Promise<PlotReport> {
      const [judged, fixes] = await db.batch<{ was: string; plot: string; problem: PlotProblem; n: number; title: string; author: string | null } & { reports: string }>([
        db.prepare(
          `SELECT ${keyOf("w.plot")} AS was, w.plot, w.plot ->> 'problem' AS problem, count(*) AS n, w.author,
             (SELECT title FROM editions e WHERE e.work_id = w.id ORDER BY language DESC, title LIMIT 1) AS title
           FROM works w WHERE w.plot ->> 'problem' IS NOT NULL AND w.plot ->> 'source' <> 'parent' GROUP BY was, problem`,
        ),
        db.prepare("SELECT plot, reports FROM plot_fixes"),
      ]);
      const plots = new Map<string, JudgedPlot>();
      const totals = { estimate: none(), ai: none() };
      for (const r of judged.results) {
        const { problem: _problem, ...plot } = JSON.parse(r.plot) as Plot;
        const p = plots.get(r.was) ?? { was: r.was, title: r.title, author: r.author, plot, reports: none() };
        p.reports[r.problem] += r.n;
        plots.set(r.was, p);
        totals[plot.source as "estimate" | "ai"][r.problem] += r.n;
      }
      // What was said about plots since corrected still tells how good our writing is.
      for (const r of fixes.results) {
        const { source, ...reports } = JSON.parse(r.reports) as Counts & { source: "estimate" | "ai" };
        for (const v of PLOT_PROBLEMS) totals[source][v] += reports[v];
      }
      const flagged = [...plots.values()].sort((a, b) => total(b.reports) - total(a.reports));
      return { flagged, totals, fixed: fixes.results.length, canDraft: !!ask };
    },

    async find(was: string): Promise<JudgedPlot> {
      const found = (await store.report()).flagged.find((p) => p.was === was);
      if (!found) throw new ValidationError("notFound");
      return found;
    },

    /** Another version, for a person to check. Nothing changes until it is saved. */
    async draft(was: string): Promise<Pick<Plot, "es" | "en">> {
      const { title, author, plot, reports } = await store.find(was);
      if (!ask) throw new ValidationError("aiOff");
      const answer = await ask({
        name: "book_plot", instructions: INSTRUCTIONS, schema: SCHEMA, maxOutputTokens: 2000,
        input: JSON.stringify({
          title, author, oldSummary: { es: plot.es, en: plot.en },
          problems: Object.entries(EXPLAINED).filter(([v]) => reports[v as PlotProblem]).map(([, text]) => text),
        }),
      }, null);
      const better = answer.known ? parsePlot({ es: answer.es, en: answer.en }) : null;
      if (!better) throw new ValidationError("aiUnknown");
      return { es: better.es, en: better.en };
    },

    /** Replaces a plot wherever it is, except where a family wrote its own. */
    async fix(was: string, better: Plot): Promise<void> {
      const { reports, plot: old } = await store.find(was);
      const plot = JSON.stringify({ es: better.es, en: better.en, source: "estimate" });
      if (key(better) === was && better.en === old.en) throw new ValidationError("invalid", "plot");
      await db.batch([
        db.prepare("INSERT OR REPLACE INTO plot_fixes (was, plot, reports, at) VALUES (?, ?, ?, ?)")
          .bind(was, plot, JSON.stringify({ ...reports, source: old.source }), new Date().toISOString()),
        // A second correction also replaces the first one.
        db.prepare(`UPDATE plot_fixes SET plot = ? WHERE ${keyOf("plot")} = ?`).bind(plot, was),
        db.prepare(`UPDATE works SET plot = ? WHERE ${keyOf("plot")} = ? AND plot ->> 'source' <> 'parent'`).bind(plot, was),
        db.prepare(`UPDATE ai_books SET plot = ? WHERE ${keyOf("plot")} = ?`).bind(plot, was),
        db.prepare("UPDATE catalogue SET data = json_set(data, '$.plot', json(?)) WHERE coalesce(data ->> '$.plot.es', data ->> '$.plot.en') = ?").bind(plot, was),
        changed(db),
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
