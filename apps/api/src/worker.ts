import { createAccounts } from "./accounts.js";
import { createApp } from "./app.js";
import { createCatalogue } from "./catalogue.js";
import { createChildStore } from "./children.js";
import { migrate } from "./db.js";
import { createDescribe } from "./describe.js";
import { createFaults } from "./faults.js";
import { createGifts } from "./gifts.js";
import { createListen } from "./listen.js";
import { createLookup } from "./lookup.js";
import { createAsk, createTranscribe } from "./openai.js";
import { createLearning } from "./learning.js";
import { createPlots } from "./plots.js";
import { createScan } from "./scan.js";
import { createSharedBooks } from "./shared.js";
import { createWaitlist } from "./waitlist.js";
import { createWorkStore } from "./works.js";

/** Everything but DB is set by hand in the Cloudflare dashboard. */
interface Env {
  DB: import("./db.js").Database;
  /** Counts sign-ups to the waiting list by address, for a minute, without storing it. See wrangler.jsonc. */
  SIGNUPS?: import("@cloudflare/workers-types").RateLimit;
  ADMIN_KEY?: string;
  CONTACT_NAME?: string;
  CONTACT_EMAIL?: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  AI_DAILY_LIMIT?: string;
  AI_FAMILY_LIMIT?: string;
  GOOGLE_BOOKS_API_KEY?: string;
}

function build(env: Env) {
  const db = env.DB;
  const openai = env.OPENAI_API_KEY
    ? {
        db,
        apiKey: env.OPENAI_API_KEY,
        dailyLimit: Number(env.AI_DAILY_LIMIT || 50),
        familyLimit: Number(env.AI_FAMILY_LIMIT || 15),
      }
    : undefined;
  const ask = openai && createAsk({ ...openai, model: env.OPENAI_MODEL || undefined });
  const shared = createSharedBooks(db);
  return createApp({
    accounts: createAccounts(db),
    stores: (familyId) => ({ works: createWorkStore(db, familyId, shared), children: createChildStore(db, familyId) }),
    catalogue: createCatalogue(db),
    gifts: createGifts(db),
    faults: createFaults(db),
    learning: createLearning(db),
    plots: createPlots(db, ask),
    waitlist: createWaitlist(db),
    mayJoin: env.SIGNUPS && (async (key) => (await env.SIGNUPS!.limit({ key })).success),
    lookup: createLookup({ googleKey: env.GOOGLE_BOOKS_API_KEY }),
    ai: ask && { describe: createDescribe(db, ask), scan: createScan(ask), listen: createListen(ask, createTranscribe(openai)) },
    adminKey: env.ADMIN_KEY,
    contact: env.CONTACT_NAME && env.CONTACT_EMAIL ? { name: env.CONTACT_NAME, email: env.CONTACT_EMAIL } : undefined,
  });
}

// Kept between requests on the same machine; neither holds anything about a request or a family.
let app: ReturnType<typeof build> | undefined;
let migrated = false;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!migrated) {
      await migrate(env.DB);
      migrated = true;
    }
    app ??= build(env);
    return app.fetch(request);
  },
};
