import assert from "node:assert/strict";
import { test } from "node:test";
import type { Work } from "@whatbook/shared";
import { ApiError, createApi, type Request } from "@whatbook/shared/src/client.js";
import { ADMIN_KEY, setup } from "./testing.js";

async function start() {
  const s = await setup();
  const family = await s.family("A", true);
  const admin = s.client("", { "X-Admin-Key": ADMIN_KEY });
  await admin("/api/admin/catalogue");
  const approve = (id: string) => admin(`/api/admin/catalogue/${id}/status`, "PUT", { status: "approved" });
  const asked: string[] = [];
  let failing = false;
  /** The apps' own client, over the same server. */
  const request: Request = async <T>(path: string, method?: string, body?: unknown) => {
    asked.push(path);
    if (failing && path.startsWith("/api/shared/")) throw new ApiError("network");
    const res = await family.send(path, method, body);
    if (res.status >= 400) throw new ApiError(res.body.code);
    return res.body as T;
  };
  const times = () => asked.filter((p) => p.startsWith("/api/shared/")).length;
  return { ...s, ...family, admin, approve, api: createApi(request), asked, times, fail: (v: boolean) => (failing = v) };
}

test("what the apps put together is what the server would have sent, fetching the shared books once", async () => {
  const { api, send, approve, times } = await start();
  await approve("matilda");
  await approve("zog");
  await send("/api/works", "POST", { edition: { title: "Nuestro cuento", language: "es" } });
  const both = async (): Promise<[Work[], Work[]]> => [await api.listWorks(""), (await send("/api/works")).body];
  let [mine, theirs] = await both();
  assert.deepEqual(mine, theirs);
  const zog = mine.find((w) => w.editions.some((e) => e.title === "Zog"))!;
  await send(`/api/works/${zog.id}`, "PATCH", { notes: "Nuestra" });
  await send(`/api/works/${mine.find((w) => w.editions.some((e) => e.title === "Matilda"))!.id}`, "DELETE");
  [mine, theirs] = await both();
  assert.deepEqual(mine, theirs);
  assert.deepEqual([mine.find((w) => w.id === zog.id)!.notes, mine.some((w) => w.editions.some((e) => e.title === "Matilda"))], ["Nuestra", false]);
  assert.equal(times(), 1, "their own changes do not send the shared books again");
});

test("the shared books are fetched again when they change, and a failure is not remembered", async () => {
  const { api, approve, admin, times, fail } = await start();
  const before = (await api.listWorks("")).length;
  await approve("matilda");
  assert.equal((await api.listWorks("")).length, before + 1);
  assert.equal(times(), 2);
  const matilda = (await admin("/api/admin/catalogue")).body.find((b: any) => b.id === "matilda");
  await admin("/api/admin/catalogue/matilda", "PATCH", { ageMin: 3, ageMax: 5, dna: matilda.dna, plot: matilda.plot });
  fail(true);
  await assert.rejects(api.listWorks(""));
  fail(false);
  const found = (await api.listWorks("")).find((w) => w.editions.some((e) => e.title === "Matilda"))!;
  assert.equal(found.ageMin, 3);
});

test("the browser may keep a version of the shared books, but nothing about the family, and only when logged in", async () => {
  const { send, approve, client } = await start();
  for (const path of ["/api/shared/x", "/api/library"]) assert.equal((await client()(path)).status, 401);
  await approve("matilda");
  const { version } = (await send("/api/library")).body;
  const kept = await send(`/api/shared/${version}`);
  assert.equal(kept.body.version, version);
  assert.ok(!JSON.stringify(kept.body).includes('"input"'));
  assert.equal(kept.cache, "private, max-age=31536000, immutable");
  assert.equal((await send("/api/shared/old")).cache, "no-store");
  assert.equal((await send("/api/library")).cache, "no-store");
});
