import { titleWords, words, type BookDna, type Plot } from "@whatbook/shared";
import { hash } from "./accounts.js";
import { BOOKS } from "./books.js";
import type { Database } from "./db.js";
import type { NewWork, WorkStore } from "./works.js";

export const STATUSES = ["pending", "approved", "rejected"] as const;
export type CatalogueStatus = (typeof STATUSES)[number];
export type CatalogueBook = NewWork & { id: string; status: CatalogueStatus };

/** Books given to a family per request. */
const DELIVERY = 60;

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
      await db.batch(statements);
      return store.get(id);
    },

    /** Approves those that are still waiting, in the order given. Returns their ids. */
    async approveAll(ids: string[]): Promise<string[]> {
      const { results } = await db.prepare(
        `UPDATE catalogue SET status = 'approved', seq = n.seq
         FROM (SELECT value AS id, min(key) + 1 + (SELECT coalesce(max(seq), 0) FROM catalogue) AS seq FROM json_each(?) GROUP BY value) n
         WHERE catalogue.id = n.id AND status = 'pending' RETURNING catalogue.id`,
      ).bind(JSON.stringify(ids)).all<{ id: string }>();
      return results.map((r) => r.id);
    },

    /** Corrects the ages, plot and description before approving. Null if it is already approved: families have their copy. */
    async correct(id: string, change: { ageMin: number | null; ageMax: number | null; dna: BookDna; plot: Plot | null }): Promise<CatalogueBook | null> {
      const book = await store.get(id);
      if (!book) return null;
      const { id: _id, status: _status, ...work } = book;
      const { meta } = await db.prepare("UPDATE catalogue SET data = ? WHERE id = ? AND status <> 'approved'")
        .bind(JSON.stringify({ ...work, ...change }), id).run();
      return meta.changes ? store.get(id) : null;
    },

    /**
     * Gives a family the next approved books it has not received, except those it already has. Only some each time, because the
     * free plan allows little work per request: the rest come with its next requests. If it stops halfway, the same ones are tried again.
     */
    async deliver(familyId: string, works: WorkStore): Promise<void> {
      const [next, mine] = await db.batch<Row & { title: string; author: string | null }>([
        db.prepare("SELECT c.* FROM catalogue c WHERE c.seq > (SELECT catalogue_seen FROM families WHERE id = ?) ORDER BY c.seq LIMIT ?").bind(familyId, DELIVERY),
        db.prepare("SELECT e.title, w.author FROM works w JOIN editions e ON e.work_id = w.id WHERE w.family_id = ?").bind(familyId),
      ]);
      const { results } = next;
      if (!results.length) return;
      // Exact titles only: comparing every pair more loosely takes longer than the free plan allows.
      const authors = new Map<string, string[]>();
      for (const e of mine.results) {
        const title = titleWords(e.title);
        authors.set(title, [...(authors.get(title) ?? []), words(e.author ?? "")]);
      }
      const has = (title: string, author: string | null) =>
        authors.get(titleWords(title))?.some((a) => !a || !author || words(author).split(" ").some((w) => w.length > 2 && a.split(" ").includes(w)));
      const fresh = results.filter((r) => r.status === "approved").map(toBook)
        .filter((b) => !b.editions.some((e) => has(e.title, b.author)));
      // The same id every time, so that two requests at once give each book only once.
      const ids = await Promise.all(fresh.map(async (b) => (await hash(`${familyId} ${b.id}`)).slice(0, 32)));
      if (fresh.length) await works.addAll(fresh.map((b) => ({ ...b, catalogueId: b.id })), ids, true);
      await db.prepare("UPDATE families SET catalogue_seen = max(catalogue_seen, ?) WHERE id = ?").bind(results.at(-1)!.seq, familyId).run();
    },
  };
  return store;
}
export type Catalogue = ReturnType<typeof createCatalogue>;
