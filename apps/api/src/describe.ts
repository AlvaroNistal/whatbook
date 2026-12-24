import { fold, FORMATS, GENRES, parseDna, THEMES, TOPICS, TRAITS, ValidationError, type BookDna, type Trait, type Work } from "@whatbook/shared";
import type { Database } from "./db.js";
import { object, type Ask } from "./openai.js";

/** Drafts a book's DNA with a language model. Every answer is kept, so a book is never paid for twice. */
export type Describe = (work: Work, familyId: string) => Promise<BookDna>;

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

export function createDescribe(db: Database, model: Ask): Describe {
  /** Null means the model does not know the book. */
  async function ask(work: Work, familyId: string): Promise<BookDna | null> {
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
    }, familyId);
    if (!answer.known) return null;
    try {
      return parseDna({ ...answer, source: "ai" });
    } catch (err) {
      console.warn("book_dna gave an unusable answer:", err);
      throw new ValidationError("aiOff");
    }
  }

  return async (work, familyId) => {
    const keys = work.editions.map((e) => fold(`${e.title}|${work.author ?? ""}`));
    const { results } = await db.prepare("SELECT dna FROM ai_books WHERE key IN (SELECT value FROM json_each(?)) ORDER BY dna IS NULL")
      .bind(JSON.stringify(keys)).all<{ dna: string | null }>();
    // A row with no DNA means we asked before and the model did not know the book.
    let result: BookDna | null = results[0]?.dna ? JSON.parse(results[0].dna) : null;
    if (!results.length) {
      result = await ask(work, familyId);
      await db.prepare("INSERT OR REPLACE INTO ai_books (key, dna) SELECT value, ? FROM json_each(?)")
        .bind(result && JSON.stringify(result), JSON.stringify(keys)).run();
    }
    if (!result) throw new ValidationError("aiUnknown");
    return result;
  };
}
