import { test } from "node:test";
import assert from "node:assert/strict";
import { createListen } from "./listen.js";
import { createAsk, createTranscribe } from "./openai.js";
import { setup as start } from "./testing.js";

const answer = (patch: object = {}) => ({
  nickname: "Lola", age: 5, languages: { es: { exposure: "dominant", reading: "starting" }, en: { exposure: "regular", reading: null } },
  interests: ["animals", "space"], styles: ["humour"], avoid: ["scary"], books: [{ title: "El grúfalo", author: null, language: "es" }], authors: [], notes: null, ...patch,
});

async function setup({ text = "Se llama Lola", result = answer() as object, familyLimit = 15 } = {}) {
  const calls: { url: string; body: any; headers: any }[] = [];
  const fake = async (url: string, init: any) => {
    calls.push({ url, body: init.body, headers: init.headers });
    return url.endsWith("/transcriptions")
      ? Response.json({ text, usage: { type: "tokens", input_tokens: 90, output_tokens: 20 } })
      : Response.json({ status: "completed", output: [{ content: [{ type: "output_text", text: JSON.stringify(result) }] }] });
  };
  const unused = async () => { throw new Error("unused"); };
  const { app, family, db } = await start((db) => {
    const options = { db, apiKey: "k", familyLimit, fetch: fake as never };
    return { ai: { listen: createListen(createAsk(options), createTranscribe(options)), scan: unused, describe: unused } };
  });
  const { cookie, send } = await family();
  const speak = async (type = "audio/webm;codecs=opus", size = 2000) => {
    const res = await app.request("/api/listen", { method: "POST", headers: { Cookie: cookie, "Content-Type": type }, body: new Uint8Array(size) });
    return { status: res.status, body: (await res.json()) as any };
  };
  return { calls, speak, send, db };
}

test("turns a voice message into a profile, without storing it", async () => {
  const { calls, speak, db, send } = await setup();
  const { status, body } = await speak();
  assert.equal(status, 200);
  assert.deepEqual([body.text, body.nickname, body.age, body.languages.en, body.interests], ["Se llama Lola", "Lola", 5, { exposure: "regular", reading: null }, ["animals", "space"]]);
  const form = calls[0].body as FormData;
  assert.equal((form.get("file") as File).name, "message.webm");
  assert.equal((form.get("file") as File).size, 2000);
  assert.deepEqual([form.get("model"), form.getAll("languages[]")], ["gpt-transcribe", ["es", "en"]]);
  assert.ok(!("Content-Type" in calls[0].headers), "the form sets its own boundary");
  assert.equal(JSON.parse(calls[1].body).input, "Se llama Lola");
  assert.equal(JSON.parse(calls[1].body).store, false);
  assert.deepEqual((await send("/api/children")).body, [], "nothing is saved until the parent confirms");
  assert.equal((await db.prepare("SELECT count(*) AS n FROM ai_calls").first<{ n: number }>())!.n, 2);
});

test("accepts an iPhone recording, and text without transcribing it", async () => {
  const { calls, speak, send } = await setup();
  await speak("audio/mp4");
  assert.equal((calls[0].body.get("file") as File).name, "message.m4a");
  calls.length = 0;
  assert.equal((await send("/api/listen", "POST", { text: "Tiene 5 años" })).body.age, 5);
  assert.equal(calls.length, 1);
});

test("drops anything outside the profile's values", async () => {
  const { speak } = await setup({ result: answer({ age: 300, interests: ["football", "sea"], nickname: "x".repeat(200) }) });
  const { body } = await speak();
  assert.deepEqual([body.age, body.interests, body.nickname.length], [null, ["sea"], 40]);
});

test("refuses silence, empty text, other files and oversized recordings, and keeps to the limit", async () => {
  const silent = await setup({ text: "  " });
  assert.equal((await silent.speak()).body.code, "noSpeech");
  assert.equal(silent.calls.length, 1, "no second call for silence");
  const { calls, speak, send } = await setup({ familyLimit: 3 });
  assert.equal((await send("/api/listen", "POST", { text: " " })).body.code, "required");
  assert.equal((await speak("video/mp4")).status, 400);
  assert.equal((await speak("audio/webm", 4_100_000)).body.code, "audio");
  assert.equal(calls.length, 0);
  assert.equal((await speak()).status, 200);
  assert.equal((await speak()).body.code, "aiLimit");
});
