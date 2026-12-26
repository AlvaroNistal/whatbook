// Shared by the tests: a real D1 database, as on Cloudflare, and a logged-in family.
import { after } from "node:test";
import { Miniflare } from "miniflare";
import { createAccounts } from "./accounts.js";
import { createApp, type Services } from "./app.js";
import { createCatalogue } from "./catalogue.js";
import { createFaults } from "./faults.js";
import { createChildStore } from "./children.js";
import { createGifts } from "./gifts.js";
import { migrate, type Database } from "./db.js";
import { createLearning } from "./learning.js";
import { createPlots } from "./plots.js";
import { createSharedBooks } from "./shared.js";
import { createWaitlist } from "./waitlist.js";
import { createWorkStore } from "./works.js";

const names = Array.from({ length: 30 }, (_, i) => `DB${i}`);
const miniflare = new Miniflare({
  workers: [{
    config: {
      name: "tests",
      compatibilityDate: "2026-12-01",
      env: Object.fromEntries(names.map((id) => [id, { type: "d1" as const, id }])),
      manifest: { mainModule: "index.js", modulesRoot: "/", modules: { "index.js": { type: "esm", contents: "export default {}" } } },
    },
  }],
});
after(() => miniflare.dispose());

export async function newDatabase(): Promise<Database> {
  const db = (await miniflare.getD1Database(names.shift()!)) as unknown as Database;
  await migrate(db);
  return db;
}

export const ADMIN_KEY = "a-long-enough-admin-key";
type Extra = Partial<Services> | ((db: Database) => Partial<Services>);

export async function setup(extra: Extra = {}) {
  const db = await newDatabase();
  const accounts = createAccounts(db);
  const shared = createSharedBooks(db);
  const app = createApp({
    accounts,
    stores: (id) => ({ works: createWorkStore(db, id, shared), children: createChildStore(db, id) }),
    catalogue: createCatalogue(db),
    gifts: createGifts(db),
    faults: createFaults(db),
    learning: createLearning(db),
    plots: createPlots(db),
    waitlist: createWaitlist(db),
    lookup: async () => [],
    adminKey: ADMIN_KEY,
    contact: { name: "Prueba", email: "prueba@example.com" },
    ...(typeof extra === "function" ? extra(db) : extra),
  });

  /** Sends requests as one family, or as nobody. */
  const client = (cookie = "", headers: Record<string, string> = {}) => async (path: string, method = "GET", body?: unknown) => {
    const res = await app.request(path, {
      method,
      headers: { "Content-Type": "application/json", Cookie: cookie, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : null) as any, cookie: res.headers.get("Set-Cookie"), cache: res.headers.get("Cache-Control") };
  };
  const login = async (link: string) => {
    const res = await client()("/api/session", "POST", { link });
    return res.cookie!.split(";")[0];
  };
  /** A family that has accepted, with the starting books removed unless asked for. */
  const family = async (name = "Familia", keepBooks = false) => {
    const link = await accounts.create(name);
    const cookie = await login(link);
    const send = client(cookie);
    const { id } = (await send("/api/session")).body.family;
    await send("/api/consent", "POST", { accept: true });
    const works = createWorkStore(db, id, shared);
    const children = createChildStore(db, id);
    if (!keepBooks) for (const { id: book } of await works.list()) if (book.startsWith("start-")) await works.remove(book);
    return { id, link, cookie, send, works, children };
  };
  return { db, app, accounts, client, login, family };
}
