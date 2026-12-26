import { test } from "node:test";
import assert from "node:assert/strict";
import { BOOKS, ROWS } from "./books.js";
import { createCatalogue } from "./catalogue.js";
import type { NewWork } from "./works.js";
import { ADMIN_KEY, setup } from "./testing.js";

const start = async (proposals = BOOKS) => {
  const s = await setup((db) => ({ catalogue: createCatalogue(db, proposals) }));
  const admin = s.client("", { "X-Admin-Key": ADMIN_KEY });
  const decide = async (id: string, status: string) => {
    const res = await admin(`/api/admin/catalogue/${id}/status`, "PUT", { status });
    assert.equal(res.status, 200);
    return res.body;
  };
  await admin("/api/admin/catalogue");
  return { ...s, admin, decide };
};
const titles = async (send: Awaited<ReturnType<Awaited<ReturnType<typeof setup>>["family"]>>["send"]) =>
  (await send("/api/works")).body.map((w: any) => w.editions[0].title);

test("the proposals are different, well-formed books, and the first hundred keep their ids", () => {
  assert.equal(new Set(BOOKS.map((b) => b.id)).size, BOOKS.length);
  assert.deepEqual([ROWS.length, BOOKS[0].id, BOOKS[99].id], [100, "un-poco-perdido", "el-principito"]);
  for (const { work } of BOOKS) {
    assert.ok(work.author && work.editions.length && work.ageMin! < work.ageMax!, work.editions[0].title);
    assert.equal(work.dna!.source, "estimate");
  }
});

test("families see a book only once it has been approved", async () => {
  const { family, admin, decide } = await start();
  const a = await family("A");
  const list = (await admin("/api/admin/catalogue")).body;
  assert.equal(list.length, BOOKS.length);
  assert.ok(list.every((b: any) => b.status === "pending"));
  assert.deepEqual(await titles(a.send), []);

  assert.equal((await decide("matilda", "approved")).status, "approved");
  assert.deepEqual(await titles(a.send), ["Matilda"]);
  const b = await family("B");
  await decide("zog", "approved");
  assert.deepEqual(await titles(b.send), ["Matilda", "Zog"]);
  assert.deepEqual(await titles(a.send), ["Matilda", "Zog"]);
  assert.notEqual((await a.send("/api/works")).body[0].id, (await b.send("/api/works")).body[0].id, "each family has its own copy");
});

test("two requests at once show each book once, and a deleted one does not come back", async () => {
  const { family, decide } = await start();
  const { send } = await family();
  await decide("matilda", "approved");
  const [one, two] = await Promise.all([send("/api/works"), send("/api/works")]);
  assert.deepEqual([one.status, two.status], [200, 200]);
  const [work] = (await send("/api/works")).body;
  assert.equal((await send("/api/works")).body.length, 1);
  assert.equal(work.editions.length, 2);
  await send(`/api/works/${work.id}`, "DELETE");
  await decide("zog", "approved");
  assert.deepEqual(await titles(send), ["Zog"]);
});

test("a book the family already has is not repeated", async () => {
  const { family, decide } = await start();
  const { send } = await family();
  await send("/api/works", "POST", { author: "Roald Dahl", edition: { title: "MATILDA", language: "es" } });
  await decide("matilda", "approved");
  assert.deepEqual(await titles(send), ["MATILDA"]);
});

test("withdrawing a book removes it only from families that have not used it", async () => {
  const { family, decide } = await start();
  const [a, b] = [await family("A"), await family("B")];
  await decide("matilda", "approved");
  const [work] = (await a.send("/api/works")).body;
  assert.deepEqual(await titles(b.send), ["Matilda"]);
  const child = (await a.send("/api/children", "POST", { nickname: "Leo", birthYear: 2018, languages: { es: { exposure: "dominant", reading: "starting" }, en: { exposure: "regular", reading: "notYet" } } })).body;
  await a.send(`/api/children/${child.id}/feedback/${work.id}`, "PUT", { saved: true });
  assert.equal((await decide("matilda", "rejected")).status, "rejected");
  assert.deepEqual(await titles(a.send), ["Matilda"]);
  assert.deepEqual(await titles(b.send), []);
  await decide("matilda", "approved");
  assert.deepEqual([await titles(a.send), await titles(b.send)], [["Matilda"], ["Matilda"]]);
});

