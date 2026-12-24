import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFeed, parseDna, summarizeFavourites, type Child, type DismissReason, type Section, type Work } from "@whatbook/shared";
import { seedSample } from "./seed.js";
import { setup as start } from "./testing.js";

/** One family's requests, with no books to begin with. */
const setup = async () => (await (await start()).family()).send;
type Send = Awaited<ReturnType<typeof setup>>;
/** The sample family: Leo, Grace and their books. */
async function sample() {
  const family = await (await start()).family();
  await seedSample(family.works, family.children);
  return family;
}

const addWork = async (send: Send, title: string, extra: object = {}, language = "es") =>
  (await send("/api/works", "POST", { ...extra, edition: { title, language } })).body as Work;

const titles = async (send: Send, q: string) =>
  ((await send(`/api/works?q=${encodeURIComponent(q)}`)).body as Work[]).map((w) => w.editions[0].title);

test("links editions of the same work", async () => {
  const app = await setup();
  const work = await addWork(app, "The Gruffalo", { author: "Julia Donaldson", originalLanguage: "en" }, "en");
  const res = await app(`/api/works/${work.id}/editions`, "POST", { title: "El grúfalo", language: "es", owned: false });
  assert.equal(res.status, 201);
  const linked = res.body as Work;
  assert.deepEqual(linked.editions.map((e) => [e.language, e.owned]), [["es", false], ["en", true]]);
  assert.equal((await titles(app, "grufalo")).length, 1, "finds the work by its translated title");
});

test("searches ignoring case and Spanish accents", async () => {
  const app = await setup();
  await addWork(app, "Pequeño Oso");
  await addWork(app, "¿A qué sabe la luna?", { author: "Michael Grejniec" });
  assert.deepEqual(await titles(app, "PEQUENO"), ["Pequeño Oso"]);
  assert.deepEqual(await titles(app, "a que sabe"), ["¿A qué sabe la luna?"]);
  assert.deepEqual(await titles(app, "grejniec"), ["¿A qué sabe la luna?"]);
  assert.deepEqual(await titles(app, "%"), []);
});

test("updates and deletes works and editions", async () => {
  const app = await setup();
  const work = await addWork(app, "Elmer", { ageMin: 3 });
  const edition = work.editions[0];

  const patched = (await app(`/api/works/${work.id}`, "PATCH", { author: "David McKee" })).body as Work;
  assert.equal(patched.author, "David McKee");
  assert.equal(patched.ageMin, 3, "PATCH keeps untouched fields");

  const retitled = (await app(`/api/works/${work.id}/editions/${edition.id}`, "PATCH", { owned: false })).body as Work;
  assert.equal(retitled.editions[0].title, "Elmer");
  assert.equal(retitled.editions[0].owned, false);

  const last = await app(`/api/works/${work.id}/editions/${edition.id}`, "DELETE");
  assert.equal(last.status, 400);
  assert.equal(last.body.code, "lastEdition");

  assert.equal((await app(`/api/works/${work.id}`, "DELETE")).status, 204);
  assert.equal((await app(`/api/works/${work.id}`)).status, 404);
});

