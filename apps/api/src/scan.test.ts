import { test } from "node:test";
import assert from "node:assert/strict";
import { bestMatch } from "@whatbook/shared";
import { createApp } from "./app.js";
import { createChildStore } from "./children.js";
import { openDatabase } from "./db.js";
import { createAsk } from "./openai.js";
import { createScan } from "./scan.js";
import { createWorkStore } from "./works.js";

const PHOTO = "data:image/jpeg;base64,AAAA";

function setup(respond: () => Response) {
  const db = openDatabase(":memory:");
  const calls: any[] = [];
  const fake = async (_url: string, init: { body: string }) => (calls.push(JSON.parse(init.body)), respond());
  const app = createApp(createWorkStore(db), createChildStore(db), async () => [], { scan: createScan(createAsk({ db, apiKey: "k", fetch: fake as never })) });
  const scan = async (photo: unknown) => {
    const res = await app.request("/api/scan", { method: "POST", body: JSON.stringify({ photo }) });
    return { status: res.status, body: (await res.json()) as any };
  };
  return { calls, scan };
}
const reply = (books: object[]) => Response.json({ status: "completed", output: [{ content: [{ type: "output_text", text: JSON.stringify({ books }) }] }] });

test("reads titles from a photo, once per photo", async () => {
  const { calls, scan } = setup(() => reply([{ title: " Elmer ", author: "David McKee", language: "es" }, { title: " ", author: null, language: null }]));
  for (let i = 0; i < 2; i++) assert.deepEqual((await scan(PHOTO)).body, [{ title: "Elmer", author: "David McKee", language: "es" }]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].input[0].content[0].image_url, PHOTO);
  assert.equal(calls[0].store, false);
});

test("refuses anything but a reasonable photo without calling the model", async () => {
  const { calls, scan } = setup(() => reply([]));
  for (const bad of [undefined, "https://example.com/a.jpg", "data:text/html;base64,AAAA", PHOTO + "A".repeat(6_000_000), PHOTO + "A".repeat(8_000_000)]) {
    assert.deepEqual(await scan(bad), { status: 400, body: { code: "photo", field: "photo" } });
  }
  assert.equal(calls.length, 0);
});

test("a failed photo can be tried again", async () => {
  let ok = false;
  const { scan } = setup(() => (ok ? reply([]) : new Response("", { status: 500 })));
  assert.equal((await scan(PHOTO)).body.code, "aiOff");
  ok = true;
  assert.deepEqual((await scan(PHOTO)).body, []);
});

test("matches a scanned title to the right book only", () => {
  const book = (title: string, author: string | null = null, language: "es" | "en" | null = null, coverUrl: string | null = null) => ({ title, author, language, coverUrl });
  const pick = (scanned: ReturnType<typeof book>, ...options: ReturnType<typeof book>[]) => bestMatch(scanned, options)?.title ?? null;
  assert.equal(pick(book("EL GRUFALO"), book("La hija del grúfalo"), book("El Grúfalo: libro interactivo"), book("El grúfalo")), "El grúfalo");
  assert.equal(pick(book("La vaca que puso un huevo"), book("La vaca que puso un huevo 2. La vaca que fue al cole")), null, "a sequel is another book");
  assert.equal(pick(book("Elmer", "David McKee"), book("Elmer", "Otra Persona")), null);
  assert.equal(pick(book("Elmer", "McKee · Traductor"), book("Elmer", "David McKee")), "Elmer");
  assert.equal(pick(book("Elmer", null, "es"), book("Elmer", null, "en")), null);
  assert.equal(bestMatch(book("Elmer", null, "es"), [book("Elmer"), book("Elmer", null, "es", "x")])!.coverUrl, "x");
});
