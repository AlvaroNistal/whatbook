import type { Language } from "@whatbook/shared";
import type { Database } from "./db.js";

export interface Waiting { email: string; language: Language; joinedAt: string }

/** People who asked to hear when Cuentiboo opens. Nothing but the address, the language to write in and the date. */
export function createWaitlist(db: Database) {
  return {
    /** Joining twice changes nothing, and the answer does not tell: nobody can find out who is on the list. */
    async join(email: string, language: Language): Promise<void> {
      await db.prepare("INSERT OR IGNORE INTO waitlist (email, language, joined_at) VALUES (?, ?, ?)").bind(email, language, new Date().toISOString()).run();
    },
    async list(): Promise<Waiting[]> {
      return (await db.prepare("SELECT email, language, joined_at AS joinedAt FROM waitlist ORDER BY joined_at DESC").all<Waiting>()).results;
    },
    async remove(email: string): Promise<boolean> {
      return (await db.prepare("DELETE FROM waitlist WHERE email = ?").bind(email).run()).meta.changes > 0;
    },
  };
}
export type Waitlist = ReturnType<typeof createWaitlist>;
