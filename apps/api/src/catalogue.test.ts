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

test("two requests at once deliver each book once, and a deleted one does not come back", async () => {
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
  assert.equal((await fix({ ageMin: 5 })).status, 404);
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

test("many books arrive over several requests, each of them once", async () => {
  const { family, admin, db } = await start(many(200));
  const { send } = await family();
  await send("/api/works", "POST", { author: "Autora 3", edition: { title: "Libro 3", language: "es" } });
  await admin("/api/admin/catalogue/approve", "POST", { ids: many(200).map((b) => b.id) });
  const counts: number[] = [];
  for (let i = 0; i < 5; i++) counts.push((await send("/api/works")).body.length);
  assert.ok(counts[0] < 100 && counts[0] < counts[1], `${counts}`);
  assert.equal(counts[4], 200);
  assert.equal(new Set(await titles(send)).size, 200);
  assert.equal(await db.prepare("SELECT count(*) AS n FROM editions").first("n"), 200);
  assert.equal((await send("/api/session")).body.family.behind, false);
});

test("a delivery that fails does not get in the way, and is completed later", async () => {
  const { family, admin, db } = await start(many(100));
  const { send } = await family();
  await admin("/api/admin/catalogue/approve", "POST", { ids: many(100).map((b) => b.id) });
  // The books are written but the note that they were is not, as when a limit is reached halfway.
  await db.prepare("CREATE TRIGGER full BEFORE UPDATE OF catalogue_seen ON families BEGIN SELECT raise(ABORT, 'limit'); END").run();
  const some = (await send("/api/works")).body.length;
  assert.ok(some > 0 && some < 100);
  assert.equal((await send("/api/works")).body.length, some);
  await db.prepare("DROP TRIGGER full").run();
  await db.prepare("CREATE TRIGGER full BEFORE INSERT ON editions BEGIN SELECT raise(ABORT, 'limit'); END").run();
  await send("/api/works");
  assert.equal((await send("/api/works")).status, 200);
  assert.equal(await db.prepare("SELECT count(*) AS n FROM works").first("n"), some, "never a book without its editions");
  await db.prepare("DROP TRIGGER full").run();
  await send("/api/works");
  assert.equal(new Set(await titles(send)).size, 100);
  assert.equal(await db.prepare("SELECT count(*) AS n FROM editions").first("n"), 100);
});
