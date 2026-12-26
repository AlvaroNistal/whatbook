import type { Database } from "./db.js";

/** Raise this when the privacy text changes in substance: every family is then asked again. */
export const CONSENT_VERSION = 3;
export const SESSION_DAYS = 180;

export interface Family {
  id: string;
  name: string;
  consented: boolean;
  /** Has accepted an earlier privacy text, so there may be data to take away or delete. */
  returning: boolean;
}
export interface FamilySummary extends Omit<Family, "returning"> {
  createdAt: string;
}

/** 256 random bits, so a link or session cannot be guessed. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** Only hashes are stored: someone reading the database could not log in with them. */
export async function hash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Row = { id: string; name: string; consent_version: number | null; created_at: string };
const toFamily = (r: Row): Family => ({
  id: r.id,
  name: r.name,
  consented: r.consent_version === CONSENT_VERSION,
  returning: r.consent_version !== null && r.consent_version !== CONSENT_VERSION,
});

export function createAccounts(db: Database) {
  return {
    async create(name: string): Promise<string> {
      const link = newToken();
      await db.prepare("INSERT INTO families (id, name, link_hash, created_at) VALUES (?, ?, ?, ?)")
        .bind(crypto.randomUUID(), name, await hash(link), new Date().toISOString()).run();
      return link;
    },

    async list(): Promise<FamilySummary[]> {
      const { results } = await db.prepare("SELECT * FROM families ORDER BY created_at").all<Row>();
      return results.map((r) => ({ id: r.id, name: r.name, consented: toFamily(r).consented, createdAt: r.created_at }));
    },

    /** Replaces a family's link and logs out every device that used the old one. Null if there is no such family. */
    async renewLink(id: string): Promise<string | null> {
      const link = newToken();
      const [updated] = await db.batch([
        db.prepare("UPDATE families SET link_hash = ? WHERE id = ?").bind(await hash(link), id),
        db.prepare("DELETE FROM sessions WHERE family_id = ?").bind(id),
      ]);
      return updated.meta.changes ? link : null;
    },

    /** Deletes the family with its children, books, ratings and sessions. */
    async remove(id: string): Promise<boolean> {
      return (await db.prepare("DELETE FROM families WHERE id = ?").bind(id).run()).meta.changes > 0;
    },

    /** Exchanges a private link for a session on this device. */
    async login(link: string): Promise<{ family: Family; session: string } | null> {
      const row = await db.prepare("SELECT * FROM families WHERE link_hash = ?").bind(await hash(link)).first<Row>();
      if (!row) return null;
      const session = newToken();
      const now = Date.now();
      await db.batch([
        db.prepare("DELETE FROM sessions WHERE family_id = ? AND expires_at < ?").bind(row.id, new Date(now).toISOString()),
        db.prepare("INSERT INTO sessions (hash, family_id, expires_at) VALUES (?, ?, ?)")
          .bind(await hash(session), row.id, new Date(now + SESSION_DAYS * 86_400_000).toISOString()),
      ]);
      return { family: toFamily(row), session };
    },

    async bySession(session: string | undefined): Promise<Family | null> {
      if (!session) return null;
      const row = await db.prepare(
        "SELECT f.* FROM sessions s JOIN families f ON f.id = s.family_id WHERE s.hash = ? AND s.expires_at > ?",
      ).bind(await hash(session), new Date().toISOString()).first<Row>();
      return row && toFamily(row);
    },

    async logout(session: string): Promise<void> {
      await db.prepare("DELETE FROM sessions WHERE hash = ?").bind(await hash(session)).run();
    },

    /** Returns whether this call was the one that recorded it, so that two taps count once. */
    async consent(id: string): Promise<boolean> {
      const { meta } = await db.prepare("UPDATE families SET consent_version = ?1, consented_at = ?2 WHERE id = ?3 AND consent_version IS NOT ?1")
        .bind(CONSENT_VERSION, new Date().toISOString(), id).run();
      return meta.changes > 0;
    },

    /** Null while they have not been asked. */
    async otherLanguage(id: string): Promise<boolean | null> {
      const value = await db.prepare("SELECT other_language FROM families WHERE id = ?").bind(id).first<number>("other_language");
      return value === null ? null : value === 1;
    },

    async setOtherLanguage(id: string, wanted: boolean): Promise<void> {
      await db.prepare("UPDATE families SET other_language = ? WHERE id = ?").bind(wanted ? 1 : 0, id).run();
    },

    async consentedAt(id: string): Promise<string | null> {
      return db.prepare("SELECT consented_at FROM families WHERE id = ?").bind(id).first<string>("consented_at");
    },
  };
}
export type Accounts = ReturnType<typeof createAccounts>;
