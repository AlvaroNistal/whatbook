import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Child, ChildInput } from "@whatbook/shared";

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
