import type { DatabaseSync } from "node:sqlite";
import { ValidationError } from "@whatbook/shared";

export interface Question {
  name: string;
  instructions: string;
  input: string | object[];
  schema: object;
  maxOutputTokens: number;
}
/** Asks the model one question and returns its JSON answer. */
export type Ask = (question: Question) => Promise<any>;

interface Options {
  db: DatabaseSync;
  apiKey: string;
  model?: string;
  /** Most model calls per UTC day, for every feature and family together. Failed calls count too. */
  dailyLimit?: number;
  fetch?: typeof fetch;
}

/** Strict schemas need every property listed as required and no others allowed. */
export const object = (properties: Record<string, object>) => ({
  type: "object", properties, required: Object.keys(properties), additionalProperties: false,
});

export function createAsk({ db, apiKey, model = "gpt-6-luna", dailyLimit = 50, fetch: post = fetch }: Options): Ask {
  db.exec("CREATE TABLE IF NOT EXISTS ai_calls (at TEXT NOT NULL, model TEXT NOT NULL, input_tokens INTEGER, output_tokens INTEGER)");

  return async ({ name, instructions, input, schema, maxOutputTokens }) => {
    const now = new Date().toISOString();
    const { used } = db.prepare("SELECT count(*) AS used FROM ai_calls WHERE at >= ?").get(now.slice(0, 10)) as { used: number };
    if (used >= dailyLimit) throw new ValidationError("aiLimit");
    const { lastInsertRowid } = db.prepare("INSERT INTO ai_calls (at, model) VALUES (?, ?)").run(now, model);
    try {
      const res = await post("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model, instructions, input,
          reasoning: { effort: "low" },
          max_output_tokens: maxOutputTokens,
          store: false,
          text: { format: { type: "json_schema", name, strict: true, schema } },
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) throw new Error(`OpenAI answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const data: any = await res.json();
      db.prepare("UPDATE ai_calls SET input_tokens = ?, output_tokens = ? WHERE rowid = ?")
        .run(data.usage?.input_tokens ?? null, data.usage?.output_tokens ?? null, lastInsertRowid);
      const text = (data.output ?? []).flatMap((item: any) => item.content ?? []).find((c: any) => c.type === "output_text")?.text;
      if (data.status !== "completed" || !text) throw new Error(`OpenAI gave no answer (${data.incomplete_details?.reason ?? data.status})`);
      return JSON.parse(text);
    } catch (err) {
      // No automatic retry: each attempt costs money, so trying again is the parent's choice.
      console.warn(`${name} failed:`, err instanceof Error ? err.message : err);
      throw new ValidationError("aiOff");
    }
  };
}
