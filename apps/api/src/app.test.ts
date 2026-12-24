import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./app.js";
import { createBookStore } from "./books.js";
import { openDatabase } from "./db.js";

const setup = () => createApp(createBookStore(openDatabase(":memory:")));
const json = (body: unknown, method = "POST") => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

test("creates, reads, updates and deletes a book", async () => {
  const app = setup();
  const created = await app.request("/api/books", json({ title: "El Gruffalo", language: "es", ageMin: 3, ageMax: 6 }));
  assert.equal(created.status, 201);
  const book = await created.json();
  assert.equal(book.title, "El Gruffalo");
  assert.equal(book.author, null);
  assert.equal(book.ageMax, 6);

  const got = await app.request(`/api/books/${book.id}`);
  assert.equal(got.status, 200);

  const patched = await app.request(`/api/books/${book.id}`, json({ author: "Julia Donaldson" }, "PATCH"));
  const updated = await patched.json();
  assert.equal(updated.author, "Julia Donaldson");
  assert.equal(updated.title, "El Gruffalo", "PATCH keeps untouched fields");

  const deleted = await app.request(`/api/books/${book.id}`, { method: "DELETE" });
  assert.equal(deleted.status, 204);
  assert.equal((await app.request(`/api/books/${book.id}`)).status, 404);
});

test("searches by title and author, case-insensitively, with literal wildcards", async () => {
  const app = setup();
  for (const b of [
    { title: "The Gruffalo", author: "Julia Donaldson", language: "en" },
    { title: "Operación 50%", author: "Autor", language: "es" },
    { title: "Otro libro", language: "es" },
  ]) await app.request("/api/books", json(b));

  const byTitle = await (await app.request("/api/books?q=gruff")).json();
  assert.deepEqual(byTitle.map((b: { title: string }) => b.title), ["The Gruffalo"]);

  const byAuthor = await (await app.request("/api/books?q=DONALDSON")).json();
  assert.equal(byAuthor.length, 1);

  const literal = await (await app.request("/api/books?q=50%25")).json();
  assert.equal(literal.length, 1);
  const bareWildcard = await (await app.request("/api/books?q=%25")).json();
  assert.deepEqual(
    bareWildcard.map((b: { title: string }) => b.title),
    ["Operación 50%"],
    "a bare % must match only titles containing a literal %, not every row",
  );
});

test("rejects invalid input with 400 and a readable message", async () => {
  const app = setup();
  const cases: [unknown, string][] = [
    [{ language: "en" }, "title is required"],
    [{ title: "X", language: "fr" }, 'language must be "en" or "es"'],
    [{ title: "X", language: "en", ageMin: 9, ageMax: 4 }, "ageMin cannot be greater than ageMax"],
    [{ title: "X", language: "en", ageMin: 2.5 }, "ageMin must be a whole number from 0 to 18"],
  ];
  for (const [body, message] of cases) {
    const res = await app.request("/api/books", json(body));
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal((await res.json()).error, message);
  }
  const badJson = await app.request("/api/books", { method: "POST", body: "{nope" });
  assert.equal(badJson.status, 400);
});

test("returns 404 for unknown books", async () => {
  const app = setup();
  assert.equal((await app.request("/api/books/missing", json({ title: "X", language: "en" }, "PATCH"))).status, 404);
  assert.equal((await app.request("/api/books/missing", { method: "DELETE" })).status, 404);
});
