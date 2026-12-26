import assert from "node:assert/strict";
import { test } from "node:test";
import { setup } from "./testing.js";

test("a failure is counted for the alerts, with nothing about who it happened to", async () => {
  const { family, client, db } = await setup({ lookup: async () => { throw new TypeError("secret words"); } });
  const health = async () => (await client()("/api/health")).body;
  assert.deepEqual(await health(), { ok: true, errors: 0 });
  const { send } = await family();
  assert.equal((await send("/api/lookup?q=grufalo")).status, 500);
  assert.deepEqual(await health(), { ok: true, errors: 1 });
  const rows = (await db.prepare("SELECT path, kind FROM server_errors").all()).results;
  assert.deepEqual(rows, [{ path: "/api/lookup", kind: "TypeError" }]);
  // A mistake in what was sent is not a failure of ours.
  await send("/api/works", "POST", {});
  assert.equal((await health()).errors, 1);
  await db.prepare("UPDATE server_errors SET at = '2000-01-01'").run();
  assert.equal((await health()).errors, 0);
});
