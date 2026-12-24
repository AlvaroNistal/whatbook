import type { DatabaseSync } from "node:sqlite";
import { fold, FORMATS, GENRES, parseDna, THEMES, TOPICS, TRAITS, ValidationError, type BookDna, type Trait, type Work } from "@whatbook/shared";

/** Drafts a book's DNA with a language model. Every answer is kept, so a book is never paid for twice. */
export type Describe = (work: Work) => Promise<BookDna>;

interface Options {
  db: DatabaseSync;
  apiKey: string;
  model?: string;
  /** Most model calls per UTC day, across all families. Failed calls count too. */
  dailyLimit?: number;
  fetch?: typeof fetch;
}

const TRAIT_GUIDE: Record<Trait, string> = {
  humour: "how funny it is",
  adventure: "journeys, action and exploring",
  rhyme: "rhyming text",
  repetition: "repeated phrases or structure",
  vocabulary: "how rich or unusual the words are",
  textDensity: "how much text there is per page",
  complexity: "how demanding the plot or ideas are",
  visual: "how much the pictures carry the book",
  intensity: "how scary, sad or tense it gets",
};

const INSTRUCTIONS = `You describe published children's books (ages 2 to 8) for a family library.
You get a book's titles and author. Set "known" to true only if you recognise this exact book and remember its content.
If you do not, set "known" to false; never guess from the title. The other fields are then ignored.
Give one to three topics and themes, only those central to the book; leave a list empty if none fits.
Rate each trait 0 (none), 1 (a little), 2 (quite a lot) or 3 (a lot), compared with other picture books:
${TRAITS.map((t) => `- ${t}: ${TRAIT_GUIDE[t]}`).join("\n")}
genre "concept" means books about colours, numbers, feelings and the like. format "earlyReader" means made for children to read alone.`;

const object = (properties: Record<string, object>) => ({
  type: "object", properties, required: Object.keys(properties), additionalProperties: false,
});
const SCHEMA = object({
  known: { type: "boolean" },
  genre: { type: "string", enum: GENRES },
  format: { type: "string", enum: FORMATS },
  topics: { type: "array", items: { type: "string", enum: TOPICS } },
  themes: { type: "array", items: { type: "string", enum: THEMES } },
  traits: object(Object.fromEntries(TRAITS.map((t) => [t, { type: "integer", enum: [0, 1, 2, 3] }]))),
});

export function createDescribe({ db, apiKey, model = "gpt-6-luna", dailyLimit = 50, fetch: post = fetch }: Options): Describe {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_books (key TEXT PRIMARY KEY, dna TEXT);
    CREATE TABLE IF NOT EXISTS ai_calls (at TEXT NOT NULL, model TEXT NOT NULL, input_tokens INTEGER, output_tokens INTEGER);
  `);
  const running = new Map<string, Promise<BookDna | null>>();

  /** Null means the model does not know the book. */
  async function ask(work: Work): Promise<BookDna | null> {
    const { used } = db.prepare("SELECT count(*) AS used FROM ai_calls WHERE at >= ?").get(new Date().toISOString().slice(0, 10)) as { used: number };
    if (used >= dailyLimit) throw new ValidationError("aiLimit");
    const { lastInsertRowid } = db.prepare("INSERT INTO ai_calls (at, model) VALUES (?, ?)").run(new Date().toISOString(), model);
    try {
      const res = await post("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          instructions: INSTRUCTIONS,
          // Only public facts about the book are sent: nothing about the family, its notes or its children.
          input: JSON.stringify({
            titles: work.editions.map((e) => ({ title: e.title, language: e.language })),
            author: work.author,
            illustrator: work.illustrator,
          }),
          reasoning: { effort: "low" },
          max_output_tokens: 3000,
          store: false,
          text: { format: { type: "json_schema", name: "book_dna", strict: true, schema: SCHEMA } },
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) throw new Error(`OpenAI answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const data: any = await res.json();
      db.prepare("UPDATE ai_calls SET input_tokens = ?, output_tokens = ? WHERE rowid = ?")
        .run(data.usage?.input_tokens ?? null, data.usage?.output_tokens ?? null, lastInsertRowid);
      const text = (data.output ?? []).flatMap((item: any) => item.content ?? []).find((c: any) => c.type === "output_text")?.text;
      if (data.status !== "completed" || !text) throw new Error(`OpenAI gave no answer (${data.incomplete_details?.reason ?? data.status})`);
      const answer = JSON.parse(text);
      return answer.known ? parseDna({ ...answer, source: "ai" }) : null;
    } catch (err) {
      // No automatic retry: each attempt costs money, so trying again is the parent's choice.
      console.warn("Book DNA failed:", err instanceof Error ? err.message : err);
      throw new ValidationError("aiOff");
    }
  }

  return async (work) => {
    const keys = work.editions.map((e) => fold(`${e.title}|${work.author ?? ""}`));
    let result: BookDna | null | undefined;
    for (const key of keys) {
      const row = db.prepare("SELECT dna FROM ai_books WHERE key = ?").get(key) as { dna: string | null } | undefined;
      if (row) result = row.dna ? JSON.parse(row.dna) : (result ?? null);
      if (result) break;
    }
    if (result === undefined) {
      // Two taps, or two families adding the same book at once, share one call.
      let call = keys.map((k) => running.get(k)).find(Boolean);
      if (!call) {
        call = ask(work);
        keys.forEach((k) => running.set(k, call!));
        try {
          result = await call;
        } finally {
          keys.forEach((k) => running.delete(k));
        }
      } else result = await call;
      for (const key of keys) db.prepare("INSERT OR REPLACE INTO ai_books (key, dna) VALUES (?, ?)").run(key, result && JSON.stringify(result));
    }
    if (!result) throw new ValidationError("aiUnknown");
    return result;
  };
}
