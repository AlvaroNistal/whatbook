import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFeed, parseDna, summarizeFavourites, type Child, type DismissReason, type Section, type Work } from "@whatbook/shared";
import { seedOnce } from "./seed.js";
import { createApp } from "./app.js";
import { createChildStore } from "./children.js";
import { createWorkStore } from "./works.js";
import { openDatabase } from "./db.js";

const setup = () => {
  const db = openDatabase(":memory:");
  return createApp(createWorkStore(db), createChildStore(db), async () => []);
};
type App = ReturnType<typeof setup>;

const send = (app: App, path: string, method: string, body?: unknown) =>
  app.request(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const addWork = async (app: App, title: string, extra: object = {}, language = "es") =>
  (await (await send(app, "/api/works", "POST", { ...extra, edition: { title, language } })).json()) as Work;

const titles = async (app: App, q: string) => {
  const works = (await (await app.request(`/api/works?q=${encodeURIComponent(q)}`)).json()) as Work[];
  return works.map((w) => w.editions[0].title);
};

test("links editions of the same work", async () => {
  const app = setup();
  const work = await addWork(app, "The Gruffalo", { author: "Julia Donaldson", originalLanguage: "en" }, "en");
  const res = await send(app, `/api/works/${work.id}/editions`, "POST", { title: "El grúfalo", language: "es", owned: false });
  assert.equal(res.status, 201);
  const linked = (await res.json()) as Work;
  assert.deepEqual(linked.editions.map((e) => [e.language, e.owned]), [["es", false], ["en", true]]);
  assert.equal((await titles(app, "grufalo")).length, 1, "finds the work by its translated title");
});

test("searches ignoring case and Spanish accents", async () => {
  const app = setup();
  await addWork(app, "Pequeño Oso");
  await addWork(app, "¿A qué sabe la luna?", { author: "Michael Grejniec" });
  assert.deepEqual(await titles(app, "PEQUENO"), ["Pequeño Oso"]);
  assert.deepEqual(await titles(app, "a que sabe"), ["¿A qué sabe la luna?"]);
  assert.deepEqual(await titles(app, "grejniec"), ["¿A qué sabe la luna?"]);
  assert.deepEqual(await titles(app, "%"), []);
});

test("updates and deletes works and editions", async () => {
  const app = setup();
  const work = await addWork(app, "Elmer", { ageMin: 3 });
  const edition = work.editions[0];

  const patched = (await (await send(app, `/api/works/${work.id}`, "PATCH", { author: "David McKee" })).json()) as Work;
  assert.equal(patched.author, "David McKee");
  assert.equal(patched.ageMin, 3, "PATCH keeps untouched fields");

  const retitled = (await (
    await send(app, `/api/works/${work.id}/editions/${edition.id}`, "PATCH", { owned: false })
  ).json()) as Work;
  assert.equal(retitled.editions[0].title, "Elmer");
  assert.equal(retitled.editions[0].owned, false);

  const last = await send(app, `/api/works/${work.id}/editions/${edition.id}`, "DELETE");
  assert.equal(last.status, 400);
  assert.equal(((await last.json()) as { code: string }).code, "lastEdition");

  assert.equal((await send(app, `/api/works/${work.id}`, "DELETE")).status, 204);
  assert.equal((await app.request(`/api/works/${work.id}`)).status, 404);
});

test("rejects invalid input with a code and field", async () => {
  const app = setup();
  const ok = { title: "X", language: "es" };
  const cases: [object, string, string][] = [
    [{ edition: { language: "es" } }, "required", "title"],
    [{ edition: { title: "X", language: "fr" } }, "invalid", "language"],
    [{ edition: { ...ok, isbn: "9780000000000" } }, "isbn", "isbn"],
    [{ ageMin: 9, ageMax: 4, edition: ok }, "ageOrder", "ageMin"],
    [{ ageMin: 2.5, edition: ok }, "age", "ageMin"],
  ];
  for (const [body, code, field] of cases) {
    const res = await send(app, "/api/works", "POST", body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.deepEqual(await res.json(), { code, field });
  }
  const valid = await send(app, "/api/works", "POST", { edition: { ...ok, isbn: "978-3-16-148410-0" } });
  assert.equal(valid.status, 201);
});

const languages = { es: { exposure: "dominant", reading: "starting" }, en: { exposure: "regular", reading: "notYet" } };

test("manages child profiles and keeps favourites pointing at real books", async () => {
  const app = setup();
  const work = await addWork(app, "Elmer");
  const res = await send(app, "/api/children", "POST", {
    nickname: "Leo", birthYear: new Date().getFullYear() - 6, languages, favouriteWorkIds: [work.id, "missing"],
  });
  assert.equal(res.status, 201);
  const child = (await res.json()) as Child;
  assert.deepEqual(child.favouriteWorkIds, [work.id]);

  const patched = (await (await send(app, `/api/children/${child.id}`, "PATCH", { interests: ["animals"] })).json()) as Child;
  assert.equal(patched.nickname, "Leo", "PATCH keeps untouched fields");

  await send(app, `/api/works/${work.id}`, "DELETE");
  assert.deepEqual(((await (await app.request(`/api/children/${child.id}`)).json()) as Child).favouriteWorkIds, []);

  const bad = await send(app, "/api/children", "POST", { nickname: "X", birthYear: 1900, languages });
  assert.deepEqual(await bad.json(), { code: "invalid", field: "birthYear" });
});

test("seeds the sample library once", async () => {
  const db = openDatabase(":memory:");
  const works = createWorkStore(db);
  const kids = createChildStore(db);
  seedOnce(db, works, kids);
  const all = works.list();
  assert.ok(all.length >= 25 && all.length <= 30, `${all.length} books`);
  assert.ok(all.every((w) => w.dna?.source === "estimate"));
  assert.deepEqual(kids.list().map((c) => [c.nickname, c.favouriteWorkIds.length]), [["Leo", 3], ["Grace", 3]]);
  for (const w of all) works.remove(w.id);
  for (const c of kids.list()) kids.remove(c.id);
  seedOnce(db, works, kids);
  assert.equal(works.list().length, 0, "an emptied library stays empty");
});

test("only summarizes a pattern from at least two favourites", () => {
  const dna = parseDna({ genre: "story", format: "readAloud", topics: ["animals"], traits: { humour: 3 } });
  assert.deepEqual(summarizeFavourites([dna]).topics, []);
  const both = summarizeFavourites([dna, dna, null]);
  assert.deepEqual([both.books, both.topics, both.traits], [2, ["animals"], ["humour"]]);
});

test("recommends from explicit signals, explains truthfully and obeys feedback", async () => {
  const db = openDatabase(":memory:");
  const works = createWorkStore(db);
  const kids = createChildStore(db);
  seedOnce(db, works, kids);
  const app = createApp(works, kids, async () => []);
  const [leo] = kids.list();
  const feed = async () => (await (await app.request(`/api/children/${leo.id}/feed`)).json()) as Section[];
  const all = (sections: Section[]) => sections.flatMap((s) => s.items);

  const first = await feed();
  assert.ok(first.some((s) => s.key === "forYou"));
  const ids = all(first).map((i) => i.workId);
  assert.equal(new Set(ids).size, ids.length, "a book appears once per feed");

  for (const item of all(first)) {
    const work = works.get(item.workId)!;
    for (const reason of item.because[0].reasons) {
      if (reason.kind === "interest") assert.ok(reason.topics.every((t) => leo.interests.includes(t) && work.dna!.topics.includes(t)));
      if (reason.kind === "style") assert.ok(reason.traits.every((t) => work.dna!.traits[t] >= 2));
    }
  }
  for (const section of first) {
    for (const item of section.items) {
      const edition = works.get(item.workId)!.editions.find((e) => e.id === item.editionId)!;
      if (section.key === "forYou" || section.key === "translation") assert.equal(edition.owned, false);
      if (section.key === "english") assert.equal(edition.language, "en");
      if (section.key === "atHome") assert.equal(edition.owned, true);
    }
  }

  const [dismissed, rated] = ids;
  const put = (workId: string, body: unknown) => send(app, `/api/children/${leo.id}/feedback/${workId}`, "PUT", body);
  assert.equal((await put(dismissed, { dismissed: true })).status, 200);
  await put(rated, { rating: "notForUs" });
  const after = all(await feed()).map((i) => i.workId);
  assert.ok(!after.includes(dismissed) && !after.includes(rated));
  await put(dismissed, { dismissed: false });
  assert.ok(all(await feed()).some((i) => i.workId === dismissed), "restoring brings it back");
  assert.equal((await put(rated, { rating: "amazing" })).status, 400);

  const wanted = all(await feed())[0].workId;
  await put(wanted, { saved: true });
  assert.ok(!all(await feed()).some((i) => i.workId === wanted), "a wanted book leaves the feed");
  await put(wanted, { saved: false });
  assert.ok(all(await feed()).some((i) => i.workId === wanted));

  const together = (await (await app.request("/api/feed/together")).json()) as Section[];
  assert.ok(together[0].items.every((i) => i.because.length === 2 && i.because.every((b) => b.reasons.length)));

  kids.update(leo.id, { ...leo, languages: { ...leo.languages, en: { exposure: "none", reading: "notYet" } } });
  assert.ok(all(await feed()).every((i) => works.get(i.workId)!.editions.find((e) => e.id === i.editionId)!.language === "es"));
});

test("learns from the reason a suggestion was dismissed", () => {
  const db = openDatabase(":memory:");
  const works = createWorkStore(db);
  const kids = createChildStore(db);
  seedOnce(db, works, kids);
  const [leo] = kids.list();
  const find = (title: string) => works.list().find((w) => w.editions.some((e) => e.title === title))!;
  const shown = () => buildFeed(leo, works.list(), kids.feedback()).flatMap((s) => s.items);
  const editionOf = (i: { workId: string; editionId: string }) => works.get(i.workId)!.editions.find((e) => e.id === i.editionId)!;
  const inEnglish = () => shown().filter((i) => editionOf(i).language === "en").length;
  const before = shown().map((i) => i.workId);

  const dismiss = (title: string, dismissReason: DismissReason) => {
    const { id } = find(title);
    kids.setFeedback(leo.id, id, { dismissed: true, dismissReason });
    return id;
  };

  // "other" removes only that book from consideration.
  const other = dismiss("Mog the Forgetful Cat", "other");
  const kept = shown().map((i) => i.workId);
  assert.ok(!kept.includes(other));
  assert.ok(before.filter((id) => id !== other).every((id) => kept.includes(id)));

  const topic = dismiss("Cómo atrapar una estrella", "topic");
  assert.ok(!shown().some((i) => i.workId === find("Aquí estamos").id), "fewer books about space");
  assert.equal(kids.setFeedback(leo.id, topic, { dismissed: false }).dismissReason, null, "restoring forgets the reason");

  const hard = shown().length;
  dismiss("Emocionario", "tooHard");
  assert.ok(shown().length <= hard);

  const english = inEnglish();
  for (const title of ["The Cat in the Hat", "Green Eggs and Ham", "There’s No Place Like Space!"]) dismiss(title, "languageEn");
  assert.ok(inEnglish() < english, "fewer books in English");
});
