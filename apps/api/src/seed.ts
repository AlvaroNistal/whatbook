import { parseChildInput, parseEditionInput, parseWorkInput, TRAITS, type BookDna, type Language, type Theme, type Topic } from "@whatbook/shared";
import type { ChildStore } from "./children.js";
import type { NewWork, WorkStore } from "./works.js";

/*
 * The starting list of books. Titles, authors and illustrators are real books. ISBNs, publishers and
 * translators are left empty because they have not been checked against a catalogue.
 * Ages and Book DNA are editorial estimates, marked as such in the app.
 */

// shelf: which editions the sample family owns ("-" means none).
type Shelf = "es" | "en" | "both" | "-";
type SampleBook = [
  es: string | null, en: string | null, original: Language, author: string, illustrator: string | null,
  ages: [number, number], shelf: Shelf, genre: BookDna["genre"], topics: Topic[], themes: Theme[],
  // humour adventure rhyme repetition vocabulary textDensity complexity visual intensity
  traits: string,
];

const BOOKS: SampleBook[] = [
  ["El grúfalo", "The Gruffalo", "en", "Julia Donaldson", "Axel Scheffler", [3, 7], "es", "rhymingStory", ["animals", "monsters", "nature"], ["cleverness", "courage"], "323321221"],
  ["La hija del grúfalo", "The Gruffalo’s Child", "en", "Julia Donaldson", "Axel Scheffler", [3, 7], "-", "rhymingStory", ["animals", "monsters", "nature"], ["courage", "curiosity"], "223221222"],
  ["¡Cómo mola tu escoba!", "Room on the Broom", "en", "Julia Donaldson", "Axel Scheffler", [3, 7], "en", "rhymingStory", ["magic", "animals"], ["friendship", "kindness"], "233322221"],
  ["El caracol y la ballena", "The Snail and the Whale", "en", "Julia Donaldson", "Axel Scheffler", [3, 7], "-", "rhymingStory", ["sea", "animals", "nature"], ["friendship", "courage"], "133222231"],
  ["La pequeña oruga glotona", "The Very Hungry Caterpillar", "en", "Eric Carle", "Eric Carle", [2, 5], "both", "concept", ["animals", "food", "nature"], ["growingUp"], "100311130"],
  ["Oso pardo, oso pardo, ¿qué ves ahí?", "Brown Bear, Brown Bear, What Do You See?", "en", "Bill Martin Jr.", "Eric Carle", [1, 4], "en", "concept", ["animals", "colours"], [], "102311030"],
  ["El gato en el sombrero", "The Cat in the Hat", "en", "Dr. Seuss", "Dr. Seuss", [4, 8], "en", "rhymingStory", ["animals", "family"], ["imagination"], "323212221"],
  ["Huevos verdes con jamón", "Green Eggs and Ham", "en", "Dr. Seuss", "Dr. Seuss", [4, 8], "-", "rhymingStory", ["food"], ["curiosity", "perseverance"], "313311120"],
  ["¡Oh, cuán lejos llegarás!", "Oh, the Places You’ll Go!", "en", "Dr. Seuss", "Dr. Seuss", [5, 8], "-", "rhymingStory", [], ["courage", "perseverance", "growingUp"], "123123321"],
  ["Vamos a cazar un oso", "We’re Going on a Bear Hunt", "en", "Michael Rosen", "Helen Oxenbury", [2, 6], "es", "story", ["animals", "nature", "family"], ["courage"], "232311132"],
  ["El tigre que vino a tomar el té", "The Tiger Who Came to Tea", "en", "Judith Kerr", "Judith Kerr", [3, 6], "es", "story", ["animals", "food", "family"], ["imagination"], "210212221"],
  [null, "Mog the Forgetful Cat", "en", "Judith Kerr", "Judith Kerr", [3, 7], "-", "story", ["animals", "family"], ["love"], "210223221"],
  ["Perdido y encontrado", "Lost and Found", "en", "Oliver Jeffers", "Oliver Jeffers", [3, 7], "es", "story", ["animals", "sea"], ["friendship", "kindness"], "130112231"],
  ["Cómo atrapar una estrella", "How to Catch a Star", "en", "Oliver Jeffers", "Oliver Jeffers", [3, 6], "-", "story", ["space", "sea"], ["perseverance", "imagination", "friendship"], "120212231"],
  ["El increíble niño comelibros", "The Incredible Book Eating Boy", "en", "Oliver Jeffers", "Oliver Jeffers", [4, 8], "en", "story", ["books", "school"], ["curiosity"], "310122231"],
  ["Aquí estamos", "Here We Are", "en", "Oliver Jeffers", "Oliver Jeffers", [3, 8], "-", "nonfiction", ["science", "space", "nature"], ["curiosity", "kindness"], "100022231"],
  ["Donde viven los monstruos", "Where the Wild Things Are", "en", "Maurice Sendak", "Maurice Sendak", [3, 7], "es", "story", ["monsters", "bedtime"], ["emotions", "imagination"], "130112232"],
  ["Elmer", "Elmer", "en", "David McKee", "David McKee", [2, 6], "es", "story", ["animals", "colours"], ["identity", "friendship"], "210112130"],
  ["Adivina cuánto te quiero", "Guess How Much I Love You", "en", "Sam McBratney", "Anita Jeram", [2, 5], "es", "story", ["animals", "bedtime", "family"], ["love"], "100311120"],
  ["¿Cómo dan las buenas noches los dinosaurios?", "How Do Dinosaurs Say Good Night?", "en", "Jane Yolen", "Mark Teague", [2, 6], "-", "rhymingStory", ["dinosaurs", "bedtime", "family"], ["love", "growingUp"], "303211130"],
  ["El monstruo de colores", "The Color Monster", "es", "Anna Llenas", "Anna Llenas", [2, 6], "es", "concept", ["colours", "monsters"], ["emotions"], "100212131"],
  ["Te quiero (casi siempre)", null, "es", "Anna Llenas", "Anna Llenas", [3, 7], "es", "story", ["animals", "nature"], ["love", "identity", "friendship"], "100122231"],
  ["¿De qué color es un beso?", "What Color Is a Kiss?", "es", "Rocio Bonilla", "Rocio Bonilla", [3, 6], "es", "story", ["colours"], ["imagination", "curiosity", "love"], "200212130"],
  ["La montaña de libros más alta del mundo", null, "es", "Rocio Bonilla", "Rocio Bonilla", [4, 8], "es", "story", ["books"], ["imagination", "perseverance"], "110122231"],
  ["Daniela pirata", null, "es", "Susanna Isern", "Gómez", [4, 8], "es", "story", ["sea"], ["courage", "perseverance", "identity"], "231122221"],
  ["El emocionómetro del inspector Drilo", null, "es", "Susanna Isern", "Mónica Carretero", [3, 8], "es", "nonfiction", ["animals"], ["emotions"], "100123220"],
  ["Emocionario", null, "es", "Cristina Núñez Pereira y Rafael R. Valcárcel", null, [5, 10], "-", "nonfiction", [], ["emotions"], "000033320"],
  [null, "There’s No Place Like Space!", "en", "Tish Rabe", "Aristides Ruiz", [4, 8], "en", "nonfiction", ["space", "science"], ["curiosity"], "213123220"],
];

