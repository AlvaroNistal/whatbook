import { applyFeedback, type Child, type ChildInput, type Feedback, type FeedbackPatch } from "@whatbook/shared";
import type { Database } from "./db.js";

type ChildRow = { id: string; data: string };
type FeedbackRow = { child_id: string; work_id: string; saved: number; dismissed: number; dismiss_reason: string | null; rating: string | null };

const toChild = (r: ChildRow): Child => ({ id: r.id, ...(JSON.parse(r.data) as ChildInput) });
const toFeedback = (r: FeedbackRow): Feedback => ({
  childId: r.child_id,
  workId: r.work_id,
  saved: r.saved === 1,
  dismissed: r.dismissed === 1,
  dismissReason: r.dismiss_reason as Feedback["dismissReason"],
  rating: r.rating as Feedback["rating"],
});

/** One family's children and what they thought of each book. Every statement names the family. */
export function createChildStore(db: Database, familyId: string) {
  const store = {
    async list(): Promise<Child[]> {
      const { results } = await db.prepare("SELECT id, data FROM children WHERE family_id = ? ORDER BY rowid").bind(familyId).all<ChildRow>();
      return results.map(toChild);
    },
    async get(id: string): Promise<Child | null> {
      const row = await db.prepare("SELECT id, data FROM children WHERE id = ? AND family_id = ?").bind(id, familyId).first<ChildRow>();
      return row && toChild(row);
    },
    async create(input: ChildInput): Promise<Child> {
      const id = crypto.randomUUID();
      await db.prepare("INSERT INTO children (id, family_id, data) VALUES (?, ?, ?)").bind(id, familyId, JSON.stringify(input)).run();
      return { id, ...input };
    },
    async update(id: string, input: ChildInput): Promise<Child> {
      await db.prepare("UPDATE children SET data = ? WHERE id = ? AND family_id = ?").bind(JSON.stringify(input), id, familyId).run();
      return { ...input, id };
    },
    async remove(id: string): Promise<void> {
      await db.prepare("DELETE FROM children WHERE id = ? AND family_id = ?").bind(id, familyId).run();
    },
    async feedback(): Promise<Feedback[]> {
      const { results } = await db.prepare(
        "SELECT f.* FROM children c JOIN feedback f ON f.child_id = c.id WHERE c.family_id = ?",
      ).bind(familyId).all<FeedbackRow>();
      return results.map(toFeedback);
    },
    /** The caller has already checked that the child and the book belong to this family. */
    async setFeedback(childId: string, workId: string, patch: FeedbackPatch): Promise<Feedback> {
      const row = await db.prepare("SELECT * FROM feedback WHERE child_id = ? AND work_id = ?").bind(childId, workId).first<FeedbackRow>();
      const next = applyFeedback(childId, workId, row ? toFeedback(row) : undefined, patch);
      await db.prepare(
        `INSERT INTO feedback (child_id, work_id, saved, dismissed, dismiss_reason, rating) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (child_id, work_id) DO UPDATE SET saved = excluded.saved, dismissed = excluded.dismissed,
           dismiss_reason = excluded.dismiss_reason, rating = excluded.rating`,
      ).bind(childId, workId, next.saved ? 1 : 0, next.dismissed ? 1 : 0, next.dismissReason, next.rating).run();
      return next;
    },
    async forgetWork(workId: string): Promise<void> {
      for (const { id, ...child } of await store.list()) {
        if (child.favouriteWorkIds.includes(workId)) {
          await store.update(id, { ...child, favouriteWorkIds: child.favouriteWorkIds.filter((w) => w !== workId) });
        }
      }
    },
  };
  return store;
}

export type ChildStore = ReturnType<typeof createChildStore>;
