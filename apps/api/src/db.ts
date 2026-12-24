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
  `);
  return db;
}