/** The books in the list, with or without the sample family's ownership. */
function books(withOwners: boolean): NewWork[] {
  return BOOKS.map(([es, en, original, author, illustrator, [ageMin, ageMax], shelf, genre, topics, themes, traits]) => ({
    ...parseWorkInput({
      author, illustrator, originalLanguage: original, ageMin, ageMax,
      dna: {
        genre,
        format: genre === "concept" ? "interactive" : "readAloud",
        topics,
        themes,
        traits: Object.fromEntries(TRAITS.map((t, i) => [t, Number(traits[i])])),
        source: "estimate",
      },
    }),
    editions: ([["es", es], ["en", en]] as const)
      .filter((e): e is [Language, string] => e[1] !== null)
      .map(([language, title]) => parseEditionInput({ title, language, owned: withOwners && (shelf === language || shelf === "both") })),
  }));
}

/** What every new family starts with: suggestions to discover, none of them marked as at home. */
export const starterBooks = () => books(false);

/** A made-up family for the preview and the tests. */
export async function seedSample(works: WorkStore, children: ChildStore): Promise<void> {
  const list = books(true);
  const ids = await works.addAll(list);
  const favourites = (...titles: string[]) => titles.map((t) => ids[list.findIndex((w) => w.editions[0].title === t)]);
  const languages = { es: { exposure: "dominant", reading: "starting" }, en: { exposure: "regular", reading: "notYet" } };
  const year = new Date().getFullYear();
  await children.create(parseChildInput({
    nickname: "Leo", birthYear: year - 6, languages,
    interests: ["animals", "dinosaurs", "science"], styles: ["adventure", "humour"],
    favouriteWorkIds: favourites("El grúfalo", "Vamos a cazar un oso", "Daniela pirata"),
    favouriteAuthors: ["Julia Donaldson"],
  }));
  await children.create(parseChildInput({
    nickname: "Grace", birthYear: year - 5, languages,
    interests: ["animals", "colours"], styles: ["humour", "visual"],
    favouriteWorkIds: favourites("Elmer", "¿De qué color es un beso?", "Perdido y encontrado"),
  }));
}
