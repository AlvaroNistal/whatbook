import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ANYTHING, explore, fromQuery, has, nextWords, setBook, setWord, STARTERS, toQuery, TRAITS, WORDS,
  type Child, type Choices, type Feedback, type Work,
} from "@whatbook/shared";
import { MESSAGES } from "@whatbook/shared/src/messages.js";
import { pointLines, wishName, wordName } from "@whatbook/shared/src/phrases.js";
import { BOOKS } from "./books.js";
import { starterBooks } from "./seed.js";

const NOW = 2026.5;
const book = (id: string, dna: object = {}, traits: object = {}, rest: object = {}, languages = ["es"]): Work => ({
  id, author: `Author of ${id}`, illustrator: null, originalLanguage: null, ageMin: 3, ageMax: 6, notes: null, plot: null,
  dna: { genre: "story", format: "readAloud", topics: [], themes: [], source: "estimate", ...dna, traits: { ...Object.fromEntries(TRAITS.map((t) => [t, 0])), ...traits } },
  editions: languages.map((language) => ({ id: `${id}-${language}`, workId: id, title: id, language, owned: false, isbn: null, publisher: null, translator: null, coverUrl: null })),
  ...rest,
} as unknown as Work);
const child = (age: number, rest: object = {}, en = "regular") => ({
  id: `c${age}`, nickname: "Leo", birthYear: NOW - age - 0.5, interests: [], styles: [], avoid: [], favouriteWorkIds: [], favouriteAuthors: [], notes: null,
  languages: { es: { exposure: "dominant", reading: "notYet" }, en: { exposure: en, reading: "notYet" } }, ...rest,
}) as unknown as Child;
const look = (works: Work[], choices: Partial<Choices>, readers = [child(5)], feedback: Partial<Feedback>[] = []) => {
  const found = explore(works, { ...ANYTHING, ...choices }, readers, feedback as Feedback[], NOW);
  return { ...found, exact: found.exact.map((f) => f.work.id), near: found.near.map((f) => f.work.id), found };
};
const library: Work[] = [...starterBooks(), ...BOOKS.map((b) => b.work)].map((w, i) => ({
  ...w, id: `w${i}`, editions: w.editions.map((e) => ({ ...e, id: `w${i}-${e.language}`, workId: `w${i}` })),
}) as Work);
const titled = (title: string) => library.find((w) => w.editions.some((e) => e.title === title))!;

test("no word is in two lists, and every one has a name in both languages", () => {
  assert.equal(new Set(WORDS).size, WORDS.length);
  for (const t of Object.values(MESSAGES)) {
    const names = WORDS.map((w) => wordName(w, t));
    assert.ok(names.every(Boolean));
    assert.equal(new Set(names).size, names.length);
    for (const word of WORDS) assert.ok(wishName({ word, wanted: false }, t));
  }
});

test("a book must have every word wanted and none unwanted", () => {
  const works = [
    book("both", { topics: ["animals"] }, { humour: 2 }), book("one", { topics: ["animals"] }, { humour: 1 }),
    book("scary", { topics: ["animals"] }, { humour: 3, intensity: 2 }), book("neither"),
  ];
  const r = look(works, { yes: ["animals", "humour"], no: ["intensity"] });
  assert.deepEqual(r.exact, ["both"]);
  assert.deepEqual(r.near, ["one", "neither"], "what they do not want is not offered as close");
  assert.deepEqual(r.found.near[0].misses, [{ kind: "word", word: "humour", wanted: true }]);
  assert.equal(r.found.near[0].hits.length, 3, "animals, not intense, and the age");
});

test("never an empty page: with nothing else, even what they do not want, and it says so", () => {
  const r = look([book("a", { topics: ["animals"] })], { no: ["animals"] });
  assert.deepEqual([r.exact, r.near], [[], ["a"]]);
  assert.deepEqual(r.found.near[0].misses, [{ kind: "word", word: "animals", wanted: false }]);
  for (const word of WORDS) for (const wanted of [true, false]) for (const age of [0, 5, 14]) {
    const all = look(library, setWord(ANYTHING, word, wanted), [child(age)]);
    assert.ok(all.exact.length + all.near.length >= 8, `${word} ${wanted} ${age}`);
  }
});

test("the closest ones only when few have everything", () => {
  const many = Array.from({ length: 8 }, (_, i) => book(`m${i}`, { topics: ["sea"] }));
  assert.deepEqual(look([...many, book("x")], { yes: ["sea"] }).near, []);
  assert.deepEqual(look([...many.slice(1), book("x")], { yes: ["sea"] }).near, ["x"]);
});

