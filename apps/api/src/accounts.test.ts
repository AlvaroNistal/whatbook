import { test } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "./db.js";
import { ADMIN_KEY, setup } from "./testing.js";

const languages = { es: { exposure: "dominant", reading: "starting" }, en: { exposure: "regular", reading: "notYet" } };
const child = (nickname: string) => ({ nickname, birthYear: new Date().getFullYear() - 5, languages });

test("a private link logs in; nothing else does", async () => {
  const { client, accounts, login } = await setup();
  const anyone = client();
  for (const [path, method] of [["/api/works", "GET"], ["/api/children", "GET"], ["/api/export", "GET"], ["/api/family", "DELETE"], ["/api/scan", "POST"], ["/api/lookup?q=x", "GET"], ["/api/consent", "POST"], ["/api/features", "GET"]]) {
    assert.deepEqual(await anyone(path, method, method === "POST" ? {} : undefined).then((r) => [r.status, r.body.code]), [401, "login"], path);
  }
  assert.equal((await anyone("/api/session")).body.family, null);
  assert.equal((await anyone("/api/session", "POST", { link: "wrong" })).body.code, "link");
  assert.equal((await anyone("/api/session", "POST", {})).body.code, "link");

  const link = await accounts.create("Uno");
  const res = await anyone("/api/session", "POST", { link });
  assert.match(res.cookie!, /^__Host-session=[\w-]{43};.*HttpOnly.*Secure.*SameSite=Lax/);
  const send = client(await login(link));
  assert.equal((await send("/api/session")).body.family.name, "Uno");
  assert.equal((await client(`__Host-session=${link}`)("/api/session")).body.family, null, "the link itself is not a session");
  await send("/api/session", "DELETE");
  assert.equal((await send("/api/works")).body.code, "login", "logging out ends the session on the server");
});

test("nothing can be saved before a parent accepts", async () => {
  const { client, accounts, login, db } = await setup();
  const send = client(await login(await accounts.create("Uno")));
  assert.deepEqual(await send("/api/children", "POST", child("Leo")).then((r) => [r.status, r.body.code]), [403, "consent"]);
  assert.equal((await send("/api/consent", "POST", { accept: "yes" })).body.code, "consent");
  assert.equal((await db.prepare("SELECT count(*) AS n FROM works").first<{ n: number }>())!.n, 0);

  assert.equal((await send("/api/consent", "POST", { accept: true })).status, 204);
  await send("/api/consent", "POST", { accept: true });
  const works = (await send("/api/works")).body;
  assert.equal(works.length, 28, "starts with suggestions, added once");
  assert.ok(works.every((w: any) => w.editions.every((e: any) => !e.owned)), "none of them marked as at home");
  assert.deepEqual((await send("/api/children")).body, []);
});

test("a family can never see or change another family's data", async () => {
  const { family } = await setup();
  const a = await family("Uno");
  const b = await family("Dos");
  const work = (await a.send("/api/works", "POST", { notes: "privado", edition: { title: "Elmer", language: "es" } })).body;
  const kid = (await a.send("/api/children", "POST", child("Leo"))).body;
  const own = (await b.send("/api/works", "POST", { edition: { title: "Otro", language: "es" } })).body;
  const ownKid = (await b.send("/api/children", "POST", { ...child("Grace"), favouriteWorkIds: [work.id] })).body;
  assert.deepEqual(ownKid.favouriteWorkIds, []);

  const e = work.editions[0].id;
  const attempts: [string, string, object?][] = [
    [`/api/works/${work.id}`, "GET"], [`/api/works/${work.id}`, "PATCH", { notes: "x" }], [`/api/works/${work.id}`, "DELETE"],
    [`/api/works/${work.id}/dna`, "POST"], [`/api/works/${work.id}/editions`, "POST", { title: "X", language: "es" }],
    [`/api/works/${work.id}/editions/${e}`, "PATCH", { title: "X" }], [`/api/works/${work.id}/editions/${e}`, "DELETE"],
    [`/api/works/${own.id}/editions/${e}`, "PATCH", { title: "X" }],
    [`/api/children/${kid.id}`, "GET"], [`/api/children/${kid.id}`, "PATCH", { nickname: "X" }], [`/api/children/${kid.id}`, "DELETE"],
    [`/api/children/${kid.id}/feed`, "GET"], [`/api/children/${kid.id}/feedback/${own.id}`, "PUT", { rating: "loved" }],
    [`/api/children/${ownKid.id}/feedback/${work.id}`, "PUT", { rating: "loved" }],
  ];
  for (const [path, method, body] of attempts) assert.equal((await b.send(path, method, body)).status, 404, `${method} ${path}`);

  // The stores refuse too, without relying on the checks above.
  await b.works.update(work.id, { ...work, notes: "x" }).catch(() => {});
  await b.works.updateEdition(work.id, e, { ...work.editions[0], title: "x" }).catch(() => {});
  await b.works.addEdition(work.id, work.editions[0]).catch(() => {});
  await b.works.removeEdition(work.id, e).catch(() => {});
  await b.works.remove(work.id);
  await b.children.update(kid.id, { ...kid, nickname: "x" });
  await b.children.remove(kid.id);
  assert.deepEqual((await a.send(`/api/works/${work.id}`)).body, work);
  assert.equal((await a.send(`/api/children/${kid.id}`)).body.nickname, "Leo");

  const exported = JSON.stringify((await b.send("/api/export")).body);
  assert.ok(!exported.includes("privado") && !exported.includes("Leo"));
  assert.deepEqual((await b.send("/api/works")).body.map((w: any) => w.id), [own.id]);
});

