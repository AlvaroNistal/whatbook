import { primaryEdition, searchWorks, type Edition, type EditionInput, type NewWorkInput, type PlotProblem, type Work, type WorkInput } from "@whatbook/shared";
import type { Database } from "./db.js";

type Row = Record<string, string | number | null>;
/** A work with all its editions, as added in bulk. */
export type NewWork = WorkInput & { editions: EditionInput[]; catalogueId?: string };

const toEdition = (r: Row): Edition => ({
  id: r.id as string,
  workId: r.work_id as string,
  title: r.title as string,
  language: r.language as Edition["language"],
  publisher: r.publisher as string | null,
  translator: r.translator as string | null,
  isbn: r.isbn as string | null,
  coverUrl: r.cover_url as string | null,
  owned: r.owned === 1,
});

const toWork = (r: Row, editions: Edition[]): Work => ({
  id: r.id as string,
  author: r.author as string | null,
  illustrator: r.illustrator as string | null,
  originalLanguage: r.original_language as Work["originalLanguage"],
  ageMin: r.age_min as number | null,
  ageMax: r.age_max as number | null,
  notes: r.notes as string | null,
  dna: r.dna ? JSON.parse(r.dna as string) : null,
  plot: r.plot ? JSON.parse(r.plot as string) : null,
  editions,
});