test("ages: the child's unless they say another, everyone's when together, and any", () => {
  const works = [book("young", {}, {}, { ageMin: 2, ageMax: 4 }), book("wide", {}, {}, { ageMin: 3, ageMax: 8 }), book("old", {}, {}, { ageMin: 6, ageMax: 9 }), book("unknown", {}, {}, { ageMin: null, ageMax: null })];
  assert.deepEqual(look(works, {}, [child(4)]).exact.sort(), ["unknown", "wide", "young"]);
  assert.deepEqual(look(works, {}, [child(4), child(7)]).exact.sort(), ["unknown", "wide"]);
  assert.deepEqual(look(works, { ages: [9] }, [child(4)]).exact.sort(), ["old", "unknown"]);
  assert.equal(look(works, { ages: [] }, [child(4)]).exact.length, 4);
  assert.equal(look(works, {}, [child(4)]).near[0], "old");
  assert.deepEqual(look([book("low", {}, {}, { ageMin: 3, ageMax: 7 }), book("high", {}, {}, { ageMin: 5, ageMax: 9 })], {}, [child(7)]).exact, ["high", "low"], "closest to the middle first");
});

test("languages: the one asked for, or one they know, their main one first", () => {
  const works = [book("es"), book("en", {}, {}, {}, ["en"]), book("two", {}, {}, {}, ["en", "es"])];
  assert.deepEqual(look(works, { language: "en" }).exact.sort(), ["en", "two"]);
  assert.equal(look(works, { language: "en" }).found.exact.find((f) => f.work.id === "two")!.edition.language, "en");
  assert.equal(look(works, {}).found.exact.find((f) => f.work.id === "two")!.edition.language, "es");
  assert.deepEqual(look(works, {}, [child(5, {}, "none")]).exact.sort(), ["es", "two"]);
  assert.deepEqual(look(works, {}, [child(5, {}, "none")]).found.near[0].misses, [{ kind: "language" }]);
});

test("similar to a book, and nothing to do with it", () => {
  const fox = book("fox", { topics: ["animals"], themes: ["cleverness"] }, { humour: 3, rhyme: 3 });
  const works = [
    fox, book("close", { topics: ["animals"], themes: ["cleverness"] }, { humour: 3, rhyme: 3 }), book("some", { topics: ["animals"], themes: ["cleverness"] }),
    book("funny", {}, { humour: 3, rhyme: 3 }), book("other", { topics: ["space"] }), book("same author", { topics: ["space"] }, {}, { author: fox.author }),
  ];
  const like = look(works, { like: ["fox"] });
  assert.deepEqual(like.exact, ["close"]);
  assert.equal(like.near[0], "some", "half alike is close, and it says so");
  const plain = book("plain", { themes: ["emotions"] });
  assert.deepEqual(look([plain, book("same", { themes: ["emotions"] })], { like: ["plain"] }).exact, ["same"], "all it has to share is enough");
  assert.ok(!like.near.includes("fox"), "the book itself is no answer");
  assert.deepEqual(look(works, { unlike: ["fox"] }).exact, ["other", "funny"], "the less alike, the better");
  assert.deepEqual(look(works, { like: ["fox"], unlike: ["fox"] }).exact, []);
  assert.equal(look(works, { like: ["gone"] }).exact.length, 6, "a deleted book asks for nothing");
});

test("similar books in the real library make sense", () => {
  const r = explore(library, { ...ANYTHING, like: [titled("El grúfalo").id], ages: [] }, [], [], NOW);
  assert.ok(r.exact.length >= 5 && r.exact.length < library.length / 10, String(r.exact.length));
  assert.ok(r.exact.slice(0, 4).some((f) => f.work.id === titled("La hija del grúfalo").id));
  const away = explore(library, { ...ANYTHING, unlike: [titled("El grúfalo").id], ages: [] }, [], [], NOW);
  assert.ok(away.exact.length > 5);
  assert.ok(away.exact.every((f) => f.work.author !== "Julia Donaldson" && !has(f.work.dna!, "animals") && !has(f.work.dna!, "monsters")));
});

test("most books have others like them", () => {
  const alone = library.filter((w) => explore(library, { ...ANYTHING, like: [w.id], ages: [] }, [], [], NOW).exact.length < 3);
  assert.ok(alone.length < library.length / 5, String(alone.length));
});

test("dismissed books and what the profile avoids stay out, and it says so", () => {
  const works = [book("yes", { topics: ["sea"] }), book("no", { topics: ["sea"] }), book("bad", { topics: ["sea"] }), book("monster", { topics: ["sea", "monsters"] }), book("sad", { topics: ["sea"] }, { intensity: 2 })];
  const feedback = [{ childId: "c5", workId: "no", dismissed: true }, { childId: "c5", workId: "bad", rating: "notForUs" as const }, { childId: "someone", workId: "yes", dismissed: true }];
  const leo = [child(5, { avoid: ["scary", "monsters"] })];
  const r = look(works, { yes: ["sea"] }, leo, feedback);
  assert.deepEqual([r.exact, r.near, r.found.discarded, r.found.avoided.sort()], [["yes"], [], 2, ["monsters", "scary"]]);
  assert.deepEqual(look(works, { yes: ["sea", "monsters"] }, leo, feedback).exact, ["monster"], "asked for by name, it is shown");
  assert.equal(look(works, { yes: ["space"] }, leo, feedback).found.discarded, 0, "only counted when they would have been here");
});

