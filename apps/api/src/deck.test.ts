import { test } from "node:test";
import assert from "node:assert/strict";
import { ADMIN_KEY, setup } from "./testing.js";

const profile = {
  nickname: "Leo", birthYear: new Date().getFullYear() - 5, interests: ["animals"], styles: ["humour"],
  languages: { es: { exposure: "dominant", reading: "starting" }, en: { exposure: "regular", reading: "notYet" } },
};
async function start(changes: object = {}) {
  const s = await setup();
  const { send, id, children } = await s.family("A", true);
  const child = (await send("/api/children", "POST", { ...profile, ...changes })).body;
  const today = async () => (await send(`/api/children/${child.id}/today`)).body;
  const say = (workId: string, patch: object) => send(`/api/children/${child.id}/feedback/${workId}`, "PUT", patch);
  return { ...s, send, id, children, child, today, say };
}
const ids = (deck: any[]) => deck.map((d) => d.workId);

test("five books a day, the same until tomorrow, each with a reason", async () => {
  const { today, send, db } = await start();
  const first = await today();
  assert.equal(first.length, 5);
  assert.equal(new Set(ids(first)).size, 5);
  assert.ok(first.every((d: any) => !d.decided && d.because[0].reasons.length));
  const works = (await send("/api/works")).body;
  const authors = first.map((d: any) => works.find((w: any) => w.id === d.workId).author);
  assert.equal(new Set(authors).size, 5, "five different authors");
  assert.deepEqual(await today(), first);
  await db.prepare("UPDATE decks SET day = '2020-01-01'").run();
  assert.equal((await today()).length, 5);
});

test("deciding does not bring a sixth book, and undoing brings the card back", async () => {
  const { today, say } = await start();
  const [a, b, c] = ids(await today());
  await say(a, { saved: true });
  await say(b, { dismissed: true, dismissReason: "other" });
  await say(c, { rating: "loved" });
  let deck = await today();
  assert.deepEqual(deck.map((d: any) => d.decided), [true, true, true, false, false]);
  await say(b, { dismissed: false });
  deck = await today();
  assert.deepEqual([deck[1].workId, deck[1].decided, deck[1].because[0].reasons.length > 0], [b, false, true]);
});

test("tomorrow leaves out what was decided today", async () => {
  const { today, say, db } = await start();
  const first = ids(await today());
  for (const id of first) await say(id, { dismissed: true, dismissReason: "other" });
  await db.prepare("UPDATE decks SET day = '2020-01-01'").run();
  assert.deepEqual(ids(await today()).filter((id) => first.includes(id)), []);
});

test("something to avoid added during the day takes effect at once", async () => {
  const { today, send, child } = await start();
  assert.equal((await today()).length, 5);
  await send(`/api/children/${child.id}`, "PATCH", { interests: [], avoid: ["animals"] });
  const deck = await today();
  const works = (await send("/api/works")).body;
  assert.ok(deck.length > 0);
  assert.ok(deck.every((d: any) => !works.find((w: any) => w.id === d.workId).dna.topics.includes("animals")));
});

test("a deleted book, or a language they no longer hear, leaves the day's books", async () => {
  const { today, send, child } = await start();
  const first = ids(await today());
  await send(`/api/works/${first[0]}`, "DELETE");
  const deck = await today();
  assert.equal(deck.length, 5);
  assert.ok(!ids(deck).includes(first[0]));
  await send(`/api/children/${child.id}`, "PATCH", { languages: { ...profile.languages, en: { exposure: "none", reading: "notYet" } } });
  const works = (await send("/api/works")).body;
  assert.ok((await today()).every((d: any) => works.find((w: any) => w.id === d.workId).editions.find((e: any) => e.id === d.editionId).language === "es"));
});

test("one family cannot see another's, and it goes with the child", async () => {
  const { today, family, child, send, db } = await start();
  await today();
  const b = await family("B");
  assert.equal((await b.send(`/api/children/${child.id}/today`)).status, 404);
  await send(`/api/children/${child.id}`, "DELETE");
  assert.equal(await db.prepare("SELECT count(*) AS n FROM decks").first("n"), 0);
});


test("a story they have in one language is offered in the other only if they want that", async () => {
  const { today, send, db } = await start();
  const preferences = () => send("/api/family/preferences");
  assert.deepEqual((await preferences()).body, { otherLanguage: null }, "not asked yet");
  const works = (await send("/api/works")).body;
  const both = (await today()).map((d: any) => ({ ...d, work: works.find((w: any) => w.id === d.workId) }))
    .find((d: any) => new Set(d.work.editions.map((e: any) => e.language)).size === 2);
  assert.ok(both, "a book in two languages was dealt");
  const other = both.work.editions.find((e: any) => e.id !== both.editionId);
  await send(`/api/works/${both.workId}/editions/${other.id}`, "PATCH", { ...other, owned: true });
  const offer = async () => (await today()).find((d: any) => d.workId === both.workId);
  assert.equal((await offer()).decided, false, "until they answer, it stays on offer");
  assert.equal((await send("/api/family/preferences", "PUT", { otherLanguage: "no" })).status, 400);
  assert.equal((await send("/api/family/preferences", "PUT", { otherLanguage: false })).status, 204);
  assert.deepEqual((await preferences()).body, { otherLanguage: false });
  assert.equal(await offer(), undefined);
  assert.equal((await today()).length, 5, "another book takes its place");
  assert.equal((await send("/api/export")).body.otherLanguage, false);
});
