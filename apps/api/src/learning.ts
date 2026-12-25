import type { Reason } from "@whatbook/shared";
import type { Database } from "./db.js";

/** Books offered, and how many ended in a yes (wanted, liked) or a no (discarded, disliked). The rest had no clear answer. */
interface Outcome { offered: number; yes: number; no: number }
export interface LearningReport {
  /** By the Monday of each week, latest first. */
  weeks: ({ week: string } & Outcome)[];
  /** By why we offered it. A book with two reasons counts in both. */
  reasons: ({ kind: Reason["kind"] } & Outcome)[];
}

/** Whether the daily books are getting better, in totals for all families. */
export function createLearning(db: Database) {
  return {
    async report(): Promise<LearningReport> {
      // A book offered on several days counts once, on the last: that is when it was answered, if it was.
      const { results } = await db.prepare(
        `SELECT date(o.day, 'weekday 0', '-6 days') AS week, o.reasons,
           coalesce(f.rating IN ('loved', 'liked') OR (f.saved = 1 AND f.rating IS NULL AND f.dismissed = 0), 0) AS yes,
           coalesce(f.rating = 'notForUs' OR (f.dismissed = 1 AND f.rating IS NULL), 0) AS no
         FROM (SELECT child_id, work_id, max(day) AS day, reasons FROM offers GROUP BY child_id, work_id) o
         LEFT JOIN feedback f ON f.child_id = o.child_id AND f.work_id = o.work_id
         ORDER BY week DESC`,
      ).all<{ week: string; reasons: string; yes: number; no: number }>();
      const weeks = new Map<string, Outcome>();
      const reasons = new Map<Reason["kind"], Outcome>();
      const count = <K>(totals: Map<K, Outcome>, key: K, r: { yes: number; no: number }) => {
        const t = totals.get(key) ?? { offered: 0, yes: 0, no: 0 };
        totals.set(key, { offered: t.offered + 1, yes: t.yes + r.yes, no: t.no + r.no });
      };
      for (const r of results) {
        count(weeks, r.week, r);
        for (const kind of JSON.parse(r.reasons) as Reason["kind"][]) count(reasons, kind, r);
      }
      return {
        weeks: [...weeks].map(([week, o]) => ({ week, ...o })),
        reasons: [...reasons].map(([kind, o]) => ({ kind, ...o })).sort((a, b) => b.offered - a.offered),
      };
    },
  };
}
export type Learning = ReturnType<typeof createLearning>;
