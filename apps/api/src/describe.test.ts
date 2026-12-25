import { test } from "node:test";
import assert from "node:assert/strict";
import { THEMES, TRAITS, type Work } from "@whatbook/shared";
import { createDescribe } from "./describe.js";
import { createAsk } from "./openai.js";
import { setup as start } from "./testing.js";

const unused = async () => { throw new Error("unused"); };

const answer = (extra: object = {}) => ({
  known: true, plot: { es: "Un elefante de colores.", en: "A patchwork elephant." }, genre: "story", format: "readAloud", topics: ["animals"], themes: ["identity"],
  traits: Object.fromEntries(TRAITS.map((t) => [t, 1])), ...extra,
});
const reply = (body: object) => Response.json({
  status: "completed", usage: { input_tokens: 700, output_tokens: 90 },
  output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: JSON.stringify(body) }] }],
});

async function setup(respond: () => Response | Promise<Response>, dailyLimit = 50, familyLimit = 15) {
  const calls: any[] = [];
  const fake = async (_url: string, init: { body: string }) => {
    calls.push(JSON.parse(init.body));
    return respond();
  };
  const { db, family } = await start((db) => ({
    ai: { describe: createDescribe(db, createAsk({ db, apiKey: "k", dailyLimit, familyLimit, fetch: fake as never })), scan: async () => [], listen: unused },
  }));
  const as = async (name: string) => {
    const { send, works } = await family(name);
    const add = async (title: string, author = "David McKee") =>
      (await send("/api/works", "POST", { author, notes: "secreto", edition: { title, language: "es" } })).body as Work;
    const describe = async (work: Work) => {
      const { status, body } = await send(`/api/works/${work.id}/dna`, "POST");
      return { status, body };
    };
    return { add, describe, works, send };
  };
  return { db, calls, as, ...(await as("Uno")) };
}

test("describes a book once and reuses the answer for every family", async () => {
  const { calls, add, describe, works, db, as } = await setup(() => reply(answer()));
  const work = await add("Elmer");
  const { status, body } = await describe(work);
  assert.equal(status, 200);
  assert.equal(body.dna.source, "ai");
  assert.deepEqual((await works.get(work.id))!.dna!.themes, ["identity"]);
  assert.deepEqual(body.plot, { es: "Un elefante de colores.", en: "A patchwork elephant.", source: "ai" });

  await describe(work);
  const other = await as("Dos");
  assert.equal((await other.describe(await other.add("ELMER"))).body.dna.source, "ai");
  assert.equal(calls.length, 1, "asking again, or another family asking, is free");
  assert.ok(!JSON.stringify(calls).includes("secreto"), "family notes are never sent");
  assert.deepEqual(calls[0].text.format.schema.properties.themes.items.enum, [...THEMES]);
  assert.equal((await db.prepare("SELECT input_tokens AS n FROM ai_calls").first<{ n: number }>())!.n, 700);
});

test("never overwrites a description a parent wrote meanwhile", async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const { add, describe, works } = await setup(async () => (await gate, reply(answer())));
  const work = await add("Elmer");
  const pending = describe(work);
  await new Promise((r) => setTimeout(r, 100));
  await works.update(work.id, { ...work, dna: { ...(answer() as any), genre: "concept", source: "parent" } });
  release();
  const { body } = await pending;
  assert.equal(body.dna.source, "parent");
  assert.equal(body.plot.source, "ai", "what was still missing is filled in");
});

test("does not invent unknown books, and remembers that they are unknown", async () => {
  const { calls, add, describe, works } = await setup(() => reply(answer({ known: false })));
  const work = await add("Libro inventado", "Nadie");
  for (let i = 0; i < 2; i++) assert.deepEqual(await describe(work), { status: 422, body: { code: "aiUnknown" } });
  assert.equal((await works.get(work.id))!.dna, null);
  assert.equal(calls.length, 1);
});

test("stops at the daily limits, counting failures, and does not retry by itself", async () => {
  const { calls, add, describe, as } = await setup(() => new Response("no", { status: 500 }), 3, 2);
  const work = await add("Elmer");
  assert.equal((await describe(work)).body.code, "aiOff");
  assert.equal(calls.length, 1);
  assert.equal((await describe(work)).body.code, "aiOff");
  assert.deepEqual(await describe(work), { status: 429, body: { code: "aiLimit" } }, "one family's limit");
  const other = await as("Dos");
  const theirs = await other.add("Elmer");
  const codes = await Promise.all([other.describe(theirs), other.describe(theirs)]);
  assert.deepEqual(codes.map((r) => r.body.code).sort(), ["aiLimit", "aiOff"], "everyone's limit, even at the same moment");
  assert.equal(calls.length, 3);
});

test("rejects answers outside the vocabulary or cut short", async () => {
  const bad = await setup(() => reply(answer({ topics: ["football"] })));
  assert.equal((await bad.describe(await bad.add("Elmer"))).body.code, "aiOff");
  const cut = await setup(() => Response.json({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [] }));
  assert.equal((await cut.describe(await cut.add("Elmer"))).body.code, "aiOff");
});

test("is off without a key", async () => {
  const { send } = await (await start()).family();
  assert.deepEqual((await send("/api/features")).body, { describe: false, scan: false, listen: false });
});

test("an answer only counts for exactly the same book, and saves no readable titles", async () => {
  const { add, describe, calls, db } = await setup(() => reply(answer()));
  await describe(await add("Mi secreto"));
  await describe(await add("Mi secreto", "Otra Persona"));
  assert.equal(calls.length, 2);
  const { results } = await db.prepare("SELECT key FROM ai_books").all<{ key: string }>();
  assert.ok(results.every((r) => !r.key.includes("secreto")));
});