test("a family can take its data away and delete all of it", async () => {
  const { family, db, login, client } = await setup();
  const a = await family("Uno", true);
  const b = await family("Dos", true);
  const kid = (await a.send("/api/children", "POST", child("Leo"))).body;
  const [work] = (await a.send("/api/works")).body;
  await a.send(`/api/children/${kid.id}/feedback/${work.id}`, "PUT", { rating: "loved" });
  const { body } = await a.send("/api/export");
  assert.deepEqual([body.children[0].nickname, body.books.length, body.feedback[0].rating], ["Leo", 1, "loved"]);
  assert.equal(body.books[0].id, work.id, "only what they have done something with");

  assert.equal((await a.send("/api/family", "DELETE")).status, 204);
  assert.equal((await a.send("/api/works")).body.code, "login");
  assert.equal((await client()("/api/session", "POST", { link: a.link })).body.code, "link");
  for (const table of ["families", "sessions", "works", "editions", "children", "feedback", "family_hidden"]) {
    const { n } = (await db.prepare(`SELECT count(*) AS n FROM ${table}`).first<{ n: number }>())!;
    assert.equal(n, { families: 1, sessions: 1, works: 0, editions: 0, children: 0, feedback: 0, family_hidden: 0 }[table], table);
  }
  assert.equal((await b.send("/api/works")).body.length, 28, "the other family keeps everything");
  assert.ok(await login(b.link));
});

test("only the administrator manages links, and never sees family data", async () => {
  const { client, login, family } = await setup();
  const admin = client("", { "X-Admin-Key": ADMIN_KEY });
  const a = await family("Uno");
  await a.send("/api/children", "POST", child("Leo"));
  for (const wrong of [client(), client("", { "X-Admin-Key": ADMIN_KEY + "x" }), a.send]) {
    assert.deepEqual(await wrong("/api/admin/families").then((r) => [r.status, r.body.code]), [401, "admin"]);
    assert.equal((await wrong("/api/admin/families", "POST", { name: "X" })).status, 401);
  }
  const { body } = await admin("/api/admin/families");
  assert.deepEqual(Object.keys(body.families[0]).sort(), ["consented", "createdAt", "id", "name"]);

  const renewed = (await admin(`/api/admin/families/${a.id}/link`, "POST")).body.link;
  assert.equal((await a.send("/api/works")).body.code, "login", "a new link logs the old devices out");
  assert.equal((await client()("/api/session", "POST", { link: a.link })).body.code, "link");
  assert.equal((await client(await login(renewed))("/api/children")).body[0].nickname, "Leo", "and keeps the data");

  assert.equal((await admin("/api/admin/families", "POST", { name: " " })).body.code, "required");
  assert.equal((await admin(`/api/admin/families/${a.id}`, "DELETE")).status, 204);
  assert.equal((await admin("/api/admin/families/none/link", "POST")).status, 404);
});

test("stays closed until it is set up", async () => {
  const weak = await setup({ adminKey: "short" });
  assert.equal((await weak.client("", { "X-Admin-Key": "short" })("/api/admin/families")).body.code, "setup");
  const nobody = await setup({ contact: undefined });
  assert.equal((await nobody.client("", { "X-Admin-Key": ADMIN_KEY })("/api/admin/families", "POST", { name: "X" })).body.code, "setup");
});

test("expired sessions stop working, and updating the database twice is safe", async () => {
  const { family, db } = await setup();
  const a = await family();
  await Promise.all([migrate(db), migrate(db)]);
  assert.equal((await a.send("/api/works")).status, 200);
  await db.prepare("UPDATE sessions SET expires_at = '2020-01-01'").run();
  assert.equal((await a.send("/api/works")).body.code, "login");
});

test("after the privacy text changes, a family can still leave with its data, and gets no books again", async () => {
  const { family, db } = await setup();
  const a = await family("Uno", true);
  const [first] = (await a.send("/api/works")).body;
  await a.send(`/api/works/${first.id}`, "DELETE");
  await db.prepare("UPDATE families SET consent_version = 1").run();
  assert.deepEqual((await a.send("/api/session")).body.family.returning, true);
  assert.equal((await a.send("/api/works")).body.code, "consent");
  assert.equal((await a.send("/api/export")).body.removedBooks.length, 1);
  await Promise.all([1, 2].map(() => a.send("/api/consent", "POST", { accept: true })));
  assert.equal((await a.send("/api/works")).body.length, 27);
  await db.prepare("UPDATE families SET consent_version = 1").run();
  assert.equal((await a.send("/api/family", "DELETE")).status, 204);
});

test("accepting twice at once adds the starting books once", async () => {
  const { client, accounts, login } = await setup();
  const send = client(await login(await accounts.create("Uno")));
  await Promise.all([1, 2, 3].map(() => send("/api/consent", "POST", { accept: true })));
  assert.equal((await send("/api/works")).body.length, 28);
});

test("sending the same thing again does not create it twice, nor reach another family's", async () => {
  const { family } = await setup();
  const [a, b] = [await family("Uno"), await family("Dos")];
  const id = crypto.randomUUID();
  const book = { id, edition: { title: "Elmer", language: "es" } };
  for (let i = 0; i < 2; i++) {
    assert.equal((await a.send("/api/children", "POST", { ...child("Leo"), id })).body.id, id);
    assert.equal((await a.send("/api/works", "POST", book)).body.id, id);
  }
  assert.deepEqual([(await a.send("/api/children")).body.length, (await a.send("/api/works")).body.length], [1, 1]);
  assert.ok((await b.send("/api/works", "POST", book)).status >= 400);
  assert.equal((await a.send("/api/works", "POST", { ...book, id: "x" })).body.field, "id");
  assert.equal((await a.send(`/api/works/${id}`)).body.editions.length, 1);
});