/** One family's books. Every statement names the family, so an id from another family never matches. */
export function createWorkStore(db: Database, familyId: string) {
  const workValues = (w: WorkInput) => [w.author, w.illustrator, w.originalLanguage, w.ageMin, w.ageMax, w.notes, w.dna && JSON.stringify(w.dna), w.plot && JSON.stringify(w.plot)];
  const editionValues = (e: EditionInput) => [e.title, e.language, e.publisher, e.translator, e.isbn, e.coverUrl, e.owned ? 1 : 0];
  const MINE = "work_id IN (SELECT id FROM works WHERE family_id = ?)";

  const store = {
    /** Matches any edition's title or ISBN, or the work's author or illustrator. */
    async list(query?: string): Promise<Work[]> {
      const [works, editions] = await db.batch<Row>([
        db.prepare("SELECT * FROM works WHERE family_id = ?").bind(familyId),
        db.prepare("SELECT e.* FROM works w JOIN editions e ON e.work_id = w.id WHERE w.family_id = ? ORDER BY e.language DESC, e.title").bind(familyId),
      ]);
      const byWork = new Map<string, Edition[]>();
      for (const e of editions.results.map(toEdition)) {
        const list = byWork.get(e.workId);
        if (list) list.push(e);
        else byWork.set(e.workId, [e]);
      }
      const all = works.results.filter((r) => byWork.has(r.id as string)).map((r) => toWork(r, byWork.get(r.id as string)!));
      const { compare } = new Intl.Collator("es");
      return searchWorks(all, query ?? "").sort((a, b) => compare(primaryEdition(a).title, primaryEdition(b).title));
    },

    async get(id: string): Promise<Work | null> {
      const [works, editions] = await db.batch<Row>([
        db.prepare("SELECT * FROM works WHERE id = ? AND family_id = ?").bind(id, familyId),
        db.prepare(`SELECT * FROM editions WHERE work_id = ? AND ${MINE} ORDER BY language DESC, title`).bind(id, familyId),
      ]);
      return works.results[0] && editions.results.length ? toWork(works.results[0], editions.results.map(toEdition)) : null;
    },

    async create({ edition, ...work }: NewWorkInput, id: string = crypto.randomUUID()): Promise<Work> {
      const existing = await store.get(id);
      if (existing) return existing;
      await store.addAll([{ ...work, editions: [edition] }], [id]);
      return (await store.get(id))!;
    },

    /**
     * Adds many books in two statements, because the free plan limits statements per request. Returns their ids.
     * With "skipExisting", ids already there are left alone; only for ids that no client can choose.
     */
    async addAll(input: NewWork[], ids: string[] = [], skipExisting = false): Promise<string[]> {
      const conflict = skipExisting ? "WHERE true ON CONFLICT (id) DO NOTHING" : "";
      const works = input.map((w, i) => ({ id: ids[i] ?? crypto.randomUUID(), w }));
      // Named after the book, so that adding the same one twice at once does not repeat its editions.
      const editions = works.flatMap(({ id, w }) => w.editions.map((e, i) => [`${id}-${i}`, id, ...editionValues(e)]));
      const columns = (n: number) => Array.from({ length: n }, (_, i) => `value ->> ${i}`).join(", ");
      await db.batch([
        db.prepare(`INSERT INTO works (id, family_id, author, illustrator, original_language, age_min, age_max, notes, dna, plot, catalogue_id)
                    SELECT ${columns(11)} FROM json_each(?) ${conflict}`)
          .bind(JSON.stringify(works.map(({ id, w }) => [id, familyId, ...workValues(w), w.catalogueId ?? null]))),
        db.prepare(`INSERT INTO editions (id, work_id, title, language, publisher, translator, isbn, cover_url, owned)
                    SELECT ${columns(9)} FROM json_each(?) ${conflict}`).bind(JSON.stringify(editions)),
      ]);
      return works.map((w) => w.id);
    },

    async update(id: string, input: WorkInput): Promise<Work> {
      await db.prepare(
        `UPDATE works SET author = ?, illustrator = ?, original_language = ?, age_min = ?, age_max = ?, notes = ?, dna = ?, plot = ?
         WHERE id = ? AND family_id = ?`,
      ).bind(...workValues(input), id, familyId).run();
      return (await store.get(id))!;
    },

    /** Null if the book has no plot, or the family wrote it. */
    async reportPlot(id: string, problem: PlotProblem | null): Promise<Work | null> {
      const { meta } = await db.prepare("UPDATE works SET plot = json_set(plot, '$.problem', ?) WHERE id = ? AND family_id = ? AND plot ->> 'source' <> 'parent'")
        .bind(problem, id, familyId).run();
      return meta.changes ? store.get(id) : null;
    },

    async remove(id: string): Promise<void> {
      await db.prepare("DELETE FROM works WHERE id = ? AND family_id = ?").bind(id, familyId).run();
    },

    async addEdition(workId: string, input: EditionInput): Promise<Work> {
      await db.prepare(
        `INSERT INTO editions (id, work_id, title, language, publisher, translator, isbn, cover_url, owned)
         SELECT ?, id, ?, ?, ?, ?, ?, ?, ? FROM works WHERE id = ? AND family_id = ?`,
      ).bind(crypto.randomUUID(), ...editionValues(input), workId, familyId).run();
      return (await store.get(workId))!;
    },

    async updateEdition(workId: string, editionId: string, input: EditionInput): Promise<Work> {
      await db.prepare(
        `UPDATE editions SET title = ?, language = ?, publisher = ?, translator = ?, isbn = ?, cover_url = ?, owned = ?
         WHERE id = ? AND work_id = ? AND ${MINE}`,
      ).bind(...editionValues(input), editionId, workId, familyId).run();
      return (await store.get(workId))!;
    },

    /** Null if it is the last one. Checked in the same statement, so that two deletes at once cannot leave none. */
    async removeEdition(workId: string, editionId: string): Promise<Work | null> {
      const { meta } = await db.prepare(
        `DELETE FROM editions WHERE id = ?1 AND work_id = ?2 AND work_id IN (SELECT id FROM works WHERE family_id = ?3)
         AND (SELECT count(*) FROM editions WHERE work_id = ?2) > 1`,
      ).bind(editionId, workId, familyId).run();
      return meta.changes ? store.get(workId) : null;
    },
  };
  return store;
}

export type WorkStore = ReturnType<typeof createWorkStore>;