test("rejects invalid input with a code and field", async () => {
  const app = await setup();
  const ok = { title: "X", language: "es" };
  const cases: [object, string, string][] = [
    [{ edition: { language: "es" } }, "required", "title"],
    [{ edition: { title: "X", language: "fr" } }, "invalid", "language"],
    [{ edition: { ...ok, isbn: "9780000000000" } }, "isbn", "isbn"],
    [{ ageMin: 9, ageMax: 4, edition: ok }, "ageOrder", "ageMin"],
    [{ ageMin: 2.5, edition: ok }, "age", "ageMin"],
  ];
  for (const [body, code, field] of cases) {
    const res = await app("/api/works", "POST", body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.deepEqual(res.body, { code, field });
  }
  const valid = await app("/api/works", "POST", { edition: { ...ok, isbn: "978-3-16-148410-0" } });
  assert.equal(valid.status, 201);
});

const languages = { es: { exposure: "dominant", reading: "starting" }, en: { exposure: "regular", reading: "notYet" } };

test("manages child profiles and keeps favourites pointing at real books", async () => {
  const app = await setup();
  const work = await addWork(app, "Elmer");
  const res = await app("/api/children", "POST", {
    nickname: "Leo", birthYear: new Date().getFullYear() - 6, languages, favouriteWorkIds: [work.id, "missing"],
  });
  assert.equal(res.status, 201);
  const child = res.body as Child;
  assert.deepEqual(child.favouriteWorkIds, [work.id]);

  const patched = (await app(`/api/children/${child.id}`, "PATCH", { interests: ["animals"] })).body as Child;
  assert.equal(patched.nickname, "Leo", "PATCH keeps untouched fields");

  await app(`/api/works/${work.id}`, "DELETE");
  assert.deepEqual(((await app(`/api/children/${child.id}`)).body as Child).favouriteWorkIds, []);

  const bad = await app("/api/children", "POST", { nickname: "X", birthYear: 1900, languages });
  assert.deepEqual(bad.body, { code: "invalid", field: "birthYear" });
});

test("the starting books are complete", async () => {
  const { works, children } = await sample();
  const all = await works.list();
  assert.ok(all.length >= 25 && all.length <= 30, `${all.length} books`);
  assert.ok(all.every((w) => w.dna?.source === "estimate"));
  assert.deepEqual((await children.list()).map((c) => [c.nickname, c.favouriteWorkIds.length]), [["Leo", 3], ["Grace", 3]]);
});

test("only summarizes a pattern from at least two favourites", () => {
  const dna = parseDna({ genre: "story", format: "readAloud", topics: ["animals"], traits: { humour: 3 } });
  assert.deepEqual(summarizeFavourites([dna]).topics, []);
  const both = summarizeFavourites([dna, dna, null]);
  assert.deepEqual([both.books, both.topics, both.traits], [2, ["animals"], ["humour"]]);
});

test("recommends from explicit signals, explains truthfully and obeys feedback", async () => {
  const { send: app, works, children: kids } = await sample();
  const [leo] = await kids.list();
  const feed = async () => (await app(`/api/children/${leo.id}/feed`)).body as Section[];
  const all = (sections: Section[]) => sections.flatMap((s) => s.items);

  const first = await feed();
  assert.ok(first.some((s) => s.key === "forYou"));
  const ids = all(first).map((i) => i.workId);
  assert.equal(new Set(ids).size, ids.length, "a book appears once per feed");

  for (const item of all(first)) {
    const work = (await works.get(item.workId))!;
    for (const reason of item.because[0].reasons) {
      if (reason.kind === "interest") assert.ok(reason.topics.every((t) => leo.interests.includes(t) && work.dna!.topics.includes(t)));
      if (reason.kind === "style") assert.ok(reason.traits.every((t) => work.dna!.traits[t] >= 2));
    }
  }
  for (const section of first) {
    for (const item of section.items) {
      const edition = (await works.get(item.workId))!.editions.find((e) => e.id === item.editionId)!;
      if (section.key === "forYou" || section.key === "translation") assert.equal(edition.owned, false);
      if (section.key === "english") assert.equal(edition.language, "en");
      if (section.key === "atHome") assert.equal(edition.owned, true);
    }
  }

  const [dismissed, rated] = ids;
  const put = (workId: string, body: unknown) => app(`/api/children/${leo.id}/feedback/${workId}`, "PUT", body);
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

  const together = (await app("/api/feed/together")).body as Section[];
  assert.ok(together[0].items.every((i) => i.because.length === 2 && i.because.every((b) => b.reasons.length)));

  await kids.update(leo.id, { ...leo, languages: { ...leo.languages, en: { exposure: "none", reading: "notYet" } } });
  for (const i of all(await feed())) assert.equal((await works.get(i.workId))!.editions.find((e) => e.id === i.editionId)!.language, "es");
});

test("learns from the reason a suggestion was dismissed", async () => {
  const { works, children: kids } = await sample();
  const [leo] = await kids.list();
  const library = await works.list();
  const find = (title: string) => library.find((w) => w.editions.some((e) => e.title === title))!;
  const shown = async () => buildFeed(leo, library, await kids.feedback()).flatMap((s) => s.items);
  const editionOf = (i: { workId: string; editionId: string }) => library.find((w) => w.id === i.workId)!.editions.find((e) => e.id === i.editionId)!;
  const inEnglish = async () => (await shown()).filter((i) => editionOf(i).language === "en").length;
  const before = (await shown()).map((i) => i.workId);

  const dismiss = async (title: string, dismissReason: DismissReason) => {
    const { id } = find(title);
    await kids.setFeedback(leo.id, id, { dismissed: true, dismissReason });
    return id;
  };

  // "other" removes only that book from consideration.
  const other = await dismiss("Mog the Forgetful Cat", "other");
  const kept = (await shown()).map((i) => i.workId);
  assert.ok(!kept.includes(other));
  assert.ok(before.filter((id) => id !== other).every((id) => kept.includes(id)));

  const topic = await dismiss("Cómo atrapar una estrella", "topic");
  assert.ok(!(await shown()).some((i) => i.workId === find("Aquí estamos").id), "fewer books about space");
  assert.equal((await kids.setFeedback(leo.id, topic, { dismissed: false })).dismissReason, null, "restoring forgets the reason");

  const hard = (await shown()).length;
  await dismiss("Emocionario", "tooHard");
  assert.ok((await shown()).length <= hard);

  const english = await inEnglish();
  for (const title of ["The Cat in the Hat", "Green Eggs and Ham", "There’s No Place Like Space!"]) await dismiss(title, "languageEn");
  assert.ok((await inEnglish()) < english, "fewer books in English");
});
