import { test } from "node:test";
import assert from "node:assert/strict";
import { THEMES, TRAITS, type Work } from "@whatbook/shared";
import { createApp } from "./app.js";
import { createChildStore } from "./children.js";
import { openDatabase } from "./db.js";
import { createDescribe } from "./describe.js";
import { createAsk } from "./openai.js";
import { createWorkStore } from "./works.js";

const answer = (extra: object = {}) => ({
  known: true, genre: "story", format: "readAloud", topics: ["animals"], themes: ["identity"],
  traits: Object.fromEntries(TRAITS.map((t) => [t, 1])), ...extra,
});
const reply = (body: object) => Response.json({
  status: "completed", usage: { input_tokens: 700, output_tokens: 90 },
  output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: JSON.stringify(body) }] }],
});

function setup(respond: () => Response | Promise<Response>, dailyLimit = 50) {
  const db = openDatabase(":memory:");
  const calls: any[] = [];
  const fake = async (_url: string, init: { body: string }) => {
    calls.push(JSON.parse(init.body));
    return respond();
  };
  const store = createWorkStore(db);
  const app = createApp(store, createChildStore(db), async () => [], { describe: createDescribe(db, createAsk({ db, apiKey: "k", dailyLimit, fetch: fake as never })) });
  const add = (title: string, author = "David McKee", extra: object = {}) =>
    store.create({ author, illustrator: null, originalLanguage: null, ageMin: null, ageMax: null, notes: "secreto", dna: null, ...extra,
      edition: { title, language: "es", publisher: null, translator: null, isbn: null, coverUrl: null, owned: true } });
  const describe = async (work: Work) => {
    const res = await app.request(`/api/works/${work.id}/dna`, { method: "POST" });
    return { status: res.status, body: (await res.json()) as any };
  };
  return { db, app, store, calls, add, describe };
}

test("describes a book once and reuses the answer for the same book", async () => {
  const { calls, add, describe, store, db } = setup(() => reply(answer()));
  const work = add("Elmer");
  const { status, body } = await describe(work);
  assert.equal(status, 200);
  assert.equal(body.dna.source, "ai");
  assert.deepEqual(store.get(work.id)!.dna!.themes, ["identity"]);

  await describe(work);
  store.remove(work.id);
  assert.equal((await describe(add("ELMER"))).body.dna.source, "ai");
  assert.equal(calls.length, 1, "asking again, or adding the book again, is free");
  assert.ok(!JSON.stringify(calls).includes("secreto"), "family notes are never sent");
  assert.deepEqual(calls[0].text.format.schema.properties.themes.items.enum, [...THEMES]);
  assert.equal((db.prepare("SELECT input_tokens AS n FROM ai_calls").get() as any).n, 700);
});

test("simultaneous requests share one call and never overwrite a parent's description", async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const { calls, add, describe, store } = setup(async () => (await gate, reply(answer())));
  const work = add("Elmer");
  const both = Promise.all([describe(work), describe(work)]);
  await new Promise((r) => setTimeout(r, 10));
  store.update(work.id, { ...work, dna: { ...(answer() as any), genre: "concept", source: "parent" } });
  release();
  assert.deepEqual((await both).map((r) => r.body.dna.source), ["parent", "parent"]);
  assert.equal(calls.length, 1);
});

test("does not invent unknown books, and remembers that they are unknown", async () => {
  const { calls, add, describe, store } = setup(() => reply(answer({ known: false })));
  const work = add("Libro inventado", "Nadie");
  for (let i = 0; i < 2; i++) assert.deepEqual(await describe(work), { status: 422, body: { code: "aiUnknown" } });
  assert.equal(store.get(work.id)!.dna, null);
  assert.equal(calls.length, 1);
});

test("stops at the daily limit, counting failures, and does not retry by itself", async () => {
  const { calls, add, describe } = setup(() => new Response("no", { status: 500 }), 2);
  const work = add("Elmer");
  assert.equal((await describe(work)).body.code, "aiOff");
  assert.equal(calls.length, 1);
  assert.equal((await describe(work)).body.code, "aiOff");
  assert.deepEqual(await describe(work), { status: 429, body: { code: "aiLimit" } });
  assert.equal(calls.length, 2);
});

test("rejects answers outside the vocabulary or cut short", async () => {
  const bad = setup(() => reply(answer({ topics: ["football"] })));
  assert.equal((await bad.describe(bad.add("Elmer"))).body.code, "aiOff");
  const cut = setup(() => Response.json({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [] }));
  assert.equal((await cut.describe(cut.add("Elmer"))).body.code, "aiOff");
});

test("is off without a key", async () => {
  const db = openDatabase(":memory:");
  const app = createApp(createWorkStore(db), createChildStore(db), async () => []);
  assert.deepEqual(await (await app.request("/api/features")).json(), { describe: false, scan: false });
});
