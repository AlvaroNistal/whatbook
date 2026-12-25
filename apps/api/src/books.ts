import { parseEditionInput, parseWorkInput, TRAITS, words, type BookDna, type Language, type Theme, type Topic } from "@whatbook/shared";
import details from "./books.json" with { type: "json" };
import more from "./more.json" with { type: "json" };
import plots from "./plots.json" with { type: "json" };
import type { NewWork } from "./works.js";

/*
 * Books proposed for the shared catalogue. Families see none of them until each one is approved on the administration page.
 * Titles, authors and illustrators are real books. Ages and Book DNA are editorial estimates, marked as such in the app.
 * plots.json holds what each story is about: first title, author, Spanish and English.
 * books.json holds the ISBN and cover of an edition, only where a public catalogue had the same title by the same author.
 * more.json holds everything about the later books. It is written by scripts/merge-books.mts, not by hand.
 */

export type BookRow = [
  es: string | null, en: string | null, original: Language | null, author: string, illustrator: string | null,
  ages: [number, number], genre: BookDna["genre"], topics: Topic[], themes: Theme[],
  // humour adventure rhyme repetition vocabulary textDensity complexity visual intensity
  traits: string,
  format?: BookDna["format"],
];

const PLOTS = new Map(plots.map(([title, , es, en]) => [title, { es, en, source: "estimate" }]));

export function toWork([es, en, originalLanguage, author, illustrator, [ageMin, ageMax], genre, topics, themes, traits, format]: BookRow,
  edition: (title: string, language: Language) => object = () => ({}), plot: object | undefined = PLOTS.get((es ?? en)!)): NewWork {
  return {
    ...parseWorkInput({
      author, illustrator, originalLanguage, ageMin, ageMax,
      dna: {
        genre,
        format: format ?? (genre === "concept" ? "interactive" : "readAloud"),
        topics,
        themes,
        traits: Object.fromEntries(TRAITS.map((t, i) => [t, Number(traits[i])])),
        source: "estimate",
      },
      plot,
    }),
    editions: ([["es", es], ["en", en]] as const)
      .filter((e): e is [Language, string] => e[1] !== null)
      .map(([language, title]) => parseEditionInput({ title, language, owned: false, ...edition(title, language) })),
  };
}

