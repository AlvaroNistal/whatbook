import { ValidationError } from "@whatbook/shared";
import type { Database } from "./db.js";

export interface Question {
  name: string;
  instructions: string;
  input: string | object[];
  schema: object;
  maxOutputTokens: number;
}
/** Asks the model one question and returns its JSON answer. No family when the administrator asks: only the total limit counts. */
export type Ask = (question: Question, familyId: string | null) => Promise<any>;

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

/** Turns a recording into text. */
export type Transcribe = (audio: Blob, familyId: string) => Promise<string>;

/**
 * Counts a call against today's limits before making it, and returns how to record the tokens it used.
 * "needed" is how many calls the whole task takes, so that it does not start without room to finish.
 */
async function reserve({ db, dailyLimit = 50, familyLimit = 15 }: Options, model: string, familyId: string | null, needed = 1) {
  const now = new Date().toISOString();
  // Counting and reserving in one statement, so that simultaneous calls cannot slip past the limit.
  const call = await db.prepare(
    `INSERT INTO ai_calls (at, family_id, model) SELECT ?1, ?2, ?3
     WHERE (SELECT count(*) FROM ai_calls WHERE at >= ?4) <= ?5
       AND (SELECT count(*) FROM ai_calls WHERE at >= ?4 AND family_id = ?2) <= ?6
     RETURNING id`,
  ).bind(now, familyId, model, now.slice(0, 10), dailyLimit - needed, familyLimit - needed).first<{ id: number }>();
  if (!call) throw new ValidationError("aiLimit");
  return async (usage?: { input_tokens?: number; output_tokens?: number }) => {
    try {
      await db.prepare("UPDATE ai_calls SET input_tokens = ?, output_tokens = ? WHERE id = ?")
        .bind(usage?.input_tokens ?? null, usage?.output_tokens ?? null, call.id).run();
    } catch {
      // The answer is already paid for; losing this count must not lose the answer.
      console.warn("could not record the tokens used");
    }
  };
}

export function createAsk(options: Options): Ask {
  const { apiKey, model = "gpt-6-luna", fetch: post = (...args) => fetch(...args) } = options;
  return async ({ name, instructions, input, schema, maxOutputTokens }, familyId) => {
    const used = await reserve(options, model, familyId);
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
      await used(data.usage);
      const text = (data.output ?? []).flatMap((item: any) => item.content ?? []).find((c: any) => c.type === "output_text")?.text;
      if (data.status !== "completed" || !text) throw new Error(`OpenAI gave no answer (${data.incomplete_details?.reason ?? data.status})`);
      try {
        return JSON.parse(text);
      } catch {
        // The parser's own message quotes the answer, which may be about a child.
        throw new Error("OpenAI's answer was not valid JSON");
      }
    } catch (err) {
      // No automatic retry: each attempt costs money, so trying again is the parent's choice.
      console.warn(`${name} failed:`, err instanceof Error ? err.message : err);
      throw new ValidationError("aiOff");
    }
  };
}

/** The extension tells OpenAI the format; browsers record one of these. */
const EXTENSIONS: Record<string, string> = { "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/wav": "wav" };
export const isAudio = (type: string) => type in EXTENSIONS;

export function createTranscribe(options: Options): Transcribe {
  const { apiKey, fetch: post = (...args) => fetch(...args) } = options;
  const model = "gpt-transcribe";
  return async (audio, familyId) => {
    // What they say is then matched to the profile, which is a second call.
    const used = await reserve(options, model, familyId, 2);
    try {
      const form = new FormData();
      form.set("file", audio, `message.${EXTENSIONS[audio.type]}`);
      form.set("model", model);
      form.set("response_format", "json");
      form.append("languages[]", "es");
      form.append("languages[]", "en");
      const res = await post("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) throw new Error(`OpenAI answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const data: any = await res.json();
      await used(data.usage);
      return String(data.text ?? "");
    } catch (err) {
      console.warn("transcription failed:", err instanceof Error ? err.message : err);
      throw new ValidationError("aiOff");
    }
  };
}
