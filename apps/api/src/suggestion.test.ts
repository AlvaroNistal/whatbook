import { test } from "node:test";
import assert from "node:assert/strict";
import { cautions, similarAtHome, TRAITS, type Child, type Work } from "@whatbook/shared";
import { MESSAGES } from "@whatbook/shared/src/messages.js";
import { cautionText } from "@whatbook/shared/src/phrases.js";

const book = (id: string, dna: object = {}, traits: object = {}, rest: object = {}): Work => ({
  id, author: "A", illustrator: null, originalLanguage: null, ageMin: 3, ageMax: 6, notes: null,
  dna: { genre: "story", format: "readAloud", topics: [], themes: [], source: "estimate", ...dna, traits: { ...Object.fromEntries(TRAITS.map((t) => [t, 0])), ...traits } },
  editions: [{ id: `${id}-es`, workId: id, title: id, language: "es", owned: true, isbn: null, publisher: null, translator: null, coverUrl: null }],
  ...rest,
} as unknown as Work);
const child = (birthYear: number, en = "regular", id = "k") => ({
  id, nickname: "Leo", birthYear, languages: { es: { exposure: "dominant", reading: "notYet" }, en: { exposure: en, reading: "notYet" } },
}) as unknown as Child;
const kinds = (c: Child[], w: Work, language = "es") => cautions(c, w, { ...w.editions[0], language } as Work["editions"][number], 2026).map((x) => x.kind);

test("before choosing, only what the data says", () => {
  assert.deepEqual(kinds([child(2021.5)], book("a")), []);
  assert.deepEqual(kinds([child(2021.5)], book("a", {}, { intensity: 2, textDensity: 3, complexity: 3 })), ["intense", "longText", "complex"]);
  assert.deepEqual(kinds([child(2023.5)], book("a")), ["tooYoung"]);
  assert.deepEqual(kinds([child(2018.5)], book("a")), ["tooOld"]);
  assert.deepEqual(kinds([child(2019.5)], book("a")), [], "six is still within three to six");
  assert.deepEqual(kinds([child(2018.5)], book("a", {}, {}, { ageMin: null, ageMax: null })), []);
  assert.deepEqual(kinds([child(2021.5)], book("a", {}, { vocabulary: 2 })), [], "their main language");
  assert.deepEqual(kinds([child(2021.5)], book("a", {}, { vocabulary: 2 }), "en"), ["hardWords"]);
  assert.deepEqual(kinds([child(2021.5)], { ...book("a"), dna: null }), []);
});

test("each child has their own warnings, and every one reads well in both languages", () => {
  const list = cautions([child(2023.5, "regular", "x"), child(2018.5, "regular", "y")], book("a", {}, { vocabulary: 3, intensity: 3, textDensity: 3, complexity: 3 }), { ...book("a").editions[0], language: "en" }, 2026);
  assert.equal(list.length, 7);
  for (const t of Object.values(MESSAGES)) for (const c of list) assert.match(cautionText(c, t, (id) => `«${id}»`), /^[^]{20,}\.$/);
});

test("similar books are at home, share a subject and come closest first", () => {
  const mine = book("mine", { topics: ["animals"], themes: ["friendship"] }, { humour: 3, rhyme: 3 });
  const close = book("close", { topics: ["animals"], themes: ["friendship"] });
  const near = book("near", { themes: ["friendship"] });
  const funny = book("funny", {}, { humour: 3, rhyme: 3 });
  const away = book("away", { topics: ["animals"], themes: ["friendship"] });
  away.editions[0].owned = false;
  assert.deepEqual(similarAtHome(mine, [mine, near, funny, away, close, { ...near, id: "blank", dna: null }]).map((w) => w.id), ["close", "near"]);
});
