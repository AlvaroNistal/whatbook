import assert from "node:assert/strict";
import { test } from "node:test";
import { ADMIN_KEY, setup } from "./testing.js";

const admin = { "X-Admin-Key": ADMIN_KEY };

test("anyone can join the waiting list, once, and is not told whether an address was already there", async () => {
  const { client } = await setup();
  const send = client();
  const first = await send("/api/waitlist", "POST", { email: "  Ana.Ruiz+libros@Example.com ", language: "es" });
  const again = await send("/api/waitlist", "POST", { email: "ana.ruiz+libros@example.com", language: "en" });
  assert.deepEqual([first.status, first.body], [204, null]);
  assert.deepEqual(again, first);
  const list = (await client("", admin)("/api/admin/waitlist")).body;
  assert.deepEqual(list.map((w: any) => [w.email, w.language]), [["ana.ruiz+libros@example.com", "es"]]);
  assert.deepEqual(Object.keys(list[0]).sort(), ["email", "joinedAt", "language"]);
});

test("addresses that cannot be right are refused, and nothing is stored", async () => {
  const { client } = await setup();
  const send = client();
  const code = async (body: unknown) => { const r = await send("/api/waitlist", "POST", body); return [r.status, r.body.code]; };
  for (const email of ["ana", "ana@", "@example.com", "ana@example", "ana@example..com", "a na@example.com", "ana@@example.com", ".ana@example.com", "ana.@example.com", "ana@-example.com", "ana@example.com, b@example.com", "Ana <ana@example.com>"]) {
    assert.deepEqual(await code({ email, language: "es" }), [400, "email"], email);
  }
  assert.deepEqual(await code({ language: "es" }), [400, "required"]);
  assert.deepEqual(await code({ email: 5, language: "es" }), [400, "invalid"]);
  assert.deepEqual(await code({ email: `${"a".repeat(250)}@example.com`, language: "es" }), [400, "tooLong"]);
  assert.deepEqual(await code({ email: "ana@example.com", language: "fr" }), [400, "invalid"]);
  assert.deepEqual((await client("", admin)("/api/admin/waitlist")).body, []);
});

test("nobody joins too often, or before it is known who is responsible for the data", async () => {
  const seen: string[] = [];
  const busy = await setup({ mayJoin: async (sender) => { seen.push(sender); return false; } });
  const refused = await busy.client("", { "CF-Connecting-IP": "203.0.113.9" })("/api/waitlist", "POST", { email: "ana@example.com", language: "es" });
  assert.deepEqual([refused.status, refused.body.code, seen], [429, "tooMany", ["203.0.113.9"]]);
  const { client } = await setup({ contact: undefined });
  const early = await client()("/api/waitlist", "POST", { email: "ana@example.com", language: "es" });
  assert.deepEqual([early.status, early.body.code], [503, "setup"]);
});

test("only the administrator sees the list and can take someone off it", async () => {
  const { client } = await setup();
  await client()("/api/waitlist", "POST", { email: "ana@example.com", language: "en" });
  assert.equal((await client()("/api/admin/waitlist")).status, 401);
  assert.equal((await client()("/api/admin/waitlist/ana%40example.com", "DELETE")).status, 401);
  const send = client("", admin);
  assert.equal((await send("/api/admin/waitlist/ana%40example.com", "DELETE")).status, 204);
  assert.equal((await send("/api/admin/waitlist/ana%40example.com", "DELETE")).status, 404);
  assert.deepEqual((await send("/api/admin/waitlist")).body, []);
});
