import { test } from "node:test";
import assert from "node:assert/strict";
import { BOOKS } from "./books.js";
import { ADMIN_KEY, setup } from "./testing.js";

const start = async () => {
  const s = await setup();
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

test("the first batch is a hundred different, well-formed books", () => {
  assert.equal(BOOKS.length, 100);
  assert.equal(new Set(BOOKS.map((b) => b.id)).size, 100);
  for (const { work } of BOOKS) {
    assert.ok(work.author && work.editions.length && work.ageMin! < work.ageMax!, work.editions[0].title);
    assert.equal(work.dna!.source, "estimate");
  }
});

test("families see a book only once it has been approved", async () => {
  const { family, admin, decide } = await start();
  const a = await family("A");
  const list = (await admin("/api/admin/catalogue")).body;
  assert.equal(list.length, 100);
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