export const ROWS: BookRow[] = [
  // Ages 2 to 5
  ["Un poco perdido", "A Bit Lost", "en", "Chris Haughton", "Chris Haughton", [1, 4], "story", ["animals", "family", "nature"], ["love"], "200200031"],
  ["¡Shhh! Tenemos un plan", "Shh! We Have a Plan", "en", "Chris Haughton", "Chris Haughton", [2, 5], "story", ["animals", "nature"], ["kindness", "perseverance"], "310300030"],
  [null, "Oh No, George!", "en", "Chris Haughton", "Chris Haughton", [2, 5], "story", ["animals", "food"], ["emotions", "growingUp"], "300200030"],
  [null, "Maybe…", "en", "Chris Haughton", "Chris Haughton", [2, 5], "story", ["animals", "nature"], ["curiosity"], "320200031"],
  ["¿Dónde está Spot?", "Where’s Spot?", "en", "Eric Hill", "Eric Hill", [1, 4], "concept", ["animals", "family"], ["curiosity"], "100300030"],
  ["Querido zoo", "Dear Zoo", "en", "Rod Campbell", "Rod Campbell", [1, 4], "concept", ["animals"], ["curiosity"], "100300030"],
  ["El pollo Pepe", null, "en", "Nick Denchfield", "Ant Parker", [1, 4], "concept", ["animals", "food"], ["growingUp"], "200100030"],
  ["Un libro", "Press Here", null, "Hervé Tullet", "Hervé Tullet", [2, 6], "concept", ["colours", "books"], ["imagination", "curiosity"], "200200030"],
  [null, "Everybody Poos", null, "Taro Gomi", "Taro Gomi", [2, 5], "nonfiction", ["animals", "science"], ["growingUp", "curiosity"], "300200020"],
  [null, "Owl Babies", "en", "Martin Waddell", "Patrick Benson", [2, 5], "story", ["animals", "family"], ["emotions", "love"], "000200031"],
  [null, "Walking Through the Jungle", "en", "Debbie Harter", "Debbie Harter", [2, 5], "rhymingStory", ["animals", "nature"], ["curiosity"], "113300030"],
  [null, "Roadworks", "en", "Sally Sutton", "Brian Lovelock", [2, 5], "rhymingStory", [], ["curiosity"], "003210020"],
  [null, "Construction", "en", "Sally Sutton", "Brian Lovelock", [2, 5], "rhymingStory", ["books"], ["curiosity"], "003210020"],
  [null, "The Whales on the Bus", "en", "Katrina Charman", "Nick Sharratt", [2, 5], "rhymingStory", ["animals"], [], "303300020"],
  ["¿A qué sabe la luna?", null, null, "Michael Grejniec", "Michael Grejniec", [2, 6], "story", ["animals", "food", "space"], ["friendship", "perseverance"], "100310020"],
  ["El topo que quería saber quién se había hecho aquello en su cabeza", "The Story of the Little Mole Who Knew It Was None of His Business", null, "Werner Holzwarth", "Wolf Erlbruch", [3, 7], "story", ["animals"], ["cleverness", "curiosity"], "300310020"],
  ["El pequeño conejo blanco", null, "es", "Xosé Ballesteros", "Óscar Villán", [2, 6], "story", ["animals", "food"], ["courage", "cleverness"], "200310021"],
  ["La cebra Camila", null, "es", "Marisa Núñez", "Óscar Villán", [3, 6], "story", ["animals", "colours"], ["emotions", "kindness"], "102310021"],
  ["Mamá", null, "es", "Mariana Ruiz Johnson", "Mariana Ruiz Johnson", [1, 5], "story", ["family", "animals"], ["love"], "001110030"],
  ["Por cuatro esquinitas de nada", null, null, "Jérôme Ruillier", "Jérôme Ruillier", [3, 7], "concept", ["school"], ["friendship", "identity"], "000100021"],
  // Ages 3 to 7
  [null, "Superworm", "en", "Julia Donaldson", "Axel Scheffler", [3, 6], "rhymingStory", ["animals", "nature"], ["friendship", "courage"], "223221121"],
  ["Zog", "Zog", "en", "Julia Donaldson", "Axel Scheffler", [3, 7], "rhymingStory", ["animals", "magic", "school"], ["perseverance", "identity"], "223222120"],
  [null, "Stick Man", "en", "Julia Donaldson", "Axel Scheffler", [3, 7], "rhymingStory", ["family", "nature"], ["love", "perseverance"], "123322122"],
  [null, "The Highway Rat", "en", "Julia Donaldson", "Axel Scheffler", [3, 7], "rhymingStory", ["animals", "food"], ["cleverness", "kindness"], "233322221"],
  [null, "Monkey Puzzle", "en", "Julia Donaldson", "Axel Scheffler", [2, 6], "rhymingStory", ["animals", "family"], ["love", "cleverness"], "213311120"],
  [null, "Tiddler", "en", "Julia Donaldson", "Axel Scheffler", [3, 7], "rhymingStory", ["sea", "animals", "school"], ["imagination"], "223222220"],
  [null, "The Smeds and the Smoos", "en", "Julia Donaldson", "Axel Scheffler", [3, 7], "rhymingStory", ["space", "family", "colours"], ["love", "kindness"], "323222220"],
  [null, "The Ugly Five", "en", "Julia Donaldson", "Axel Scheffler", [3, 7], "rhymingStory", ["animals", "nature"], ["identity", "love"], "213222120"],
  [null, "Charlie Cook’s Favourite Book", "en", "Julia Donaldson", "Axel Scheffler", [4, 7], "rhymingStory", ["books"], ["imagination"], "223122320"],
  [null, "Tyrannosaurus Drip", "en", "Julia Donaldson", "David Roberts", [3, 7], "rhymingStory", ["dinosaurs"], ["identity", "courage"], "323222221"],
  [null, "The Lion Inside", "en", "Rachel Bright", "Jim Field", [3, 7], "rhymingStory", ["animals"], ["courage", "identity"], "213121120"],
  [null, "The Way Home for Wolf", "en", "Rachel Bright", "Jim Field", [3, 7], "rhymingStory", ["animals", "nature"], ["kindness", "perseverance"], "123122121"],
  [null, "Giraffes Can’t Dance", "en", "Giles Andreae", "Guy Parker-Rees", [3, 6], "rhymingStory", ["animals"], ["identity", "perseverance"], "203111121"],
  [null, "Be Brave Little Penguin", "en", "Giles Andreae", "Guy Parker-Rees", [3, 6], "rhymingStory", ["animals", "sea", "family"], ["courage", "love"], "113111121"],
  [null, "Grumpy Monkey", "en", "Suzanne Lang", "Max Lang", [3, 7], "story", ["animals"], ["emotions", "friendship"], "300211120"],
  ["El monstruo de colores va al cole", "The Colour Monster Goes to School", "es", "Anna Llenas", "Anna Llenas", [3, 6], "story", ["monsters", "school", "colours"], ["emotions", "growingUp"], "200111030"],
  ["Salvaje", "Wild", "en", "Emily Hughes", "Emily Hughes", [3, 7], "story", ["nature", "animals"], ["identity"], "210110131"],
  ["La ballena", "The Storm Whale", "en", "Benji Davies", "Benji Davies", [3, 7], "story", ["sea", "family", "animals"], ["love", "emotions"], "010011131"],
  ["La dragona a la que no le gustaba el fuego", "The Dragon Who Didn’t Like Fire", "en", "Gemma Merino", "Gemma Merino", [3, 6], "story", ["animals", "family"], ["identity", "perseverance"], "210111130"],
  ["El lobo que quería dar la vuelta al mundo", null, null, "Orianne Lallemand", "Éléonore Thuillier", [3, 6], "story", ["animals"], ["curiosity", "friendship"], "230121120"],
  ["La ovejita que vino a cenar", "The Lamb Who Came for Dinner", "en", "Steve Smallman", "Joëlle Dreidemy", [3, 7], "story", ["animals", "food"], ["friendship", "love"], "300121122"],
  ["El arca de Barbapapá", null, null, "Annette Tison", "Talus Taylor", [3, 7], "story", ["animals", "nature"], ["kindness"], "120111121"],
  ["Ponte en mi lugar", null, "es", "Susanna Isern", "Mylène Rigaudie", [3, 7], "story", ["animals"], ["kindness", "friendship"], "200211120"],
  ["El gran libro de los superpoderes", null, "es", "Susanna Isern", "Rocio Bonilla", [4, 8], "story", ["school"], ["identity", "kindness"], "200122120"],
  ["¿Hay algo más aburrido que ser una princesa rosa?", null, "es", "Raquel Díaz Reguera", "Raquel Díaz Reguera", [4, 8], "story", ["magic", "colours"], ["identity", "imagination"], "310221130"],
  ["Guapa", null, "es", "Canizales", "Canizales", [4, 8], "story", ["magic", "monsters"], ["identity"], "300211130"],
  ["Tu cuerpo es tuyo", null, "es", "Lucía Serrano", "Lucía Serrano", [3, 8], "nonfiction", ["science"], ["growingUp", "identity"], "200121120"],
  ["Hermanos", null, "es", "Ariel Andrés Almada", "Sonja Wimmer", [4, 8], "story", ["family"], ["love", "growingUp"], "110121131"],
  ["Vacío", null, "es", "Anna Llenas", "Anna Llenas", [5, 10], "story", [], ["emotions", "perseverance"], "000111232"],
  ["El pez arcoíris", "The Rainbow Fish", null, "Marcus Pfister", "Marcus Pfister", [3, 7], "story", ["sea", "animals", "colours"], ["friendship", "kindness"], "010121130"],
  ["Orejas de mariposa", null, "es", "Luisa Aguilar", "André Neves", [4, 8], "story", ["school"], ["identity", "courage"], "200211131"],
  ["Frederick", "Frederick", "en", "Leo Lionni", "Leo Lionni", [4, 8], "story", ["animals", "nature", "colours"], ["imagination", "identity"], "000121130"],
  ["Nadarín", "Swimmy", "en", "Leo Lionni", "Leo Lionni", [3, 7], "story", ["sea", "animals"], ["courage", "cleverness"], "020121131"],
  ["El punto", "The Dot", "en", "Peter H. Reynolds", "Peter H. Reynolds", [4, 8], "story", ["school", "colours"], ["perseverance", "imagination"], "100011130"],
  ["Ahora no, Bernardo", "Not Now, Bernard", "en", "David McKee", "David McKee", [3, 7], "story", ["monsters", "family"], ["emotions"], "310300131"],
  [null, "Everybody Has Feelings", "en", "Jon Burgerman", "Jon Burgerman", [2, 6], "concept", [], ["emotions"], "202200030"],
  [null, "When Sadness Comes to Call", "en", "Eva Eland", "Eva Eland", [3, 7], "concept", [], ["emotions"], "000100131", "readAloud"],
  [null, "Five Minutes’ Peace", "en", "Jill Murphy", "Jill Murphy", [3, 6], "story", ["family", "animals"], ["love"], "300111120"],
  [null, "Grumpy Duck", "en", "Joyce Dunbar", "Petr Horáček", [2, 5], "story", ["animals", "colours"], ["emotions", "friendship"], "200311030"],
  [null, "The Dragon and the Nibblesome Knight", "en", "Elli Woollard", "Benji Davies", [3, 7], "rhymingStory", ["animals", "magic"], ["friendship", "kindness"], "323222120"],
  [null, "Finn’s Little Fibs", "en", "Tom Percival", "Tom Percival", [3, 7], "story", ["family"], ["emotions", "growingUp"], "100121121"],
  [null, "The Invisible", "en", "Tom Percival", "Tom Percival", [4, 8], "story", ["family"], ["kindness", "identity"], "000121132"],
  [null, "The Café at the Edge of the Woods", "en", "Mikey Please", "Mikey Please", [4, 8], "rhymingStory", ["food", "monsters", "magic"], ["cleverness", "perseverance"], "323132231"],
  [null, "You Choose", "en", "Pippa Goodhart", "Nick Sharratt", [2, 7], "concept", ["family", "food"], ["imagination"], "200200030"],
  [null, "One Snowy Night", "en", "Nick Butterworth", "Nick Butterworth", [3, 6], "story", ["animals", "nature", "bedtime"], ["kindness", "friendship"], "200221120"],
  [null, "I Am NOT a Prince!", "en", "Rachael Davis", "Beatrix Hatcher", [3, 7], "rhymingStory", ["magic", "animals"], ["identity"], "223221120"],
  [null, "There’s a Snake in My School!", "en", "David Walliams", "Tony Ross", [4, 8], "story", ["animals", "school"], ["identity", "imagination"], "320122121"],
  [null, "Knight Owl", "en", "Christopher Denise", "Christopher Denise", [3, 7], "story", ["animals"], ["courage", "cleverness"], "220121131"],
  [null, "The Giving Tree", "en", "Shel Silverstein", "Shel Silverstein", [4, 8], "story", ["nature"], ["love", "kindness"], "000211122"],
  [null, "The Snowman", "en", "Raymond Briggs", "Raymond Briggs", [3, 7], "story", ["nature", "magic"], ["friendship", "imagination"], "120000132"],
  [null, "How the Grinch Stole Christmas!", "en", "Dr. Seuss", "Dr. Seuss", [4, 8], "rhymingStory", ["monsters"], ["kindness", "emotions"], "313332221"],
  ["El Lórax", "The Lorax", "en", "Dr. Seuss", "Dr. Seuss", [5, 9], "rhymingStory", ["nature"], ["kindness", "courage"], "213333321"],
  [null, "The Polar Express", "en", "Chris Van Allsburg", "Chris Van Allsburg", [4, 9], "story", ["magic"], ["imagination"], "030132231"],
  [null, "Don’t Let the Pigeon Drive the Bus!", "en", "Mo Willems", "Mo Willems", [2, 6], "story", ["animals"], ["emotions"], "300200030", "interactive"],
  [null, "The Day the Crayons Quit", "en", "Drew Daywalt", "Oliver Jeffers", [4, 8], "story", ["colours", "school"], ["imagination", "emotions"], "300222220"],
  [null, "Rosie Revere, Engineer", "en", "Andrea Beaty", "David Roberts", [5, 9], "rhymingStory", ["science", "family"], ["perseverance", "curiosity"], "213132220"],
  [null, "Ada Twist, Scientist", "en", "Andrea Beaty", "David Roberts", [5, 9], "rhymingStory", ["science", "school"], ["curiosity", "perseverance"], "213132220"],
  [null, "Winnie the Witch", "en", "Valerie Thomas", "Korky Paul", [4, 8], "story", ["magic", "colours", "animals"], ["kindness"], "310111130"],
  [null, "Funnybones", "en", "Allan Ahlberg", "Janet Ahlberg", [3, 7], "story", ["monsters", "bedtime"], ["friendship"], "320311120"],
  [null, "Aliens Love Underpants", "en", "Claire Freedman", "Ben Cort", [3, 6], "rhymingStory", ["space"], [], "323111130"],
  // Facts
  [null, "Look Inside Our World", "en", "Emily Bone", "Marianna Oklejak", [4, 8], "nonfiction", ["nature", "science"], ["curiosity"], "000022230", "interactive"],
  [null, "Look Inside Things That Go", "en", "Rob Lloyd Jones", "Stefano Tognetti", [4, 8], "nonfiction", ["science"], ["curiosity"], "100022230", "interactive"],
  [null, "Look Inside Nature", "en", "Minna Lacey", null, [4, 8], "nonfiction", ["nature", "animals", "science"], ["curiosity"], "000022230", "interactive"],
  ["¿De dónde venimos?", "Where Did I Come From?", "en", "Peter Mayle", "Arthur Robins", [6, 10], "nonfiction", ["family", "science"], ["growingUp", "curiosity"], "200122220"],
  // Reading alone
  ["Sapo y Sepo son amigos", "Frog and Toad Are Friends", "en", "Arnold Lobel", "Arnold Lobel", [5, 8], "story", ["animals", "nature"], ["friendship", "kindness"], "200211110", "earlyReader"],
  [null, "Today I Will Fly!", "en", "Mo Willems", "Mo Willems", [4, 7], "story", ["animals"], ["friendship", "perseverance"], "300300030", "earlyReader"],
  [null, "Mercy Watson to the Rescue", "en", "Kate DiCamillo", "Chris Van Dusen", [5, 8], "story", ["animals", "family", "food"], ["love"], "320122220", "earlyReader"],
  [null, "The Princess in Black", "en", "Shannon Hale", "LeUyen Pham", [5, 8], "story", ["monsters", "magic"], ["courage", "identity"], "330122220", "earlyReader"],
  [null, "Dinosaurs Before Dark", "en", "Mary Pope Osborne", "Sal Murdocca", [6, 9], "story", ["dinosaurs", "books", "magic"], ["curiosity", "courage"], "130122211", "earlyReader"],
  [null, "Isadora Moon Goes to School", "en", "Harriet Muncaster", "Harriet Muncaster", [5, 8], "story", ["school", "magic", "monsters"], ["identity"], "210122220", "earlyReader"],
  [null, "Dog Man", "en", "Dav Pilkey", "Dav Pilkey", [6, 10], "story", ["animals", "school"], ["friendship", "kindness"], "330112230", "earlyReader"],
  // Ages 6 to 10
  ["Fray Perico y su borrico", null, "es", "Juan Muñoz Martín", "Antonio Tello", [7, 10], "story", ["animals"], ["kindness", "friendship"], "320133310"],
  ["El pirata Garrapata", null, "es", "Juan Muñoz Martín", "Antonio Tello", [7, 11], "story", ["sea"], ["cleverness"], "330133311"],
  ["Cuentos por teléfono", "Telephone Tales", null, "Gianni Rodari", null, [6, 10], "story", ["bedtime", "family"], ["imagination"], "310132210"],
  ["Pippi Calzaslargas", "Pippi Longstocking", null, "Astrid Lindgren", null, [7, 10], "story", ["animals", "school"], ["identity", "imagination"], "330133310"],
  ["Matilda", "Matilda", "en", "Roald Dahl", "Quentin Blake", [8, 12], "story", ["school", "books", "magic"], ["cleverness", "courage"], "320133312"],
  ["Los Cretinos", "The Twits", "en", "Roald Dahl", "Quentin Blake", [7, 10], "story", ["animals"], ["cleverness"], "310122211"],
  [null, "Fantastic Mr Fox", "en", "Roald Dahl", "Quentin Blake", [7, 10], "story", ["animals", "food", "family"], ["cleverness", "courage"], "230122211"],
  ["El cocodrilo enorme", "The Enormous Crocodile", "en", "Roald Dahl", "Quentin Blake", [5, 9], "story", ["animals"], ["cleverness", "courage"], "320222222"],
  ["El principito", "The Little Prince", null, "Antoine de Saint-Exupéry", "Antoine de Saint-Exupéry", [8, 12], "story", ["space", "nature"], ["friendship", "love"], "110123332"],
];

