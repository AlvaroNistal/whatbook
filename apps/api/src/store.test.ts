import assert from "node:assert/strict";
import { test } from "node:test";
import type { Child, Work } from "@whatbook/shared";
import { ApiError, type Api } from "@whatbook/shared/src/client.js";
import { createStore } from "@whatbook/shared/src/store.js";

const work = (id: string, title: string): Work => ({
  id, author: "A", illustrator: null, originalLanguage: null, ageMin: 3, ageMax: 6, notes: null, dna: null, plot: null,
  editions: [{ id: `${id}-e`, workId: id, title, language: "es", publisher: null, translator: null, isbn: null, coverUrl: null, owned: false }],
});
const child = { id: "c", nickname: "Leo", birthYear: 2021, languages: { es: { exposure: "dominant", reading: "notYet" }, en: { exposure: "none", reading: "notYet" } }, interests: [], styles: [], favouriteWorkIds: ["b"], favouriteAuthors: [], notes: null } as unknown as Child;
const feedback = (patch: object) => ({ childId: "c", workId: "a", saved: false, dismissed: false, dismissReason: null, rating: null, ...patch });

/** A server whose answers wait until the test lets them go. */
function setup() {
  const waiting: { call: string; resolve: (v: unknown) => void; reject: (e: unknown) => void }[] = [];
  const remote = new Proxy({}, { get: (_, call: string) => (...args: unknown[]) =>
    new Promise((resolve, reject) => waiting.push({ call: `${call} ${args.filter((a) => typeof a === "string").join(" ")}`.trim(), resolve, reject })) }) as Api;
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const answer = async (call: string, value: unknown) => {
    const i = waiting.findIndex((w) => w.call === call);
    assert.ok(i >= 0, `${call} was not asked; waiting: ${waiting.map((w) => w.call)}`);
    const [w] = waiting.splice(i, 1);
    if (value instanceof Error) w.reject(value);
    else w.resolve(value);
    await tick();
  };
  const server = { works: [work("a", "Ana"), work("b", "Beto")], feedback: [] as unknown[] };
  const all = async () => {
    await answer("listChildren", [child]);
    await answer("listWorks", server.works);
    await answer("listFeedback", server.feedback);
    await answer("preferences", { otherLanguage: null });
  };
  const store = createStore(remote);
  return { store, waiting, answer, all, server, tick };
}

test("an answer shows at once, survives a refresh that does not know it yet, and stays once saved", async () => {
  const { store, answer, all, tick } = setup();
  store.refresh();
  await all();
  const saving = store.api.setFeedback("c", "a", { saved: true });
  assert.equal(store.get().family!.feedback[0].saved, true);
  store.refresh();
  await tick();
  await all();
  assert.equal(store.get().family!.feedback[0].saved, true, "still pending");
  await answer("setFeedback c a", feedback({ saved: true }));
  await saving;
  assert.deepEqual(store.get().family!.feedback, [feedback({ saved: true })]);
});

test("an answer that cannot be saved is taken back, and only that one", async () => {
  const { store, answer, all, tick } = setup();
  store.refresh();
  await all();
  const first = store.api.setFeedback("c", "a", { saved: true });
  const second = store.api.updateEdition("b", "b-e", { ...work("b", "Beto").editions[0], owned: true });
  await tick();
  first.catch(() => {});
  await answer("setFeedback c a", new ApiError("network"));
  await assert.rejects(first);
  assert.equal(store.get().family!.feedback.length, 0);
  assert.equal(store.get().family!.works[1].editions[0].owned, true);
  const saved = work("b", "Beto");
  saved.editions[0].owned = true;
  await answer("updateEdition b b-e", saved);
  await second;
  assert.equal(store.get().family!.works[1].editions[0].owned, true);
});

test("changes are sent one at a time and in order, so an undo never overtakes", async () => {
  const { store, answer, all, waiting, tick } = setup();
  store.refresh();
  await all();
  const both = [store.api.setFeedback("c", "a", { saved: true }), store.api.setFeedback("c", "a", { saved: false })];
  await tick();
  assert.equal(waiting.length, 1);
  assert.equal(store.get().family!.feedback[0].saved, false);
  await answer("setFeedback c a", feedback({ saved: true }));
  assert.equal(store.get().family!.feedback[0].saved, false);
  await answer("setFeedback c a", feedback({ saved: false }));
  await Promise.all(both);
});

test("a refresh overtaken by a change asks again", async () => {
  const { store, answer, all, server } = setup();
  store.refresh();
  await all();
  const done = store.refresh();
  const saving = store.api.setFeedback("c", "a", { saved: true });
  await answer("listChildren", [child]);
  await answer("setFeedback c a", feedback({ saved: true }));
  await saving;
  await answer("listWorks", server.works);
  await answer("listFeedback", []);
  await answer("preferences", { otherLanguage: null });
  assert.equal(store.get().family!.feedback[0].saved, true, "the old answer is not used");
  server.feedback = [feedback({ saved: true })];
  await all();
  await done;
  assert.equal(store.get().family!.feedback[0].saved, true);
});

test("deleting a book takes its answers and favourites with it", async () => {
  const { store, answer, all, server } = setup();
  server.feedback = [{ ...feedback({ rating: "loved" }), workId: "b" }];
  store.refresh();
  await all();
  const deleting = store.api.deleteWork("b");
  await answer("deleteWork b", undefined);
  await deleting;
  const { works, feedback: left, children } = store.get().family!;
  assert.deepEqual([works.map((w) => w.id), left, children[0].favouriteWorkIds], [["a"], [], []]);
});

test("another family never sees the last one's books, not even an answer still on its way", async () => {
  const { store, answer, all, server } = setup();
  store.refresh();
  await all();
  store.refresh();
  store.clear();
  assert.equal(store.get().family, null);
  await answer("listChildren", [child]);
  await answer("listWorks", server.works);
  await answer("listFeedback", []);
  await answer("preferences", { otherLanguage: null });
  assert.equal(store.get().family, null);
});

test("without connection, what we had stays", async () => {
  const { store, answer, all } = setup();
  store.refresh();
  await all();
  const again = store.refresh();
  await answer("listChildren", new ApiError("network"));
  await again;
  assert.equal(store.get().error?.code, "network");
  assert.equal(store.get().family!.works.length, 2);
});
