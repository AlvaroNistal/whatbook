import { TRAITS, type BookDna } from "./dna.js";
import type { EditionInput, Language, WorkInput } from "./index.js";

/** What the forms hold while a book is being edited: text for every field, empty when unknown. */
export interface EditionDraft {
  title: string;
  language: Language;
  publisher: string;
  translator: string;
  isbn: string;
  /** Comes from the catalogue; not typed by hand. */
  coverUrl: string | null;
  owned: boolean;
}
export interface WorkDraft {
  author: string;
  illustrator: string;
  originalLanguage: Language | "";
  ageMin: string;
  ageMax: string;
  notes: string;
}

export const editionDraft = (e?: EditionInput): EditionDraft => ({
  title: e?.title ?? "",
  language: e?.language ?? "es",
  publisher: e?.publisher ?? "",
  translator: e?.translator ?? "",
  isbn: e?.isbn ?? "",
  coverUrl: e?.coverUrl ?? null,
  owned: e?.owned ?? true,
});
export const workDraft = (w?: WorkInput): WorkDraft => ({
  author: w?.author ?? "",
  illustrator: w?.illustrator ?? "",
  originalLanguage: w?.originalLanguage ?? "",
  ageMin: w?.ageMin?.toString() ?? "",
  ageMax: w?.ageMax?.toString() ?? "",
  notes: w?.notes ?? "",
});

export const toEditionInput = (d: EditionDraft): EditionInput => ({
  ...d,
  publisher: d.publisher || null,
  translator: d.translator || null,
  isbn: d.isbn || null,
});
/** Without the Book DNA, which has its own form: leaving it out keeps it as it is. */
export const toWorkInput = (d: WorkDraft): Omit<WorkInput, "dna"> => ({
  author: d.author || null,
  illustrator: d.illustrator || null,
  originalLanguage: d.originalLanguage || null,
  ageMin: d.ageMin === "" ? null : Number(d.ageMin),
  ageMax: d.ageMax === "" ? null : Number(d.ageMax),
  notes: d.notes || null,
});

export const BLANK_DNA: BookDna = {
  genre: "story",
  format: "readAloud",
  topics: [],
  themes: [],
  traits: Object.fromEntries(TRAITS.map((t) => [t, 0])) as BookDna["traits"],
  source: "parent",
};
