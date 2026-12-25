import { test } from "node:test";
import assert from "node:assert/strict";
import { ADMIN_KEY, setup } from "./testing.js";

const profile = {
  nickname: "Leo", birthYear: new Date().getFullYear() - 5, interests: ["animals"], styles: ["humour"],
  languages: { es: { exposure: "dominant", reading: "starting" }, en: { exposure: "regular", reading: "notYet" } },
};
async function start(changes: object = {}) {
  const s = await setup();
  const { send } = await s.family("A", true);
  const child = (await send("/api/children", "POST", { ...profile, ...changes })).body;
  const today = async () => (await send(`/api/children/${child.id}/today`)).body as any[];
  const say = (workId: string, patch: object) => send(`/api/children/${child.id}/feedback/${workId}`, "PUT", patch);
  const feed = async () => (await send(`/api/children/${child.id}/feed`)).body as any[];
  const works = async () => (await send("/api/works")).body as any[];
  const history = async () => (await send("/api/export")).body.history;
  const report = async () => (await s.client("", { "X-Admin-Key": ADMIN_KEY })("/api/admin/learning")).body;
  return { ...s, send, child, today, say, feed, works, history, report };
}
const reasonsIn = (sections: any[]) => sections.flatMap((s) => s.items.flatMap((i: any) => i.because[0].reasons.map((r: any) => ({ ...r, item: i.workId }))));

test("a wanted book brings similar ones, and says so without claiming the child liked it", async () => {
  const { say, feed, works } = await start({ interests: [], styles: [] });
  const elmer = (await works()).find((w) => w.editions.some((e: any) => e.title === "Elmer"));
  assert.ok(!reasonsIn(await feed()).some((r) => r.kind === "wanted"));
  await say(elmer.id, { saved: true });
  const sections = await feed();
  const wanted = reasonsIn(sections).filter((r) => r.kind === "wanted");
  assert.ok(wanted.length > 0);
  for (const r of wanted) {
    assert.equal(r.workId, elmer.id);
    const dna = (await works()).find((w) => w.id === r.item).dna;
    assert.ok(r.topics.length + r.themes.length > 0);
    assert.ok(r.topics.every((x: string) => dna.topics.includes(x)) && r.themes.every((x: string) => dna.themes.includes(x)));
  }
  assert.ok(!reasonsIn(sections).some((r) => r.kind === "like"));
  assert.ok(!sections.some((s) => s.items.some((i: any) => i.label === "strong")), "wanting is not enough to be sure");
  await say(elmer.id, { rating: "loved" });
  const after = reasonsIn(await feed());
  assert.ok(after.some((r) => r.kind === "like" && r.workId === elmer.id) && !after.some((r) => r.kind === "wanted"));
  await say(elmer.id, { rating: null, saved: false });
  assert.ok(!reasonsIn(await feed()).some((r) => r.kind === "wanted"), "taking it back is forgotten at once");
});

test("what was offered and answered is remembered with its date, and the family can take it away", async () => {
  const { today, say, history, send, child, db } = await start();
  const deck = await today();
  await today();
  let { offers, answers } = await history();
  assert.deepEqual(offers.map((o: any) => [o.workId, o.position]), deck.map((d, i) => [d.workId, i]), "once, even if opened twice");
  assert.deepEqual(offers[0].reasons, deck[0].because[0].reasons.map((r: any) => r.kind));
  await say(deck[0].workId, { saved: true });
  await say(deck[0].workId, { saved: false });
  await say(deck[1].workId, { dismissed: true, dismissReason: "topic" });
  await say(deck[1].workId, {});
  ({ offers, answers } = await history());
  assert.deepEqual(answers.map((a: any) => a.answer), [{ saved: true }, { saved: false }, { dismissed: true, dismissReason: "topic" }]);
  assert.ok(answers.every((a: any) => Math.abs(Date.now() - Date.parse(a.at)) < 60_000));
  await send(`/api/works/${deck[0].workId}`, "DELETE");
  assert.deepEqual((await history()).answers.length, 1, "a deleted book takes its history with it");
  await send(`/api/children/${child.id}`, "DELETE");
  for (const table of ["offers", "answers"]) assert.equal(await db.prepare(`SELECT count(*) AS n FROM ${table}`).first("n"), 0, table);
});

test("nothing is kept for more than a year", async () => {
  const { today, say, history, db } = await start();
  const [a] = await today();
  await say(a.workId, { saved: true });
  await db.batch([db.prepare("UPDATE offers SET day = '2020-01-01'"), db.prepare("UPDATE answers SET at = '2020-01-01'"), db.prepare("UPDATE decks SET day = '2020-01-01'")]);
  await today();
  const { offers, answers } = await history();
  assert.deepEqual([offers.length, answers.length], [5, 0]);
  assert.ok(offers.every((o: any) => o.day > "2020-01-01"));
});

test("the results are totals by week and by reason, for whoever runs it only", async () => {
  const { today, say, report, send, db } = await start();
  assert.deepEqual(await report(), { weeks: [], reasons: [] });
  const deck = await today();
  await say(deck[0].workId, { saved: true });
  await say(deck[1].workId, { rating: "liked" });
  await say(deck[2].workId, { dismissed: true, dismissReason: "other" });
  await say(deck[3].workId, { rating: "ok" });
  const r = await report();
  assert.equal(r.weeks.length, 1);
  assert.deepEqual([r.weeks[0].offered, r.weeks[0].yes, r.weeks[0].no], [5, 2, 1]);
  assert.equal(new Date(r.weeks[0].week).getUTCDay(), 1, "weeks start on Monday");
  assert.ok(r.reasons.every((x: any) => x.yes + x.no <= x.offered && x.offered <= 5));
  assert.ok(!JSON.stringify(r).includes("Leo") && !JSON.stringify(r).includes(deck[0].workId));
  // Offered on an earlier day too: still one book.
  await db.prepare("INSERT INTO offers SELECT child_id, work_id, '2026-01-07', edition_id, position, label, reasons FROM offers").run();
  assert.deepEqual((await report()).weeks, r.weeks);
  assert.equal((await send("/api/admin/learning")).status, 401);
});

test("a book already rated is not dealt as one of the day's five", async () => {
  const { today, say, works, send } = await start();
  for (const w of await works()) {
    const [es, en] = ["es", "en"].map((l) => w.editions.find((e: any) => e.language === l));
    if (!es || !en) continue;
    await send(`/api/works/${w.id}/editions/${es.id}`, "PATCH", { owned: true });
    await say(w.id, { rating: "loved" });
  }
  const deck = await today();
  assert.ok(deck.length > 0);
  assert.ok((await today()).every((d) => !d.decided));
});
