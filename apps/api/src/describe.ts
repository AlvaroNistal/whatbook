import type { DatabaseSync } from "node:sqlite";
import { fold, FORMATS, GENRES, parseDna, THEMES, TOPICS, TRAITS, ValidationError, type BookDna, type Trait, type Work } from "@whatbook/shared";
import { object, type Ask } from "./openai.js";

/** Drafts a book's DNA with a language model. Every answer is kept, so a book is never paid for twice. */
export type Describe = (work: Work) => Promise<BookDna>;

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

const SCHEMA = object({
  known: { type: "boolean" },
  genre: { type: "string", enum: GENRES },
  format: { type: "string", enum: FORMATS },
  topics: { type: "array", items: { type: "string", enum: TOPICS } },
  themes: { type: "array", items: { type: "string", enum: THEMES } },
  traits: object(Object.fromEntries(TRAITS.map((t) => [t, { type: "integer", enum: [0, 1, 2, 3] }]))),
});

export function createDescribe(db: DatabaseSync, model: Ask): Describe {
  db.exec("CREATE TABLE IF NOT EXISTS ai_books (key TEXT PRIMARY KEY, dna TEXT)");
  const running = new Map<string, Promise<BookDna | null>>();

  /** Null means the model does not know the book. */
  async function ask(work: Work): Promise<BookDna | null> {
    const answer = await model({
      name: "book_dna",
      instructions: INSTRUCTIONS,
      // Only public facts about the book are sent: nothing about the family, its notes or its children.
      input: JSON.stringify({
        titles: work.editions.map((e) => ({ title: e.title, language: e.language })),
        author: work.author,
        illustrator: work.illustrator,
      }),
      schema: SCHEMA,
      maxOutputTokens: 3000,
    });
    if (!answer.known) return null;
    try {
      return parseDna({ ...answer, source: "ai" });
    } catch (err) {
      console.warn("book_dna gave an unusable answer:", err);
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
