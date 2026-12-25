import { CONSENT_VERSION, newToken } from "./accounts.js";
import type { Database } from "./db.js";

/**
 * Links that show one child's wanted books to people without an account.
 * Unlike a family's link, the token itself is kept, so that parents can send the same link again. It only opens that list.
 */
export function createGifts(db: Database) {
  const find = (childId: string) => db.prepare("SELECT token FROM gift_lists WHERE child_id = ?").bind(childId).first<string>("token");
  return {
    // For these three, the caller has already checked that the child is this family's.
    find,
    /** Asking twice gives the same link. */
    async create(childId: string): Promise<string> {
      await db.prepare("INSERT INTO gift_lists (child_id, token) VALUES (?, ?) ON CONFLICT DO NOTHING").bind(childId, newToken()).run();
      return (await find(childId))!;
    },
    async remove(childId: string): Promise<void> {
      await db.prepare("DELETE FROM gift_lists WHERE child_id = ?").bind(childId).run();
    },
    /** Whose list it is. Null when the link is wrong or switched off, or the family has to accept the privacy text again. */
    async open(token: string): Promise<{ childId: string; familyId: string } | null> {
      return db.prepare(
        `SELECT c.id AS childId, c.family_id AS familyId
         FROM gift_lists g JOIN children c ON c.id = g.child_id JOIN families f ON f.id = c.family_id
         WHERE g.token = ? AND f.consent_version = ?`,
      ).bind(token, CONSENT_VERSION).first<{ childId: string; familyId: string }>();
    },
  };
}
export type Gifts = ReturnType<typeof createGifts>;
