import type { D1Database } from "@cloudflare/workers-types";

import { slug } from "./books.js";
import covers from "./covers.json" with { type: "json" };
import plots from "./plots.json" with { type: "json" };
import { starterBooks } from "./seed.js";

export type Database = D1Database;

const WITH_PLOTS = `WITH found AS MATERIALIZED (SELECT value ->> 0 AS title, value ->> 1 AS author,
    json_object('es', value ->> 2, 'en', value ->> 3, 'source', 'estimate') AS plot
  FROM json_each('${JSON.stringify(plots).replaceAll("'", "''")}'))`;

/** One entry per schema version, applied in order. Never edit an entry that has been deployed: add a new one. */
const MIGRATIONS: string[][] = [
  [
    `CREATE TABLE families (
      id              TEXT PRIMARY KEY,
      name            TEXT NOT NULL,
      link_hash       TEXT NOT NULL UNIQUE,
      created_at      TEXT NOT NULL,
      consent_version INTEGER,
      consented_at    TEXT
    )`,
    `CREATE TABLE sessions (
      hash       TEXT PRIMARY KEY,
      family_id  TEXT NOT NULL REFERENCES families (id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL
    )`,
    `CREATE INDEX sessions_family_idx ON sessions (family_id)`,
    `CREATE TABLE works (
      id                TEXT PRIMARY KEY,
      family_id         TEXT NOT NULL REFERENCES families (id) ON DELETE CASCADE,
      author            TEXT,
      illustrator       TEXT,
      original_language TEXT CHECK (original_language IN ('es', 'en')),
      age_min           INTEGER,
      age_max           INTEGER,
      notes             TEXT,
      dna               TEXT
    )`,
    `CREATE INDEX works_family_idx ON works (family_id)`,
    `CREATE TABLE editions (
      id         TEXT PRIMARY KEY,
      work_id    TEXT NOT NULL REFERENCES works (id) ON DELETE CASCADE,
      title      TEXT NOT NULL,
      language   TEXT NOT NULL CHECK (language IN ('es', 'en')),
      publisher  TEXT,
      translator TEXT,
      isbn       TEXT,
      cover_url  TEXT,
      owned      INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE INDEX editions_work_idx ON editions (work_id)`,
    `CREATE TABLE children (
      id        TEXT PRIMARY KEY,
      family_id TEXT NOT NULL REFERENCES families (id) ON DELETE CASCADE,
      data      TEXT NOT NULL
    )`,
    `CREATE INDEX children_family_idx ON children (family_id)`,
    `CREATE TABLE feedback (
      child_id       TEXT NOT NULL REFERENCES children (id) ON DELETE CASCADE,
      work_id        TEXT NOT NULL REFERENCES works (id) ON DELETE CASCADE,
      saved          INTEGER NOT NULL DEFAULT 0,
      dismissed      INTEGER NOT NULL DEFAULT 0,
      dismiss_reason TEXT,
      rating         TEXT,
      PRIMARY KEY (child_id, work_id)
    )`,
    `CREATE INDEX feedback_work_idx ON feedback (work_id)`,
    // Shared by all families: public facts about books, and how much the model has been used.
    `CREATE TABLE ai_books (key TEXT PRIMARY KEY, dna TEXT)`,
    `CREATE TABLE ai_calls (
      id            INTEGER PRIMARY KEY,
      at            TEXT NOT NULL,
      family_id     TEXT REFERENCES families (id) ON DELETE SET NULL,
      model         TEXT NOT NULL,
      input_tokens  INTEGER,
      output_tokens INTEGER
    )`,
    `CREATE INDEX ai_calls_at_idx ON ai_calls (at)`,
    `CREATE INDEX ai_calls_family_idx ON ai_calls (family_id)`,
  ],
  // Keys used to be readable titles; now they are hashes. These are only saved answers, so they can go.
  ["DELETE FROM ai_books"],
  [
    // One list for everyone. "seq" numbers the approvals, so that each family knows which ones it has not received yet.
    `CREATE TABLE catalogue (
      id     TEXT PRIMARY KEY,
      data   TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      seq    INTEGER
    )`,
    `CREATE INDEX catalogue_seq_idx ON catalogue (seq)`,
    `ALTER TABLE families ADD COLUMN catalogue_seen INTEGER NOT NULL DEFAULT 0`,
    // Which catalogue book a family's copy came from.
    `ALTER TABLE works ADD COLUMN catalogue_id TEXT`,
    `CREATE INDEX works_catalogue_idx ON works (catalogue_id)`,
  ],
  [
    // Today's books for each child, so that they are the same all day and on every device.
    `CREATE TABLE decks (
      child_id TEXT PRIMARY KEY REFERENCES children (id) ON DELETE CASCADE,
      day      TEXT NOT NULL,
      items    TEXT NOT NULL
    )`,
  ],
  [
    // A row exists only while the link is switched on.
    `CREATE TABLE gift_lists (
      child_id TEXT PRIMARY KEY REFERENCES children (id) ON DELETE CASCADE,
      token    TEXT NOT NULL UNIQUE
    )`,
  ],
  [
    // The starting books used to come without covers. Only those of families who already had them; new ones get them with the book.
    `WITH found AS (SELECT value ->> 0 AS language, value ->> 1 AS title, value ->> 2 AS author, value ->> 3 AS cover
       FROM json_each('${JSON.stringify(covers).replaceAll("'", "''")}'))
     UPDATE editions SET cover_url = (SELECT 'https://covers.openlibrary.org/b/id/' || cover || '-L.jpg' FROM found f
         WHERE f.language = editions.language AND f.title = editions.title)
     WHERE cover_url IS NULL AND EXISTS (SELECT 1 FROM found f JOIN works w ON w.author = f.author
         WHERE w.id = editions.work_id AND f.language = editions.language AND f.title = editions.title)`,
  ],
  [
    `ALTER TABLE works ADD COLUMN plot TEXT`,
    `ALTER TABLE ai_books ADD COLUMN plot TEXT`,
    // Answers saved without a plot; they are asked for again only if a parent wants them.
    `DELETE FROM ai_books`,
    // The books we already had get theirs, both in the catalogue and in each family's copy.
    `${WITH_PLOTS} UPDATE catalogue SET data = json_set(data, '$.plot', json(f.plot)) FROM found f
     WHERE data ->> '$.editions[0].title' = f.title AND data ->> 'author' = f.author`,
    `${WITH_PLOTS} UPDATE works SET plot = f.plot FROM found f JOIN editions e ON e.title = f.title
     WHERE e.work_id = works.id AND works.author = f.author`,
  ],
  [
    // Plots corrected for everyone: the words they replace, the new plot, and what families had reported about the old one.
    `CREATE TABLE plot_fixes (
      was     TEXT PRIMARY KEY,
      plot    TEXT NOT NULL,
      reports TEXT NOT NULL,
      at      TEXT NOT NULL
    )`,
  ],
  [
    // What we offered each child, and every answer with its date: the only way to tell whether we are getting better.
    // Kept for a year (see children.ts), and gone with the child or the book.
    `CREATE TABLE offers (
      child_id   TEXT NOT NULL REFERENCES children (id) ON DELETE CASCADE,
      work_id    TEXT NOT NULL REFERENCES works (id) ON DELETE CASCADE,
      day        TEXT NOT NULL,
      edition_id TEXT NOT NULL,
      position   INTEGER NOT NULL,
      label      TEXT NOT NULL,
      reasons    TEXT NOT NULL,
      PRIMARY KEY (child_id, work_id, day)
    )`,
    `CREATE INDEX offers_work_idx ON offers (work_id)`,
    `CREATE INDEX offers_day_idx ON offers (day)`,
    `CREATE TABLE answers (
      id       INTEGER PRIMARY KEY,
      child_id TEXT NOT NULL REFERENCES children (id) ON DELETE CASCADE,
      work_id  TEXT NOT NULL REFERENCES works (id) ON DELETE CASCADE,
      at       TEXT NOT NULL,
      answer   TEXT NOT NULL
    )`,
    `CREATE INDEX answers_child_idx ON answers (child_id)`,
    `CREATE INDEX answers_work_idx ON answers (work_id)`,
    `CREATE INDEX answers_at_idx ON answers (at)`,
  ],
  [
    // Books are no longer copied to every family: all see the approved ones, and only get a row for those they use.
    // What a family removed, so that it does not come back.
    `CREATE TABLE family_hidden (
      family_id TEXT NOT NULL REFERENCES families (id) ON DELETE CASCADE,
      book      TEXT NOT NULL,
      PRIMARY KEY (family_id, book)
    ) WITHOUT ROWID`,
    // Goes up when the shared books change.
    `CREATE TABLE shared_rev (n INTEGER NOT NULL)`,
    `INSERT INTO shared_rev (n) VALUES (1)`,
    // Set once a family writes its own facts about a book. Until then its row follows the corrections made for everyone.
    // Families from before had their own copies, so a shared book they have no copy of is one they removed: it stays removed.
    `INSERT INTO family_hidden (family_id, book)
     SELECT f.id, s.value ->> 0 FROM families f, json_each('${JSON.stringify(starterBooks().map((w) => [`start-${slug(w)}`, w.editions[0].title])).replaceAll("'", "''")}') s
     WHERE f.consent_version IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM works w JOIN editions e ON e.work_id = w.id WHERE w.family_id = f.id AND e.title = s.value ->> 1)`,
    `INSERT OR IGNORE INTO family_hidden (family_id, book)
     SELECT f.id, c.id FROM families f JOIN catalogue c ON c.seq <= f.catalogue_seen
     WHERE c.status = 'approved' AND NOT EXISTS (SELECT 1 FROM works w WHERE w.family_id = f.id AND w.catalogue_id = c.id)`,
    `ALTER TABLE works ADD COLUMN edited INTEGER NOT NULL DEFAULT 0`,
    `UPDATE works SET edited = 1 WHERE dna ->> 'source' = 'parent' OR plot ->> 'source' = 'parent'`,
  ],
  [
    // What failed and when, for the alerts: the kind of request and of error, and nothing about who made it.
    `CREATE TABLE server_errors (at TEXT NOT NULL, path TEXT NOT NULL, kind TEXT NOT NULL)`,
    `CREATE INDEX server_errors_at_idx ON server_errors (at)`,
  ],
  [
    // Who asked, on the public page, to hear when Cuentiboo opens. Not linked to any family.
    `CREATE TABLE waitlist (
      email     TEXT PRIMARY KEY,
      language  TEXT NOT NULL CHECK (language IN ('es', 'en')),
      joined_at TEXT NOT NULL
    )`,
  ],
  [
    // Whether to offer, in the other language, a story the family already has. Null until they are asked.
    `ALTER TABLE families ADD COLUMN other_language INTEGER`,
  ],
];

/** Brings the database up to date. Each version is applied whole or not at all, even if two requests race. */
export async function migrate(db: Database): Promise<void> {
  await db.prepare("CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY)").run();
  const version = async () => (await db.prepare("SELECT max(version) AS v FROM schema_version").first<{ v: number | null }>())?.v ?? 0;
  for (let next = (await version()) + 1; next <= MIGRATIONS.length; next++) {
    try {
      await db.batch([
        db.prepare("INSERT INTO schema_version (version) VALUES (?)").bind(next),
        ...MIGRATIONS[next - 1].map((sql) => db.prepare(sql)),
      ]);
    } catch (err) {
      // Another request may have just applied it.
      if ((await version()) < next) throw err;
    }
  }
}
