import { test } from "node:test";
import assert from "node:assert/strict";
import { createPlots } from "./plots.js";
import { ADMIN_KEY, setup } from "./testing.js";

async function start(answer: object = { known: true, es: "Nuevo.", en: "New." }) {
  const asked: { input: any; family: string | null }[] = [];
  const s = await setup((db) => ({ plots: createPlots(db, async (q, family) => (asked.push({ input: JSON.parse(q.input as string), family }), answer)) }));
  const admin = s.client("", { "X-Admin-Key": ADMIN_KEY });
  const join = async (name: string) => {
    const { send } = await s.family(name, true);
    const elmer = async () => (await send("/api/works")).body.find((w: any) => w.editions.some((e: any) => e.title === "Elmer"));
    const vote = async (vote: unknown) => send(`/api/works/${(await elmer()).id}/plot-vote`, "PUT", { vote });
    return { send, elmer, vote };
  };
  return { ...s, admin, join, asked };
}

test("votes are counted per plot without saying whose they are, the worst first", async () => {
  const { admin, join } = await start();
  const [a, b] = [await join("Ana"), await join("Beto")];
  assert.equal((await a.vote("wrong")).body.plot.vote, "wrong");
  await b.vote("spoils");
  const zorro = (await a.send("/api/works")).body.find((w: any) => w.editions[0].title === "Perdido y encontrado");
  await a.send(`/api/works/${zorro.id}/plot-vote`, "PUT", { vote: "up" });
  const { body } = await admin("/api/admin/plots");
  assert.equal(body.flagged.length, 1, "liked plots are only counted");
  assert.deepEqual(body.flagged[0].votes, { up: 0, down: 0, wrong: 1, spoils: 1, unclear: 0 });
  assert.deepEqual(body.totals.estimate, { up: 1, down: 0, wrong: 1, spoils: 1, unclear: 0 });
  assert.ok(!/Ana|Beto/.test(JSON.stringify(body)));
  await a.vote(null);
  await b.vote(null);
  assert.equal((await admin("/api/admin/plots")).body.flagged.length, 0);
  assert.equal((await a.vote("great")).status, 400);
  assert.equal((await b.send(`/api/works/${zorro.id}/plot-vote`, "PUT", { vote: "up" })).status, 404, "another family's book");
  assert.equal((await b.send("/api/admin/plots")).status, 401);
});

test("a correction reaches every family, new ones too, but never replaces what a family wrote", async () => {
  const { admin, join, db } = await start();
  const [a, b, own] = [await join("A"), await join("B"), await join("C")];
  await a.vote("wrong");
  const mine = await own.elmer();
  await own.send(`/api/works/${mine.id}`, "PATCH", { plot: { es: mine.plot.es, en: "Ours", source: "parent" } });
  assert.equal((await own.vote("wrong")).status, 400, "there is nothing to tell us about your own words");
  const { was } = (await admin("/api/admin/plots")).body.flagged[0];

  const { status, body } = await admin("/api/admin/plots", "PUT", { was, es: "Uno.", en: "One." });
  assert.equal(status, 200);
  assert.deepEqual([body.flagged.length, body.fixed, body.totals.estimate.wrong], [0, 1, 1], "what was said about the old one is remembered");
  assert.deepEqual((await a.elmer()).plot, { es: "Uno.", en: "One.", source: "estimate" });
  assert.equal((await b.elmer()).plot.es, "Uno.");
  assert.equal((await own.elmer()).plot.en, "Ours");
  assert.equal((await (await join("D")).elmer()).plot.es, "Uno.");

  await b.vote("unclear");
  await admin("/api/admin/plots", "PUT", { was: "Uno.", es: "Dos.", en: "Two." });
  assert.equal((await (await join("E")).elmer()).plot.es, "Dos.", "a new family gets the latest");
  assert.equal((await admin("/api/admin/plots", "PUT", { was: "Uno.", es: "Tres.", en: "Three." })).status, 404);
  assert.equal((await db.prepare("SELECT count(*) AS n FROM plot_fixes").first<{ n: number }>())!.n, 2);
});

test("the catalogue and the saved answers are corrected as well", async () => {
  const { admin, db, family } = await start();
  await admin("/api/admin/catalogue");
  await admin("/api/admin/catalogue/matilda/status", "PUT", { status: "approved" });
  const { send } = await family("A");
  const [matilda] = (await send("/api/works")).body;
  await db.prepare("INSERT INTO ai_books (key, dna, plot) VALUES ('k', '{}', ?)").bind(JSON.stringify(matilda.plot)).run();
  await send(`/api/works/${matilda.id}/plot-vote`, "PUT", { vote: "down" });
  await admin("/api/admin/plots", "PUT", { was: matilda.plot.es, es: "Otro.", en: "Other." });
  const again = (await admin("/api/admin/catalogue")).body.find((b: any) => b.id === "matilda");
  assert.equal(again.plot.es, "Otro.");
  assert.equal(JSON.parse((await db.prepare("SELECT plot FROM ai_books").first<string>("plot"))!).en, "Other.");
});

test("a new version is only a suggestion, and is told what was wrong", async () => {
  const { admin, join, asked } = await start();
  const a = await join("A");
  await a.vote("spoils");
  const { was } = (await admin("/api/admin/plots")).body.flagged[0];
  assert.deepEqual((await admin("/api/admin/plots/draft", "POST", { was })).body, { es: "Nuevo.", en: "New." });
  assert.deepEqual([asked.length, asked[0].family, asked[0].input.problems], [1, null, ["it gives away the ending"]]);
  assert.equal((await a.elmer()).plot.es, was);
  const unsure = await start({ known: false, es: "", en: "" });
  const b = await unsure.join("B");
  await b.vote("wrong");
  assert.equal((await unsure.admin("/api/admin/plots/draft", "POST", { was })).body.code, "aiUnknown");
});
