import { test } from "node:test";
import assert from "node:assert/strict";
import { merge, toFile } from "../scripts/merge-books.mjs";
import { moreWork, type MoreBook } from "./books.js";
import more from "./more.json" with { type: "json" };

const plot = { es: "Una niña encuentra un botón rojo en el bosque y quiere saber de quién es.", en: "A girl finds a red button in the wood and wants to know whose it is." };
const book = (change: object = {}) => ({
  seeds: [1], es: "El botón rojo", en: null, original: "es", author: "Ana Prueba", illustrator: null, ages: [3, 6], genre: "story", format: "readAloud",
  topics: ["nature"], themes: ["curiosity"], traits: "110111120", plot, isbn: { es: null, en: null }, cover: { es: null, en: null }, source: "openlibrary", ...change,
});
const run = (books: unknown[], current: unknown[] = []) => merge(current, [{ from: "a.json", books }]);
const ISBN = "9788494047978"; // Un poco perdido, already ours
const FREE = "9788408000006";

test("a book becomes a proposal with its plot, ISBN and cover", () => {
  const { books, report } = run([book({ en: "The Red Button", isbn: { es: "978-84-08-00000-6", en: null }, cover: { es: 12, en: null } })]);
  assert.deepEqual(Object.values(report).flat(), []);
  assert.equal(books[0].id, "el-boton-rojo");
  assert.ok(!("seeds" in books[0]) && !("source" in books[0]));
  const work = moreWork(JSON.parse(toFile(books))[0]);
  assert.deepEqual(work.plot, { ...plot, source: "estimate" });
  assert.deepEqual(work.editions.map((e) => [e.title, e.language, e.isbn, e.coverUrl, e.owned]), [
    ["El botón rojo", "es", FREE, "https://covers.openlibrary.org/b/id/12-L.jpg", false],
    ["The Red Button", "en", null, null, false],
  ]);
});

test("what cannot be used is dropped, and a wrong number only loses the number", () => {
  const { books, report } = run([
    book({ traits: "11011112" }), book({ genre: "novel" }), book({ topics: ["cats"] }), book({ ages: [6, 3] }), book({ author: " " }), book({ es: null }),
    book({ plot: { es: plot.es } }), book({ es: "x".repeat(201) }), null, "x",
    book({ isbn: { es: "9788408000007", en: FREE } }),
    book({ es: "Otro", isbn: { es: ISBN, en: null } }),
    book({ es: "Uno", cover: { es: 5, en: null } }), book({ es: "Dos", cover: { es: 5, en: null } }),
  ]);
  assert.equal(report.invalid.length, 10);
  assert.deepEqual(books.map((b) => b.id), ["dos", "el-boton-rojo", "otro", "uno"]);
  assert.ok(books.every((b) => !b.isbn.es && !b.isbn.en && !b.cover.es), "the English ISBN has no English title to go with");
  assert.equal(report.cleaned.length, 4);
});

test("the same book twice is one, with what each entry knew", () => {
  const { books, report } = run([
    book(),
    book({ es: null, en: "The Red Button", isbn: { es: null, en: "9781000000009" }, illustrator: "Eva Prueba" }),
    book({ es: "¡El BOTÓN rojo!", en: "Red Button", author: "Prueba, A.", isbn: { es: FREE, en: null } }),
    book({ author: "Otra Persona" }),
  ]);
  assert.equal(books.length, 2);
  assert.deepEqual([books[0].es, books[0].en, books[0].isbn, books[0].illustrator], ["El botón rojo", "Red Button", { es: FREE, en: "9781000000009" }, "Eva Prueba"]);
  assert.deepEqual(books.map((b) => b.id), ["el-boton-rojo", "el-boton-rojo-otra-persona"], "different books with one title");
  assert.equal(report.joined.length, 1);
});

test("a book the app already has is dropped, saying what ours lacks", () => {
  const { books, report } = run([
    book({ es: "Supergusano", en: "Superworm", author: "Julia Donaldson" }),
    book({ es: null, en: "The gruffalo", author: "Donaldson" }),
    book({ es: "Matilda", author: "Otra Persona" }),
  ]);
  assert.deepEqual(books.map((b) => b.id), ["matilda-otra-persona"], "never the id of one of ours");
  assert.match(report.known[0], /Ours lacks: es title «Supergusano»/);
  assert.equal(report.known.length, 2);
});

test("books already added keep their id and place, whatever comes later", () => {
  const first = run([book({ es: null, en: "The Red Button" }), book({ es: "Zeta" })]).books;
  const again = run([book({ en: "The Red Button" }), book({ es: "Alfa", id: "zeta" })], first).books;
  assert.deepEqual(again.map((b) => [b.id, b.es]), [["alfa", "Alfa"], ["the-red-button", "El botón rojo"], ["zeta", "Zeta"]]);
  assert.equal(toFile(run([], again).books), toFile(again), "running it again changes nothing");
  assert.equal(toFile(again).split("\n").length, again.length + 3);
});

test("likely repeats that nobody can be sure of are pointed out", () => {
  const { books, report } = run([book(), book({ es: "El botón rojo: un cuento" }), book({ es: null, en: "The Crimson Button" })]);
  assert.equal(books.length, 3);
  assert.equal(report.doubts.length, 2);
  assert.match(report.doubts[1], /Only in Spanish: El botón rojo, .*Only in English: The Crimson Button/);
});

test("more.json is exactly what the script would write", () => {
  const { books, report } = merge(more as unknown as MoreBook[], []);
  assert.equal(toFile(books), toFile(more as unknown as MoreBook[]));
  assert.deepEqual([...report.invalid, ...report.known, ...report.joined, ...report.cleaned], []);
});
