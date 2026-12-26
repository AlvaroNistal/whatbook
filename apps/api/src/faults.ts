import type { Database } from "./db.js";

const HOUR = 3_600_000;
const KEPT = 30 * 24 * HOUR;

/** The server's own failures, so that someone hears of them before a parent says. Nothing about the request's sender. */
export function createFaults(db: Database) {
  return {
    async record(path: string, kind: string): Promise<void> {
      const now = Date.now();
      await db.batch([
        db.prepare("INSERT INTO server_errors (at, path, kind) VALUES (?, ?, ?)").bind(new Date(now).toISOString(), path, kind),
        db.prepare("DELETE FROM server_errors WHERE at < ?").bind(new Date(now - KEPT).toISOString()),
      ]);
    },
    /** How many in the last hour. It also shows that the database answers. */
    async recent(): Promise<number> {
      return (await db.prepare("SELECT count(*) AS n FROM server_errors WHERE at > ?").bind(new Date(Date.now() - HOUR).toISOString()).first<number>("n"))!;
    },
  };
}
export type Faults = ReturnType<typeof createFaults>;
