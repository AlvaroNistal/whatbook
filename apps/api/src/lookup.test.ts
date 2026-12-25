import { test } from "node:test";
import assert from "node:assert/strict";
import { createLookup } from "./lookup.js";

const OL = "openlibrary.org";
const edition = { title: "El grúfalo", language: ["spa"], publisher: ["Bruño"], isbn: ["8469667726", "9788469667729"], cover_i: 7 };
const docs = (...editions: object[]) => ({ docs: [{ author_name: ["Julia Donaldson"], editions: { docs: editions } }] });
const volume = { volumeInfo: { title: "Elmer", authors: ["David McKee"], language: "es", imageLinks: { thumbnail: "http://books.google.com/x" } } };

/** Fakes both catalogues: each entry is a body, or an Error to throw. */
function setup(answers: { ol: (object | Error)[]; google?: (object | Error)[] }, googleKey?: string) {
  const calls: { url: URL; headers: Record<string, string> }[] = [];
  const fake = async (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url: new URL(url), headers: init.headers });
    const queue = new URL(url).host === OL ? answers.ol : (answers.google ?? [{}]);
    const next = queue.length > 1 ? queue.shift()! : queue[0];
    if (next instanceof Error) throw next;
    return Response.json(next);
  };
  return { calls, lookup: createLookup({ fetch: fake as never, openLibraryGapMs: 0, googleKey }) };
}

test("looks up an ISBN in Open Library and remembers it", async () => {
  const { lookup, calls } = setup({ ol: [docs(edition)] });
  const [book] = await lookup("978-84-696-6772-9");
  assert.deepEqual(book, {
    source: "openLibrary", title: "El grúfalo", author: "Julia Donaldson", language: "es", publisher: "Bruño",
    isbn: "9788469667729", coverUrl: "https://covers.openlibrary.org/b/id/7-L.jpg",
  });
  assert.equal(calls[0].url.searchParams.get("q"), "isbn:9788469667729");
  await lookup("9788469667729");
  assert.equal(calls.length, 1);
});

test("leaves an unknown language open and skips other languages", async () => {
  const { lookup } = setup({ ol: [docs({ title: "Sin idioma" }, { title: "En català", language: ["cat"] })] });
  assert.deepEqual((await lookup("algo")).map((b) => [b.title, b.language]), [["Sin idioma", null]]);
});

test("falls back to Google Books with the key", async () => {
  const { lookup, calls } = setup({ ol: [{ docs: [] }], google: [{ items: [volume] }] }, "secret");
  const [book] = await lookup("elmer mckee");
  assert.equal(book.source, "googleBooks");
  assert.equal(book.coverUrl, "https://books.google.com/x");
  assert.equal(calls[1].headers["X-Goog-Api-Key"], "secret");
  assert.ok(!calls[1].url.href.includes("secret"));
  assert.equal(calls[1].url.searchParams.get("country"), "ES");
});

test("after Open Library fails, the next lookups go straight to Google", async () => {
  const { lookup, calls } = setup({ ol: [new Error("reset")], google: [{ items: [volume] }] });
  await lookup("elmer");
  await Promise.all(["uno", "dos", "tres"].map(lookup));
  assert.equal(calls.filter((c) => c.url.host === OL).length, 2, "one try and one retry, then none");
});

test("retries a dropped connection and tells failure from no result", async () => {
  const dropped = new Error("reset");
  assert.equal((await setup({ ol: [dropped, docs(edition)] }).lookup("grúfalo")).length, 1);
  assert.deepEqual(await setup({ ol: [{ docs: [] }], google: [dropped] }).lookup("nada"), []);
  await assert.rejects(setup({ ol: [dropped], google: [dropped] }).lookup("nada"), { code: "lookup" });
  await assert.rejects(setup({ ol: [{}] }).lookup("9788469667720"), { code: "isbn" });
});

test("a mistake in the catalogue does not stop a book from being added", async () => {
  const { lookup } = setup({ ol: [docs({ title: "x".repeat(300), language: ["spa"], isbn: ["9788469667720"] })] });
  const [book] = await lookup("algo raro");
  assert.deepEqual([book.title.length, book.isbn], [200, null]);
});

test("says that it could not look, rather than that the book does not exist", async () => {
  const { lookup } = setup({ ol: [new Error("down")], google: [{ items: [] }] }, "secret");
  await assert.rejects(lookup("elmer"), { code: "lookup" });
});

test("puts what the parent typed first, and drops what has nothing to do with it", async () => {
  const doc = (title: string, author: string | null, language: string, edition_count = 1) =>
    ({ ...(author && { author_name: [author] }), edition_count, editions: { docs: [{ title, language: [language] }] } });
  const { lookup, calls } = setup({ ol: [{ docs: [
    doc("Dog Man and Cat Kid", "Dav Pilkey", "eng"), doc("Something Else", "Nobody", "eng"), doc("Dog Man", null, "eng"),
    doc("Dog man", "Dav Pilkey", "eng", 9), doc("Dog Man", "Dav Pilkey", "eng"),
  ] }] });
  assert.deepEqual((await lookup("dog man")).map((b) => [b.title, b.author]),
    [["Dog man", "Dav Pilkey"], ["Dog Man", null], ["Dog Man and Cat Kid", "Dav Pilkey"]]);
  assert.equal(calls.length, 1);
});

test("does not trust a language that contradicts the title", async () => {
  const { lookup } = setup({ ol: [docs({ title: "Vamos a cazar un oso", language: ["eng"] })] });
  assert.equal((await lookup("vamos a cazar un oso"))[0].language, null);
});

test("asks the second catalogue too when a typo leaves the first without a good match", async () => {
  const { lookup } = setup({ ol: [docs({ title: "Otra cosa" })], google: [{ items: [volume] }] }, "secret");
  assert.ok((await lookup("elmmer")).some((b) => b.title === "Elmer"));
});
