import { test } from "node:test";
import assert from "node:assert/strict";
import { bestMatch } from "@whatbook/shared";
import { createAsk } from "./openai.js";
import { createScan } from "./scan.js";
import { setup as start } from "./testing.js";

const unused = async () => { throw new Error("unused"); };

const PHOTO = "data:image/jpeg;base64,/9j/4AAQ";

async function setup(respond: () => Response) {
  const calls: any[] = [];
  const fake = async (_url: string, init: { body: string }) => (calls.push(JSON.parse(init.body)), respond());
  const { family } = await start((db) => ({
    ai: { scan: createScan(createAsk({ db, apiKey: "k", fetch: fake as never })), describe: unused, listen: unused },
  }));
  const { send } = await family();
  const scan = async (...photos: unknown[]) => {
    const { status, body } = await send("/api/scan", "POST", { photos });
    return { status, body };
  };
  return { calls, scan };
}
const reply = (books: object[]) => Response.json({ status: "completed", output: [{ content: [{ type: "output_text", text: JSON.stringify({ books }) }] }] });

test("reads titles from several photos with one call", async () => {
  const { calls, scan } = await setup(() => reply([{ title: " Elmer ", author: "David McKee", isbn: "978-84-939877-4-9", language: "es" }, { title: "Otro", author: null, isbn: "9788493987740", language: null }, { title: " ", author: null, isbn: null, language: null }]));
  assert.deepEqual((await scan(PHOTO, PHOTO)).body, [
    { title: "Elmer", author: "David McKee", isbn: "9788493987749", language: "es" },
    { title: "Otro", author: null, isbn: null, language: null },
  ], "a misread ISBN is dropped, not the book");
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].input[0].content.map((c: any) => c.image_url), [PHOTO, PHOTO]);
  assert.equal(calls[0].store, false);
});

test("refuses anything but a reasonable photo without calling the model", async () => {
  const { calls, scan } = await setup(() => reply([]));
  for (const bad of [undefined, "https://example.com/a.jpg", "data:text/html;base64,AAAA", PHOTO + "A".repeat(6_000_000), PHOTO + "A".repeat(8_000_000)]) {
    assert.deepEqual(await scan(bad), { status: 400, body: { code: "photo", field: "photo" } });
  }
  assert.equal((await scan()).body.code, "photo", "none");
  assert.equal((await scan(...Array(7).fill(PHOTO))).body.code, "photo", "too many");
  assert.equal((await scan(PHOTO, "nope")).body.code, "photo", "one bad photo");
  assert.equal(calls.length, 0);
});

test("a failed photo can be tried again", async () => {
  let ok = false;
  const { scan } = await setup(() => (ok ? reply([]) : new Response("", { status: 500 })));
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
