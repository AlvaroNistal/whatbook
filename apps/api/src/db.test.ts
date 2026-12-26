import assert from "node:assert/strict";
import { test } from "node:test";
import { BOOKS } from "./books.js";
import { migrate, type Database } from "./db.js";
import { starterBooks } from "./seed.js";
import { newDatabase } from "./testing.js";

/** As it was before that version, which "migrate" then applies again. */
async function before(db: Database, version: number) {
  await db.batch(["ALTER TABLE works DROP COLUMN plot", "ALTER TABLE ai_books DROP COLUMN plot", "DROP TABLE plot_fixes", "DROP TABLE offers", "DROP TABLE answers", "DROP TABLE family_hidden", "DROP TABLE shared_rev", "ALTER TABLE works DROP COLUMN edited", "DROP TABLE server_errors", "DROP TABLE waitlist", "ALTER TABLE families DROP COLUMN other_language"].map((sql) => db.prepare(sql)));
  await db.prepare("DELETE FROM schema_version WHERE version >= ?").bind(version).run();
}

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
  await before(db, 6);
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

test("books we already had get their plot, in the catalogue and in each family's copy", async () => {
  const db = await newDatabase();
  await before(db, 7);
  await db.prepare("INSERT INTO families (id, name, link_hash, created_at) VALUES ('f', 'F', 'h', '')").run();
  for (const [id, author, title] of [["a", "David McKee", "Elmer"], ["b", "Otra persona", "Elmer"], ["c", "Nadie", "Inventado"]]) {
    await db.batch([
      db.prepare("INSERT INTO works (id, family_id, author) VALUES (?, 'f', ?)").bind(id, author),
      db.prepare("INSERT INTO editions (id, work_id, title, language) VALUES (?1, ?1, ?2, 'es')").bind(id, title),
    ]);
  }
  await db.prepare("INSERT INTO catalogue (id, data) VALUES ('matilda', ?)").bind(JSON.stringify({ author: "Roald Dahl", ageMin: 9, editions: [{ title: "Matilda" }] })).run();
  await migrate(db);
  const { results } = await db.prepare("SELECT id, plot FROM works ORDER BY id").all<{ id: string; plot: string | null }>();
  assert.match(JSON.parse(results[0].plot!).es, /^Elmer es un elefante/);
  assert.deepEqual(results.slice(1).map((r) => r.plot), [null, null], "the same title by someone else is another book");
  const matilda = JSON.parse((await db.prepare("SELECT data FROM catalogue").first<{ data: string }>())!.data);
  assert.equal(matilda.ageMin, 9);
  assert.equal(matilda.plot.source, "estimate");
});

test("our own books say what they are about, in both languages", () => {
  const all = [...starterBooks(), ...BOOKS.map((b) => b.work)];
  assert.deepEqual(all.filter((w) => !w.plot?.es || !w.plot.en).map((w) => w.editions[0].title), ["Ponte en mi lugar"]);
});
