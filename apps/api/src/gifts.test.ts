import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./testing.js";

const profile = {
  nickname: "Leo", birthYear: new Date().getFullYear() - 5, interests: [], styles: [], notes: "SECRETO",
  languages: { es: { exposure: "dominant", reading: "starting" }, en: { exposure: "regular", reading: "notYet" } },
};
async function start() {
  const s = await setup();
  const { send, id, link } = await s.family("Familia Privada", true);
  const child = (await send("/api/children", "POST", profile)).body;
  const works = (await send("/api/works")).body.filter((w: any) => !w.editions.some((e: any) => e.owned));
  const want = (work: any, saved = true, who = child.id) => send(`/api/children/${who}/feedback/${work.id}`, "PUT", { saved });
  const open = (token: string) => s.client("", { "X-Gift-List": token })("/api/gift");
  const gift = `/api/children/${child.id}/gift`;
  return { ...s, send, id, link, child, works, want, open, gift };
}

test("a gift list shows the nickname and the wanted books, and nothing else", async () => {
  const { send, works: [a, b, c], want, open, gift, child, id } = await start();
  await want(a);
  await want(b);
  assert.equal((await send(gift)).body.token, null, "off until asked for");
  const { token } = (await send(gift, "PUT")).body;
  assert.equal((await send(gift, "PUT")).body.token, token, "the same link every time");
  assert.equal((await send(gift)).body.token, token);

  const res = await open(token);
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ["books", "nickname"]);
  assert.equal(res.body.nickname, "Leo");
  assert.equal(res.body.books.length, 2);
  assert.deepEqual(Object.keys(res.body.books[0]).sort(), ["author", "coverUrl", "isbn", "language", "title"]);
  const text = JSON.stringify(res.body);
  for (const secret of ["SECRETO", "Privada", child.id, id, a.id, String(profile.birthYear)]) assert.ok(!text.includes(secret), secret);

  await want(c);
  await want(a, false);
  assert.equal((await open(token)).body.books.length, 2, "follows the family's list");
  await send(`/api/works/${b.id}/editions/${b.editions[0].id}`, "PATCH", { ...b.editions[0], owned: true });
  assert.equal((await open(token)).body.books.length, 1, "leaves once it is at home");
});

test("another child's wishes stay out", async () => {
  const { send, works: [a, b], want, open, gift } = await start();
  const other = (await send("/api/children", "POST", { ...profile, nickname: "Grace" })).body;
  await want(a);
  await want(b, true, other.id);
  const { token } = (await send(gift, "PUT")).body;
  const { body } = await open(token);
  assert.equal(body.books.length, 1);
  assert.ok(!JSON.stringify(body).includes("Grace"));
});

test("a link stops at once when switched off, and a new one is different", async () => {
  const { send, open, gift } = await start();
  const { token } = (await send(gift, "PUT")).body;
  assert.equal((await send(gift, "DELETE")).status, 204);
  assert.equal((await open(token)).status, 404);
  const next = (await send(gift, "PUT")).body.token;
  assert.notEqual(next, token);
  assert.equal((await open(token)).status, 404);
  assert.equal((await open(next)).status, 200);
});

test("the link opens only the list, and wrong ones open nothing", async () => {
  const { send, client, open, gift, link, child, db, family } = await start();
  const { token } = (await send(gift, "PUT")).body;
  for (const wrong of ["", "null", "x".repeat(5000), link, child.id, token.slice(1)]) assert.equal((await open(wrong)).status, 404);
  assert.equal((await client("", { "X-Gift-List": token })("/api/children")).status, 401);
  assert.equal((await client()("/api/session", "POST", { link: token })).status, 401);
  assert.equal((await client()(gift)).status, 401);
  const stranger = await family("Otra");
  for (const method of ["GET", "PUT", "DELETE"]) assert.equal((await stranger.send(gift, method)).status, 404);
  assert.equal((await open(token)).status, 200);
  await db.prepare("UPDATE families SET consent_version = 1").run();
  assert.equal((await open(token)).status, 404, "closed until the family accepts the current privacy text");
});

test("deleting the child or the family closes the link", async () => {
  const { send, open, gift, child, db } = await start();
  const { token } = (await send(gift, "PUT")).body;
  await send(`/api/children/${child.id}`, "DELETE");
  assert.equal((await open(token)).status, 404);
  const other = (await send("/api/children", "POST", profile)).body;
  await send(`/api/children/${other.id}/gift`, "PUT");
  await send("/api/family", "DELETE");
  assert.equal(await db.prepare("SELECT count(*) AS n FROM gift_lists").first("n"), 0);
});
