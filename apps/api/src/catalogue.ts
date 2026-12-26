import type { BookDna, Plot } from "@whatbook/shared";
import { BOOKS } from "./books.js";
import type { Database } from "./db.js";
import { changed } from "./shared.js";
import type { NewWork } from "./works.js";

export const STATUSES = ["pending", "approved", "rejected"] as const;
export type CatalogueStatus = (typeof STATUSES)[number];
export type CatalogueBook = NewWork & { id: string; status: CatalogueStatus };

type Row = { id: string; data: string; status: CatalogueStatus; seq: number | null };
const toBook = (r: Row): CatalogueBook => ({ ...(JSON.parse(r.data) as NewWork), id: r.id, status: r.status });

/** The list of books shared by every family. A person approves each one before any family sees it. */
export function createCatalogue(db: Database, proposals = BOOKS) {
  const store = {
    /** Every book in the order it was proposed, including any new proposals that came with this version of the app. */
    async list(): Promise<CatalogueBook[]> {
      const select = db.prepare("SELECT * FROM catalogue ORDER BY rowid");
      const { results } = await select.all<Row>();
      const there = new Set(results.map((r) => r.id));
      const added = proposals.filter((b) => !there.has(b.id));
      if (!added.length) return results.map(toBook);
      const [, all] = await db.batch<Row>([
        // One already there keeps its decision and its corrections.
        db.prepare("INSERT INTO catalogue (id, data) SELECT value ->> 0, value ->> 1 FROM json_each(?) WHERE true ON CONFLICT (id) DO NOTHING")
          .bind(JSON.stringify(added.map((b) => [b.id, JSON.stringify(b.work)]))),
        select,
      ]);
      return all.results.map(toBook);
    },

    async get(id: string): Promise<CatalogueBook | null> {
      const row = await db.prepare("SELECT * FROM catalogue WHERE id = ?").bind(id).first<Row>();
      return row && toBook(row);
    },

    /** Null if there is no such book. */
    async decide(id: string, status: CatalogueStatus): Promise<CatalogueBook | null> {
      const statements = [
        db.prepare(
          `UPDATE catalogue SET status = ?1, seq = CASE WHEN ?1 = 'approved' THEN (SELECT coalesce(max(seq), 0) + 1 FROM catalogue) ELSE seq END
           WHERE id = ?2 AND status <> ?1`,
        ).bind(status, id),
      ];
      if (status !== "approved") {
        // Families that have done something with it keep it; from the rest it goes.
        statements.push(db.prepare(
          `DELETE FROM works WHERE catalogue_id = ? AND notes IS NULL AND coalesce(dna ->> 'source', '') <> 'parent' AND coalesce(plot ->> 'source', '') <> 'parent'
             AND NOT EXISTS (SELECT 1 FROM feedback f WHERE f.work_id = works.id)
             AND NOT EXISTS (SELECT 1 FROM editions e WHERE e.work_id = works.id AND e.owned = 1)
             AND NOT EXISTS (SELECT 1 FROM children c WHERE c.family_id = works.family_id AND instr(c.data, works.id) > 0)`,
        ).bind(id));
      }
      await db.batch([...statements, changed(db)]);
      return store.get(id);
    },

    /** Approves those that are still waiting, in the order given. Returns their ids. */
    async approveAll(ids: string[]): Promise<string[]> {
      const [{ results }] = await db.batch<{ id: string }>([db.prepare(
        `UPDATE catalogue SET status = 'approved', seq = n.seq
         FROM (SELECT value AS id, min(key) + 1 + (SELECT coalesce(max(seq), 0) FROM catalogue) AS seq FROM json_each(?) GROUP BY value) n
         WHERE catalogue.id = n.id AND status = 'pending' RETURNING catalogue.id`,
      ).bind(JSON.stringify(ids)), changed(db)]);
      return results.map((r) => r.id);
    },

    /**
     * Corrects the ages, plot and description, before or after approving. Families see it at once, also those with a row
     * of their own for the book, unless they have written their own version.
     */
    async correct(id: string, change: { ageMin: number | null; ageMax: number | null; dna: BookDna; plot: Plot | null }): Promise<CatalogueBook | null> {
      const book = await store.get(id);
      if (!book) return null;
      const { id: _id, status: _status, ...work } = book;
      await db.batch([
        db.prepare("UPDATE catalogue SET data = ? WHERE id = ?").bind(JSON.stringify({ ...work, ...change }), id),
        // A report about the words stays while the words do.
        db.prepare(
          `UPDATE works SET age_min = ?1, age_max = ?2, dna = ?3,
             plot = CASE WHEN plot ->> 'es' IS ?4 ->> 'es' AND plot ->> 'en' IS ?4 ->> 'en' THEN plot ELSE ?4 END
           WHERE catalogue_id = ?5 AND edited = 0`,
        ).bind(change.ageMin, change.ageMax, JSON.stringify(change.dna), change.plot && JSON.stringify(change.plot), id),
        changed(db),
      ]);
      return store.get(id);
    },
  };
  return store;
}
export type Catalogue = ReturnType<typeof createCatalogue>;
