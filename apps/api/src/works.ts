import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { fold, primaryEdition, type Edition, type EditionInput, type NewWorkInput, type Work, type WorkInput } from "@whatbook/shared";

type Row = Record<string, string | number | null>;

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
  editions,
});

export function createWorkStore(db: DatabaseSync) {
  const workValues = (w: WorkInput) => [w.author, w.illustrator, w.originalLanguage, w.ageMin, w.ageMax, w.notes, w.dna && JSON.stringify(w.dna)];
  const editionValues = (e: EditionInput) => [e.title, e.language, e.publisher, e.translator, e.isbn, e.coverUrl, e.owned ? 1 : 0];

  function insertEdition(workId: string, input: EditionInput): string {
    const id = randomUUID();
    db.prepare(
      `INSERT INTO editions (title, language, publisher, translator, isbn, cover_url, owned, id, work_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(...editionValues(input), id, workId);
    return id;
  }

  const store = {
    /** Matches any edition's title or ISBN, or the work's author or illustrator. */
    list(query?: string): Work[] {
      const editions = (db.prepare("SELECT * FROM editions ORDER BY language DESC, title").all() as Row[]).map(toEdition);
      const byWork = new Map<string, Edition[]>();
      for (const e of editions) byWork.set(e.workId, [...(byWork.get(e.workId) ?? []), e]);
      const works = (db.prepare("SELECT * FROM works").all() as Row[]).map((r) =>
        toWork(r, byWork.get(r.id as string) ?? []),
      );
      const q = fold(query?.trim() ?? "");
      const matches = q
        ? works.filter((w) =>
            [w.author, w.illustrator, ...w.editions.flatMap((e) => [e.title, e.isbn])].some((v) => v && fold(v).includes(q)),
          )
        : works;
      return matches.sort((a, b) => primaryEdition(a).title.localeCompare(primaryEdition(b).title, "es"));
    },

    get(id: string): Work | null {
      const row = db.prepare("SELECT * FROM works WHERE id = ?").get(id) as Row | undefined;
      if (!row) return null;
      const editions = db.prepare("SELECT * FROM editions WHERE work_id = ? ORDER BY language DESC, title").all(id) as Row[];
      return toWork(row, editions.map(toEdition));
    },

    create(input: NewWorkInput): Work {
      const id = randomUUID();
      db.exec("BEGIN");
      try {
        db.prepare(
          `INSERT INTO works (author, illustrator, original_language, age_min, age_max, notes, dna, id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(...workValues(input), id);
        insertEdition(id, input.edition);
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
      return store.get(id)!;
    },

    update(id: string, input: WorkInput): Work {
      db.prepare(
        `UPDATE works SET author = ?, illustrator = ?, original_language = ?, age_min = ?, age_max = ?, notes = ?, dna = ?
         WHERE id = ?`,
      ).run(...workValues(input), id);
      return store.get(id)!;
    },

    remove(id: string): boolean {
      return db.prepare("DELETE FROM works WHERE id = ?").run(id).changes > 0;
    },

    addEdition(workId: string, input: EditionInput): Work {
      insertEdition(workId, input);
      return store.get(workId)!;
    },

    updateEdition(workId: string, editionId: string, input: EditionInput): Work {
      db.prepare(
        `UPDATE editions SET title = ?, language = ?, publisher = ?, translator = ?, isbn = ?, cover_url = ?, owned = ?
         WHERE id = ? AND work_id = ?`,
      ).run(...editionValues(input), editionId, workId);
      return store.get(workId)!;
    },

    removeEdition(workId: string, editionId: string): Work {
      db.prepare("DELETE FROM editions WHERE id = ? AND work_id = ?").run(editionId, workId);
      return store.get(workId)!;
    },
  };
  return store;
}

export type WorkStore = ReturnType<typeof createWorkStore>;
