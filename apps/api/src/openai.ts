import { ValidationError } from "@whatbook/shared";
import type { Database } from "./db.js";

export interface Question {
  name: string;
  instructions: string;
  input: string | object[];
  schema: object;
  maxOutputTokens: number;
}
/** Asks the model one question and returns its JSON answer. */
export type Ask = (question: Question, familyId: string) => Promise<any>;

interface Options {
  db: Database;
  apiKey: string;
  model?: string;
  /** Most model calls per UTC day, for every family together. Failed calls count too. */
  dailyLimit?: number;
  /** The same for one family, so that nobody uses up everyone's share. */
  familyLimit?: number;
  fetch?: typeof fetch;
}

/** Strict schemas need every property listed as required and no others allowed. */
export const object = (properties: Record<string, object>) => ({
  type: "object", properties, required: Object.keys(properties), additionalProperties: false,
});

export function createAsk({ db, apiKey, model = "gpt-6-luna", dailyLimit = 50, familyLimit = 15, fetch: post = (...args) => fetch(...args) }: Options): Ask {
  return async ({ name, instructions, input, schema, maxOutputTokens }, familyId) => {
    const now = new Date().toISOString();
    // Counting and reserving in one statement, so that simultaneous calls cannot slip past the limit.
    const call = await db.prepare(
      `INSERT INTO ai_calls (at, family_id, model) SELECT ?1, ?2, ?3
       WHERE (SELECT count(*) FROM ai_calls WHERE at >= ?4) < ?5
         AND (SELECT count(*) FROM ai_calls WHERE at >= ?4 AND family_id = ?2) < ?6
       RETURNING id`,
    ).bind(now, familyId, model, now.slice(0, 10), dailyLimit, familyLimit).first<{ id: number }>();
    if (!call) throw new ValidationError("aiLimit");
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
      await db.prepare("UPDATE ai_calls SET input_tokens = ?, output_tokens = ? WHERE id = ?")
        .bind(data.usage?.input_tokens ?? null, data.usage?.output_tokens ?? null, call.id).run();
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