/** Made from the title, so that adding or reordering books never changes one already decided. */
export const slug = (w: NewWork) => words(w.editions[0].title).replaceAll(" ", "-");

type InEach<T> = Record<Language, T | null>;
/** A line of more.json. The id is kept there because it must stay the same when a book gains a title. */
export interface MoreBook extends InEach<string> {
  id: string;
  original: Language | null; author: string; illustrator: string | null; ages: [number, number];
  genre: BookDna["genre"]; format: BookDna["format"]; topics: Topic[]; themes: Theme[]; traits: string;
  plot: Record<Language, string>;
  isbn: InEach<string>;
  /** Numbers of covers in Open Library. */
  cover: InEach<number>;
}

export const moreWork = (b: MoreBook): NewWork => toWork(
  [b.es, b.en, b.original, b.author, b.illustrator, b.ages, b.genre, b.topics, b.themes, b.traits, b.format],
  (_, language) => ({ isbn: b.isbn[language], coverUrl: b.cover[language] && `https://covers.openlibrary.org/b/id/${b.cover[language]}-L.jpg` }),
  { ...b.plot, source: "estimate" },
);

export const BOOKS: { id: string; work: NewWork }[] = [
  ...ROWS.map((row) => {
    const work = toWork(row, (title, language) => (details as Record<string, object>)[`${language} ${title}`] ?? {});
    return { id: slug(work), work };
  }),
  ...(more as unknown as MoreBook[]).map((b) => ({ id: b.id, work: moreWork(b) })),
];