test("ages and description can be corrected until the book is approved, and only by the administrator", async () => {
  const { family, admin, decide } = await start();
  const { send } = await family();
  const fix = (body: object) => admin("/api/admin/catalogue/zog", "PATCH", body);
  const { body } = await fix({ ageMin: 4, ageMax: null });
  assert.deepEqual([body.ageMin, body.ageMax, body.editions.length], [4, null, 2]);
  assert.equal((await fix({ ageMin: 9, ageMax: 2 })).body.code, "ageOrder");
  await admin("/api/admin/catalogue");
  await decide("zog", "approved");
  assert.equal((await send("/api/works")).body[0].ageMin, 4, "the correction is kept and delivered");
  assert.equal((await fix({ ageMin: 5 })).body.ageMin, 5);
  assert.equal((await send("/api/works")).body[0].ageMin, 5, "also once approved");
  assert.equal((await admin("/api/admin/catalogue/nope/status", "PUT", { status: "approved" })).status, 404);
  assert.equal((await admin("/api/admin/catalogue/zog/status", "PUT", { status: "x" })).body.code, "invalid");
  for (const [path, method] of [["", "GET"], ["/zog", "PATCH"], ["/zog/status", "PUT"]]) {
    assert.equal((await send(`/api/admin/catalogue${path}`, method, method === "GET" ? undefined : { status: "rejected" })).status, 401);
  }
});

test("nothing is stored for a family that has not accepted", async () => {
  const { accounts, client, login, decide, db } = await start();
  await decide("zog", "approved");
  const send = client(await login(await accounts.create("Nueva")));
  assert.equal((await send("/api/works")).body.code, "consent");
  assert.equal(await db.prepare("SELECT count(*) AS n FROM works").first("n"), 0);
});

/** As many made-up books as asked for. */
const many = (n: number) => Array.from({ length: n }, (_, i) => {
  const { work } = BOOKS[i % BOOKS.length];
  return { id: `book-${i}`, work: { ...work, author: `Autora ${i}`, editions: [{ ...work.editions[0], title: `Libro ${i}` }] } satisfies NewWork };
});

test("many are approved in one request, and only those still waiting", async () => {
  const { family, admin, decide } = await start();
  const a = await family("A");
  await decide("matilda", "approved");
  await decide("zog", "rejected");
  const approve = (ids: unknown) => admin("/api/admin/catalogue/approve", "POST", { ids });
  const { body } = await approve(["frederick", "matilda", "zog", "nope", "frederick", "el-punto"]);
  assert.deepEqual(body.approved.sort(), ["el-punto", "frederick"]);
  assert.deepEqual(await titles(a.send), ["El punto", "Frederick", "Matilda"]);
  const list = (await admin("/api/admin/catalogue")).body;
  assert.equal(list.find((b: any) => b.id === "zog").status, "rejected");
  assert.deepEqual([await approve([]), await approve("zog"), await approve([1]), await approve(Array(2001).fill("zog"))].map((r) => r.status), [400, 400, 400, 400]);
  assert.equal((await a.send("/api/admin/catalogue/approve", "POST", { ids: ["zog"] })).status, 401);
});

const child = { nickname: "Leo", birthYear: 2020, languages: { es: { exposure: "dominant", reading: "starting" }, en: { exposure: "regular", reading: "notYet" } } };

test("approved books are there at once, and nothing is written for a family until it uses one", async () => {
  const { family, admin, db } = await start(many(300));
  const { send } = await family("A", true);
  const count = async (table: string) => (await db.prepare(`SELECT count(*) AS n FROM ${table}`).first<{ n: number }>())!.n;
  assert.equal((await send("/api/works")).body.length, 28);
  await admin("/api/admin/catalogue/approve", "POST", { ids: many(300).map((b) => b.id) });
  const all = (await send("/api/works")).body;
  assert.equal(all.length, 328);
  assert.equal(new Set(all.map((w: any) => w.id)).size, 328);
  assert.deepEqual([await count("works"), await count("editions")], [0, 0]);

  const book = all.find((w: any) => w.editions[0].title === "Libro 7");
  assert.deepEqual((await send(`/api/works/${book.id}`)).body, book);
  const kid = (await send("/api/children", "POST", child)).body;
  const said = await Promise.all([{ saved: true }, { rating: "loved" }].map((p) => send(`/api/children/${kid.id}/feedback/${book.id}`, "PUT", p)));
  assert.deepEqual(said.map((r) => r.status), [200, 200]);
  assert.deepEqual([await count("works"), await count("editions")], [1, book.editions.length]);
  assert.deepEqual((await send(`/api/works/${book.id}`)).body, book, "the same book, with the same ids");
  assert.equal((await send("/api/works")).body.length, 328);
});

