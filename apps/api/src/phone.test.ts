import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./testing.js";

test("the phone app gets a token instead of a cookie, and uses it like one", async () => {
  const { accounts, client, family } = await setup();
  const { link, id, cookie } = await family("A");
  const login = await client()("/api/session", "POST", { link, app: true });
  assert.equal(login.cookie, null);
  assert.equal(login.body.family.id, id);
  const phone = client("", { Authorization: `Bearer ${login.body.token}` });
  assert.equal((await phone("/api/session")).body.family.id, id);
  assert.equal((await phone("/api/children")).status, 200);

  assert.equal((await client()("/api/session", "POST", { link })).body.token, undefined, "browsers are not given it");
  for (const wrong of ["Bearer nope", "Bearer ", `Basic ${login.body.token}`, `Bearer ${link}`, `Bearer ${login.body.token}x`]) {
    assert.equal((await client("", { Authorization: wrong })("/api/children")).status, 401, wrong);
  }
  await phone("/api/session", "DELETE");
  assert.equal((await phone("/api/children")).status, 401);
  assert.equal((await client(cookie)("/api/children")).status, 200, "other devices stay in");

  const again = (await client()("/api/session", "POST", { link, app: true })).body.token;
  await accounts.renewLink(id);
  assert.equal((await client("", { Authorization: `Bearer ${again}` })("/api/children")).status, 401);
});
