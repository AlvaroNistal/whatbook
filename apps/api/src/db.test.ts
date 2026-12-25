import assert from "node:assert/strict";
import { test } from "node:test";
import { migrate } from "./db.js";
import { starterBooks } from "./seed.js";
import { newDatabase } from "./testing.js";

test("families who already had the starting books get their covers, and nothing else changes", async () => {
  const db = await newDatabase();
  await db.prepare("INSERT INTO families (id, name, link_hash, created_at) VALUES ('f', 'F', 'h', '')").run();
  const add = (id: string, author: string, title: string, language: string, cover: string | null) => db.batch([
    db.prepare("INSERT INTO works (id, family_id, author) VALUES (?, 'f', ?)").bind(id, author),
    db.prepare("INSERT INTO editions (id, work_id, title, language, cover_url) VALUES (?1, ?1, ?2, ?3, ?4)").bind(id, title, language, cover),
  ]);
  await add("old", "Julia Donaldson", "El grúfalo", "es", null);
  await add("own", "Julia Donaldson", "El grúfalo", "es", "https://covers.openlibrary.org/b/id/1-L.jpg");
  await add("other", "Otra persona", "Elmer", "es", null);
  await db.prepare("DELETE FROM schema_version WHERE version = 6").run();
  await migrate(db);
  const { results } = await db.prepare("SELECT id, cover_url FROM editions ORDER BY id").all<{ id: string; cover_url: string | null }>();
  assert.deepEqual(results.map((r) => [r.id, r.cover_url]), [
    ["old", "https://covers.openlibrary.org/b/id/7283455-L.jpg"], ["other", null], ["own", "https://covers.openlibrary.org/b/id/1-L.jpg"],
  ]);
});

test("new families get the starting books with their covers", () => {
  const editions = starterBooks().flatMap((w) => w.editions);
  assert.equal(editions.filter((e) => e.coverUrl).length, 42);
});