test("every way of writing about a shared book gives the family its own, and only that family", async () => {
  const { family, decide } = await start();
  const [a, b] = [await family("A"), await family("B")];
  await decide("zog", "approved");
  const zog = async (send: typeof a.send) => (await send("/api/works")).body[0];
  const mine = await zog(a.send);
  const [es] = mine.editions;
  assert.equal((await a.send(`/api/works/${mine.id}/editions/${es.id}`, "PATCH", { owned: true })).status, 200);
  assert.deepEqual([(await zog(a.send)).editions[0].owned, (await zog(b.send)).editions[0].owned], [true, false]);
  const theirs = await zog(b.send);
  assert.equal((await b.send(`/api/works/${theirs.id}`, "PATCH", { notes: "Nuestra" })).status, 200);
  assert.deepEqual([(await zog(a.send)).notes, (await zog(b.send)).notes], [null, "Nuestra"]);
  assert.equal((await b.send(`/api/works/${mine.id}`)).status, 404, "another family's id is no book");
  assert.equal((await b.send(`/api/works/${mine.id}`, "PATCH", { notes: "x" })).status, 404);
  const added = await a.send(`/api/works/${mine.id}/editions`, "POST", { title: "Zog otra", language: "en" });
  assert.equal(added.body.editions.length, 3);
});

test("an edition taken away, or a book removed, stays that way", async () => {
  const { family, decide } = await start();
  const { send } = await family();
  await decide("zog", "approved");
  const [work] = (await send("/api/works")).body;
  assert.equal((await send(`/api/works/${work.id}/editions/${work.editions[1].id}`, "DELETE")).status, 200);
  assert.equal((await send("/api/works")).body[0].editions.length, 1);
  assert.equal((await send(`/api/works/${work.id}`, "DELETE")).status, 204);
  assert.deepEqual(await titles(send), []);
  assert.equal((await send(`/api/works/${work.id}`)).status, 404);
});

test("a shared favourite and the day's books are kept as the family's own", async () => {
  const { family, admin, db } = await start(many(40));
  const { send } = await family();
  await admin("/api/admin/catalogue/approve", "POST", { ids: many(40).map((b) => b.id) });
  const [first] = (await send("/api/works")).body;
  const kid = (await send("/api/children", "POST", { ...child, favouriteWorkIds: [first.id] })).body;
  assert.deepEqual(kid.favouriteWorkIds, [first.id]);
  const dealt = (await send(`/api/children/${kid.id}/today`)).body;
  assert.ok(dealt.length > 0);
  const kept = (await db.prepare("SELECT id FROM works").all<{ id: string }>()).results.map((r) => r.id).sort();
  assert.deepEqual(kept, [...new Set([first.id, ...dealt.map((d: any) => d.workId)])].sort());
  assert.deepEqual((await send(`/api/children/${kid.id}/today`)).body.map((d: any) => d.workId), dealt.map((d: any) => d.workId));
  assert.equal((await send("/api/works")).body.length, 40);
});

test("the family's own books are listed in their place among the shared ones", async () => {
  const { family, admin } = await start(many(30));
  const { send } = await family("A", true);
  await admin("/api/admin/catalogue/approve", "POST", { ids: many(30).map((b) => b.id) });
  for (const title of ["Ábaco propio", "Libro 15 bis", "Zzz"]) await send("/api/works", "POST", { edition: { title, language: "es" } });
  const listed = await titles(send);
  assert.equal(listed.length, 28 + 30 + 3);
  assert.deepEqual(listed, [...listed].sort(new Intl.Collator("es").compare));
});

test("a correction reaches every family's row, except what the family wrote itself", async () => {
  const { family, admin, decide } = await start();
  const families = [await family("A"), await family("B"), await family("C"), await family("D")];
  await admin("/api/admin/catalogue");
  await decide("matilda", "approved");
  const [untouched, noted, rewritten, reported] = families;
  const book = async (f: (typeof families)[number]) => (await f.send("/api/works")).body[0];
  await noted.send(`/api/works/${(await book(noted)).id}`, "PATCH", { notes: "Regalo de la abuela" });
  await rewritten.send(`/api/works/${(await book(rewritten)).id}`, "PATCH", { plot: { es: "Lo nuestro.", en: null, source: "parent" } });
  await reported.send(`/api/works/${(await book(reported)).id}/plot-problem`, "PUT", { problem: "wrong" });
  const was = await book(reported);
  const traits = { ...was.dna.traits, intensity: 3 };
  const fix = (es: string) => admin("/api/admin/catalogue/matilda", "PATCH", { ageMin: 7, ageMax: 11, dna: { ...was.dna, traits }, plot: { ...was.plot, es, problem: undefined } });

  assert.equal((await fix(was.plot.es)).status, 200);
  assert.equal((await book(reported)).plot.problem, "wrong", "the words are the same, so the report stands");
  await fix("Corregido.");
  for (const f of [untouched, noted, reported]) {
    const now = await book(f);
    assert.deepEqual([now.ageMin, now.dna.traits.intensity, now.plot.es], [7, 3, "Corregido."]);
  }
  assert.equal((await book(noted)).notes, "Regalo de la abuela");
  assert.equal((await book(reported)).plot.problem ?? null, null);
  assert.equal((await book(rewritten)).plot.es, "Lo nuestro.");
});
