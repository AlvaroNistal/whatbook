import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { applyFeedback, type Child, type ChildInput, type Feedback, type FeedbackPatch } from "@whatbook/shared";

export function createChildStore(db: DatabaseSync) {
  const toChild = (r: { id: string; data: string }): Child => ({ id: r.id, ...(JSON.parse(r.data) as ChildInput) });
  const store = {
    list(): Child[] {
      return (db.prepare("SELECT id, data FROM children ORDER BY rowid").all() as { id: string; data: string }[]).map(toChild);
    },
    get(id: string): Child | null {
      const row = db.prepare("SELECT id, data FROM children WHERE id = ?").get(id) as { id: string; data: string } | undefined;
      return row ? toChild(row) : null;
    },
    create(input: ChildInput): Child {
      const id = randomUUID();
      db.prepare("INSERT INTO children (id, data) VALUES (?, ?)").run(id, JSON.stringify(input));
      return store.get(id)!;
    },
    update(id: string, input: ChildInput): Child {
      db.prepare("UPDATE children SET data = ? WHERE id = ?").run(JSON.stringify(input), id);
      return store.get(id)!;
    },
    remove(id: string): void {
      db.prepare("DELETE FROM children WHERE id = ?").run(id);
    },
    feedback(): Feedback[] {
      const rows = db.prepare("SELECT * FROM feedback").all() as Record<string, string | number | null>[];
      return rows.map((r) => ({
        childId: r.child_id as string,
        workId: r.work_id as string,
        saved: r.saved === 1,
        dismissed: r.dismissed === 1,
        dismissReason: r.dismiss_reason as Feedback["dismissReason"],
        rating: r.rating as Feedback["rating"],
      }));
    },
    setFeedback(childId: string, workId: string, patch: FeedbackPatch): Feedback {
      const current = store.feedback().find((f) => f.childId === childId && f.workId === workId);
      const next = applyFeedback(childId, workId, current, patch);
      db.prepare(
        `INSERT INTO feedback (child_id, work_id, saved, dismissed, dismiss_reason, rating) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (child_id, work_id) DO UPDATE SET saved = excluded.saved, dismissed = excluded.dismissed,
           dismiss_reason = excluded.dismiss_reason, rating = excluded.rating`,
      ).run(childId, workId, next.saved ? 1 : 0, next.dismissed ? 1 : 0, next.dismissReason, next.rating);
      return next;
    },
    forgetWork(workId: string): void {
      for (const { id, ...child } of store.list()) {
        if (child.favouriteWorkIds.includes(workId)) {
          store.update(id, { ...child, favouriteWorkIds: child.favouriteWorkIds.filter((w) => w !== workId) });
        }
      }
    },
  };
  return store;
}

export type ChildStore = ReturnType<typeof createChildStore>;
