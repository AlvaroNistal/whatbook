import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export function openDatabase(path: string): DatabaseSync {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS works (
      id                TEXT PRIMARY KEY,
      author            TEXT,
      illustrator       TEXT,
      original_language TEXT CHECK (original_language IN ('es', 'en')),
      age_min           INTEGER,
      age_max           INTEGER,
      notes             TEXT
    );
    CREATE TABLE IF NOT EXISTS editions (
      id         TEXT PRIMARY KEY,
      work_id    TEXT NOT NULL REFERENCES works (id) ON DELETE CASCADE,
      title      TEXT NOT NULL,
      language   TEXT NOT NULL CHECK (language IN ('es', 'en')),
      publisher  TEXT,
      translator TEXT,
      isbn       TEXT,
      owned      INTEGER NOT NULL DEFAULT 1
    );
    CREATE INDEX IF NOT EXISTS editions_work_idx ON editions (work_id);
    CREATE TABLE IF NOT EXISTS children (
      id   TEXT PRIMARY KEY,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS feedback (
      child_id  TEXT NOT NULL REFERENCES children (id) ON DELETE CASCADE,
      work_id   TEXT NOT NULL REFERENCES works (id) ON DELETE CASCADE,
      saved     INTEGER NOT NULL DEFAULT 0,
      dismissed INTEGER NOT NULL DEFAULT 0,
      rating    TEXT,
      PRIMARY KEY (child_id, work_id)
    );
  `);
  const columns = db.prepare("PRAGMA table_info(works)").all() as { name: string }[];
  if (!columns.some((c) => c.name === "dna")) db.exec("ALTER TABLE works ADD COLUMN dna TEXT");
  const feedbackColumns = db.prepare("PRAGMA table_info(feedback)").all() as { name: string }[];
  if (!feedbackColumns.some((c) => c.name === "dismiss_reason")) db.exec("ALTER TABLE feedback ADD COLUMN dismiss_reason TEXT");
  const editionColumns = db.prepare("PRAGMA table_info(editions)").all() as { name: string }[];
  if (!editionColumns.some((c) => c.name === "cover_url")) db.exec("ALTER TABLE editions ADD COLUMN cover_url TEXT");
  return db;
}
