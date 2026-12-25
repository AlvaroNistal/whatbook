import { type Child, type ChildInput, type DeckEntry, type Feedback, type FeedbackPatch } from "@whatbook/shared";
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
    async create(input: ChildInput, id: string = crypto.randomUUID()): Promise<Child> {
      const existing = await store.get(id);
      if (existing) return existing;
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
      const flag = (v: boolean | undefined) => (v === undefined ? null : v ? 1 : 0);
      // Only what changed is written, so that two answers at once both count. Same rules as applyFeedback.
      const row = await db.prepare(
        `INSERT INTO feedback (child_id, work_id, saved, dismissed, dismiss_reason, rating)
         VALUES (?1, ?2, coalesce(?3, 0), coalesce(?4, 0), CASE WHEN ?4 = 1 THEN ?5 END, ?7)
         ON CONFLICT (child_id, work_id) DO UPDATE SET
           saved = coalesce(?3, saved),
           dismissed = coalesce(?4, dismissed),
           dismiss_reason = CASE WHEN coalesce(?4, dismissed) = 1 THEN CASE WHEN ?6 = 1 THEN ?5 ELSE dismiss_reason END END,
           rating = CASE WHEN ?8 = 1 THEN ?7 ELSE rating END
         RETURNING *`,
      ).bind(
        childId, workId, flag(patch.saved), flag(patch.dismissed),
        patch.dismissReason ?? null, flag(patch.dismissReason !== undefined), patch.rating ?? null, flag(patch.rating !== undefined),
      ).first<FeedbackRow>();
      return toFeedback(row!);
    },
    /** The books dealt to this child on that day. The caller has already checked the child is this family's. */
    async deck(childId: string, day: string): Promise<DeckEntry[]> {
      const items = await db.prepare("SELECT items FROM decks WHERE child_id = ? AND day = ?").bind(childId, day).first<string>("items");
      return items ? JSON.parse(items) : [];
    },
    async saveDeck(childId: string, day: string, items: DeckEntry[]): Promise<void> {
      await db.prepare("INSERT OR REPLACE INTO decks (child_id, day, items) VALUES (?, ?, ?)").bind(childId, day, JSON.stringify(items)).run();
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
