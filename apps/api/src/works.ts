import { primaryEdition, searchWorks, type Edition, type EditionInput, type NewWorkInput, type PlotProblem, type Work, type WorkInput } from "@whatbook/shared";
import type { Database } from "./db.js";
import { byTitle, revision, type SharedBook, type SharedStore } from "./shared.js";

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

/** What a book says about itself, to tell whether someone changed it. A report on the plot is not a change. */
function facts({ author, illustrator, originalLanguage, ageMin, ageMax, dna, plot }: WorkInput): string {
  const { problem: _, ...text } = plot ?? {};
  return JSON.stringify([author, illustrator, originalLanguage, ageMin, ageMax, dna, text], (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
}

/**
 * One family's books: its own rows and, when there are shared books, all of those it has no row for and has not removed.
 * Every statement names the family, so an id from another family never matches.
 */
export function createWorkStore(db: Database, familyId: string, shared?: SharedStore) {
  const workValues = (w: WorkInput) => [w.author, w.illustrator, w.originalLanguage, w.ageMin, w.ageMax, w.notes, w.dna && JSON.stringify(w.dna), w.plot && JSON.stringify(w.plot)];
  const editionValues = (e: EditionInput) => [e.title, e.language, e.publisher, e.translator, e.isbn, e.coverUrl, e.owned ? 1 : 0];
  const MINE = "work_id IN (SELECT id FROM works WHERE family_id = ?)";

  // A shared book's id for this family is the same before and after it has a row, and needs nothing stored to be told.
  const suffix = `~${familyId}`;
  const sharedId = (id: string) => (id.endsWith(suffix) ? id.slice(0, -suffix.length) : null);
  const seen = (book: SharedBook): Work => {
    const id = book.id + suffix;
    return { id, ...book.work, editions: book.editions.map(({ n, ...e }) => ({ id: `${id}-${n}`, workId: id, ...e })) };
  };

  const store = {
    /** Matches any edition's title or ISBN, or the work's author or illustrator. With "own", only what has rows of its own. */
    async list(query?: string, own = false): Promise<Work[]> {
      const [works, editions, hidden, rev] = await db.batch<Row>([
        db.prepare("SELECT * FROM works WHERE family_id = ?").bind(familyId),
        db.prepare("SELECT e.* FROM works w JOIN editions e ON e.work_id = w.id WHERE w.family_id = ? ORDER BY e.language DESC, e.title").bind(familyId),
        db.prepare("SELECT book FROM family_hidden WHERE family_id = ?").bind(familyId),
        revision(db),
      ]);
      const byWork = new Map<string, Edition[]>();
      for (const e of editions.results.map(toEdition)) {
        const list = byWork.get(e.workId);
        if (list) list.push(e);
        else byWork.set(e.workId, [e]);
      }
      const title = (w: Work) => primaryEdition(w).title;
      let all = works.results.filter((r) => byWork.has(r.id as string)).map((r) => toWork(r, byWork.get(r.id as string)!))
        .sort((a, b) => byTitle(title(a), title(b)));
      if (shared && !own) {
        const books = await shared.at(rev.results[0].n as number);
        // Already here: as a row of this book, as one they added themselves, or removed.
        const gone = new Set([...hidden.results.map((r) => r.book), ...works.results.map((r) => r.catalogue_id)]);
        for (const w of all) for (const e of w.editions) for (const b of books.matching(e.title, w.author)) gone.add(b.id);
        // Both are in order already, so they only need putting together.
        const merged: Work[] = [];
        let next = 0;
        for (const book of books.all.values()) {
          if (gone.has(book.id)) continue;
          while (next < all.length && byTitle(title(all[next]), book.title) <= 0) merged.push(all[next++]);
          merged.push(seen(book));
        }
        all = merged.concat(all.slice(next));
      }
      return searchWorks(all, query ?? "");
    },

    async get(id: string): Promise<Work | null> {
      const [works, editions, hidden, rev] = await db.batch<Row>([
        db.prepare("SELECT * FROM works WHERE id = ? AND family_id = ?").bind(id, familyId),
        db.prepare(`SELECT * FROM editions WHERE work_id = ? AND ${MINE} ORDER BY language DESC, title`).bind(id, familyId),
        db.prepare("SELECT book FROM family_hidden WHERE family_id = ? AND book = ?").bind(familyId, sharedId(id) ?? ""),
        revision(db),
      ]);
      if (works.results[0]) return editions.results.length ? toWork(works.results[0], editions.results.map(toEdition)) : null;
      const from = sharedId(id);
      if (!shared || !from || hidden.results.length) return null;
      const book = (await shared.at(rev.results[0].n as number)).all.get(from);
      return book ? seen(book) : null;
    },

    /**
     * Gives shared books rows of this family's own, so that something can be written about them. Call it before writing:
     * a book that only the family has, or already has a row, is left as it is.
     */
    async keep(ids: string[]): Promise<void> {
      const wanted = ids.filter((id) => sharedId(id));
      if (!shared || !wanted.length) return;
      const [there, rev] = await db.batch<Row>([
        db.prepare("SELECT id FROM works WHERE family_id = ? AND id IN (SELECT value FROM json_each(?))").bind(familyId, JSON.stringify(wanted)),
        revision(db),
      ]);
      const has = new Set(there.results.map((r) => r.id));
      const { all } = await shared.at(rev.results[0].n as number);
      const missing = [...new Set(wanted)].filter((id) => !has.has(id) && all.has(sharedId(id)!));
      if (missing.length) await store.addAll(missing.map((id) => all.get(sharedId(id)!)!.input), missing, true);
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
      await store.keep([id]);
      const before = await store.get(id);
      // Notes are theirs anyway; anything else they change stops corrections for everyone from replacing it.
      const own = before !== null && facts(before) !== facts(input);
      await db.prepare(
        `UPDATE works SET author = ?, illustrator = ?, original_language = ?, age_min = ?, age_max = ?, notes = ?, dna = ?, plot = ?,
           edited = max(edited, ?)
         WHERE id = ? AND family_id = ?`,
      ).bind(...workValues(input), own ? 1 : 0, id, familyId).run();
      return (await store.get(id))!;
    },

    /** Null if the book has no plot, or the family wrote it. */
    async reportPlot(id: string, problem: PlotProblem | null): Promise<Work | null> {
      await store.keep([id]);
      const { meta } = await db.prepare("UPDATE works SET plot = json_set(plot, '$.problem', ?) WHERE id = ? AND family_id = ? AND plot ->> 'source' <> 'parent'")
        .bind(problem, id, familyId).run();
      return meta.changes ? store.get(id) : null;
    },

    async remove(id: string): Promise<void> {
      const remove = db.prepare("DELETE FROM works WHERE id = ? AND family_id = ?").bind(id, familyId);
      const work = shared && await store.get(id);
      if (!shared || !work) return void await remove.run();
      const [row, rev] = await db.batch<Row>([db.prepare("SELECT catalogue_id FROM works WHERE id = ? AND family_id = ?").bind(id, familyId), revision(db)]);
      const books = await shared.at(rev.results[0].n as number);
      // Removed for good: the shared one it came from, and any that is the same book, must not come back.
      const hide = new Set(work.editions.flatMap((e) => books.matching(e.title, work.author).map((b) => b.id)));
      const from = (row.results[0]?.catalogue_id as string | undefined) ?? sharedId(id);
      if (from) hide.add(from);
      await db.batch([
        remove,
        db.prepare("INSERT OR IGNORE INTO family_hidden (family_id, book) SELECT ?, value FROM json_each(?)").bind(familyId, JSON.stringify([...hide])),
      ]);
    },

    /** The shared books this family has removed. */
    async removed(): Promise<string[]> {
      const { results } = await db.prepare("SELECT book FROM family_hidden WHERE family_id = ?").bind(familyId).all<{ book: string }>();
      return results.map((r) => r.book);
    },

    async addEdition(workId: string, input: EditionInput): Promise<Work> {
      await store.keep([workId]);
      await db.prepare(
        `INSERT INTO editions (id, work_id, title, language, publisher, translator, isbn, cover_url, owned)
         SELECT ?, id, ?, ?, ?, ?, ?, ?, ? FROM works WHERE id = ? AND family_id = ?`,
      ).bind(crypto.randomUUID(), ...editionValues(input), workId, familyId).run();
      return (await store.get(workId))!;
    },

    async updateEdition(workId: string, editionId: string, input: EditionInput): Promise<Work> {
      await store.keep([workId]);
      await db.prepare(
        `UPDATE editions SET title = ?, language = ?, publisher = ?, translator = ?, isbn = ?, cover_url = ?, owned = ?
         WHERE id = ? AND work_id = ? AND ${MINE}`,
      ).bind(...editionValues(input), editionId, workId, familyId).run();
      return (await store.get(workId))!;
    },

    /** Null if it is the last one. Checked in the same statement, so that two deletes at once cannot leave none. */
    async removeEdition(workId: string, editionId: string): Promise<Work | null> {
      await store.keep([workId]);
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