test("books at home and already read come after the new ones", () => {
  const owned = book("home", { topics: ["sea"] });
  owned.editions[0].owned = true;
  const r = look([owned, book("read", { topics: ["sea"] }), book("new", { topics: ["sea", "food", "family"] })], { yes: ["sea"] }, [child(5)], [{ childId: "c5", workId: "read", rating: "loved" }]);
  assert.deepEqual(r.exact, ["new", "home", "read"]);
});

test("one author does not fill the start of the list", () => {
  const r = explore(library, { ...ANYTHING, yes: ["rhyme"] }, [child(5)], [], NOW).exact.slice(0, 8);
  assert.ok(new Set(r.map((f) => f.work.author)).size >= 5);
});

test("a book without a description is never a guess", () => {
  assert.deepEqual(look([{ ...book("blank"), dna: null }, book("a")], {}).exact, ["a"]);
});

test("choosing: a word is wanted, unwanted or neither, and a book is of one kind", () => {
  let c = setWord(ANYTHING, "animals", true);
  c = setWord(c, "animals", false);
  assert.deepEqual([c.yes, c.no], [[], ["animals"]]);
  assert.deepEqual(setWord(c, "animals", null), ANYTHING);
  c = setWord(setWord(setWord(ANYTHING, "story", true), "interactive", true), "nonfiction", true);
  assert.deepEqual(c.yes, ["interactive", "nonfiction"]);
  c = setBook(setBook(ANYTHING, "a", true), "a", false);
  assert.deepEqual([c.like, c.unlike], [[], ["a"]]);
});

test("the choices survive the web address, and a broken one does no harm", () => {
  const works = [book("a"), book("b")];
  const through = (c: Choices) => fromQuery((k) => new URLSearchParams(toQuery(c)).get(k), works);
  for (const c of [ANYTHING, { ...ANYTHING, ages: [] }, { yes: ["animals", "humour"], no: ["intensity"], like: ["a"], unlike: ["b"], ages: [4, 7], language: "en" }] as Choices[]) {
    assert.deepEqual(through(c), c);
    assert.deepEqual(JSON.parse(JSON.stringify(c)), c);
  }
  const broken = new URLSearchParams("si=animals,toString,x&no=animals,sea,sea&como=gone,a&distinto=a&edad=99,x&idioma=fr");
  assert.deepEqual(fromQuery((k) => broken.get(k), works), { yes: ["animals"], no: ["sea"], like: ["a"], unlike: [], ages: null, language: null });
});

test("the next words always shorten the list and never empty it", () => {
  let choices = ANYTHING;
  for (let i = 0; i < 6; i++) {
    const now = explore(library, choices, [child(5)], [], NOW);
    const next = nextWords(now, choices);
    if (!next.length) break;
    for (const { word, wanted } of next) {
      const n = explore(library, setWord(choices, word, wanted), [child(5)], [], NOW).exact.length;
      assert.ok(n > 0 && n < now.exact.length, `${word}: ${n} of ${now.exact.length}`);
    }
    choices = setWord(choices, next[0].word, next[0].wanted);
  }
  assert.ok(choices.yes.length + choices.no.length >= 3);
  assert.equal(new Set(STARTERS.map((s) => s.word)).size, 9);
});

test("what a book has and lacks reads well in both languages", () => {
  const a = titled("El grúfalo");
  const lines = (c: Partial<Choices>, t = MESSAGES.es) => {
    const f = explore([a, titled("Elmer")], { ...ANYTHING, ages: [12], ...c }, [], [], NOW);
    const g = [...f.exact, ...f.near].find((x) => x.work.id === a.id)!;
    return pointLines(g.misses, false, g, t, "es", (id) => library.find((w) => w.id === id)!.editions[0].title);
  };
  assert.deepEqual(lines({ yes: ["animals", "space", "sea", "nonfiction"] }), ["Le falta: espacio y el mar", "No es un libro para aprender", "Otra edad: de 3 a 7 años"]);
  assert.deepEqual(lines({ no: ["monsters", "humour", "story"], ages: [] }), ["Tiene: monstruos y humor", "Es un cuento"]);
  assert.match(lines({ unlike: [titled("Elmer").id], ages: [] })[0], /^Comparte con «Elmer»: animales/);
  for (const t of Object.values(MESSAGES)) for (const l of lines({ yes: [...WORDS], no: [], like: [titled("Elmer").id] }, t)) assert.doesNotMatch(l, /undefined|: *$/);
});

test("instant with 600 books", () => {
  const big = Array.from({ length: 5 }, (_, n) => library.map((w) => ({ ...w, id: `${n}${w.id}` }))).flat();
  const from = performance.now();
  const choices: Choices = { ...ANYTHING, yes: ["animals", "humour"], no: ["intensity"], like: ["0w0", "1w5"] };
  for (let i = 0; i < 10; i++) nextWords(explore(big, choices, [child(5), child(7)], [], NOW), choices);
  assert.ok(performance.now() - from < 1000);
});
