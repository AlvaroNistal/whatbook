import { FORMATS, GENRES, parseDna, parsePlot, THEMES, TOPICS, TRAITS, ValidationError, words, type BookDna, type Plot, type Trait, type Work } from "@whatbook/shared";
import { hash } from "./accounts.js";
import type { Database } from "./db.js";
import { object, type Ask } from "./openai.js";

export interface Description { dna: BookDna; plot: Plot | null }
/** Drafts a book's DNA and plot with a language model. Every answer is kept, so a book is never paid for twice. */
export type Describe = (work: Work, familyId: string) => Promise<Description>;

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
plot: what the book is about, for a parent deciding whether to read it: two short sentences in your own words, first in natural Spanish from Spain ("es"), then in English ("en").
Tell only what you are sure happens, do not give away the ending, and do not praise the book. If it has no story, say what the child finds in it.
genre "concept" means books about colours, numbers, feelings and the like. format "earlyReader" means made for children to read alone.`;

const SCHEMA = object({
  known: { type: "boolean" },
  plot: object({ es: { type: "string" }, en: { type: "string" } }),
  genre: { type: "string", enum: GENRES },
  format: { type: "string", enum: FORMATS },
  topics: { type: "array", items: { type: "string", enum: TOPICS } },
  themes: { type: "array", items: { type: "string", enum: THEMES } },
  traits: object(Object.fromEntries(TRAITS.map((t) => [t, { type: "integer", enum: [0, 1, 2, 3] }]))),
});

export function createDescribe(db: Database, model: Ask): Describe {
  /** Null means the model does not know the book. */
  async function ask(input: string, familyId: string): Promise<Description | null> {
    const answer = await model({
      name: "book_dna",
      instructions: INSTRUCTIONS,
      input,
      schema: SCHEMA,
      maxOutputTokens: 3000,
    }, familyId);
    if (!answer.known) return null;
    try {
      return { dna: parseDna({ ...answer, source: "ai" }), plot: parsePlot({ ...(answer.plot as object), source: "ai" }) };
    } catch (err) {
      console.warn("book_dna gave an unusable answer:", err);
      throw new ValidationError("aiOff");
    }
  }

  return async (work, familyId) => {
    // Only facts about the book are sent: nothing about the family, its notes or its children.
    const facts = {
      titles: work.editions.map((e) => ({ title: e.title, language: e.language })),
      author: work.author,
      illustrator: work.illustrator,
    };
    // Shared by all families, so an answer only counts for exactly the same question, and what they typed is not readable.
    const key = await hash(JSON.stringify([
      facts.titles.map((t) => `${t.language} ${words(t.title)}`).sort(), words(work.author ?? ""), words(work.illustrator ?? ""),
    ]));
    const saved = await db.prepare("SELECT dna, plot FROM ai_books WHERE key = ?").bind(key).first<{ dna: string | null; plot: string | null }>();
    // A row with no DNA means we asked before and the model did not know the book.
    let result: Description | null = saved?.dna ? { dna: JSON.parse(saved.dna), plot: saved.plot && JSON.parse(saved.plot) } : null;
    if (!saved) {
      result = await ask(JSON.stringify(facts), familyId);
      await db.prepare("INSERT OR REPLACE INTO ai_books (key, dna, plot) VALUES (?, ?, ?)")
        .bind(key, result && JSON.stringify(result.dna), result?.plot ? JSON.stringify(result.plot) : null).run();
    }
    if (!result) throw new ValidationError("aiUnknown");
    return result;
  };
}
