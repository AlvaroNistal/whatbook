import { test } from "node:test";
import assert from "node:assert/strict";
import { amazonUrl } from "@whatbook/shared/src/phrases.js";

test("the Amazon link is a book search with the title, the author and our tag, and nothing else", () => {
  const url = amazonUrl({ author: "Sánchez & Cía" }, { title: "¿A qué sabe la luna? 100% #1" }, "prueba-21")!;
  assert.ok(!/[ #¿ñá]/.test(url), url);
  const { origin, pathname, searchParams } = new URL(url);
  assert.equal(origin + pathname, "https://www.amazon.es/s");
  assert.deepEqual([...searchParams], [["k", "¿A qué sabe la luna? 100% #1 Sánchez & Cía"], ["i", "stripbooks"], ["tag", "prueba-21"]]);
});

test("without an author only the title is searched", () => {
  assert.equal(amazonUrl({ author: null }, { title: "Elmer" }, "prueba-21"), "https://www.amazon.es/s?k=Elmer&i=stripbooks&tag=prueba-21");
});

test("without a tag there is no link", () => {
  assert.equal(amazonUrl({ author: "David McKee" }, { title: "Elmer" }, ""), null);
});
