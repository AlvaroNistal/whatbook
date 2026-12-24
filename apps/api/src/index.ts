import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createChildStore } from "./children.js";
import { createDescribe } from "./describe.js";
import { createLookup } from "./lookup.js";
import { createAsk } from "./openai.js";
import { createScan } from "./scan.js";
import { seedOnce } from "./seed.js";
import { createWorkStore } from "./works.js";
import { openDatabase } from "./db.js";

const dbPath = process.env.DB_PATH ?? "data/whatbook.db";
const db = openDatabase(dbPath);
const store = createWorkStore(db);
const children = createChildStore(db);
if (process.env.SAMPLE_DATA !== "false") seedOnce(db, store, children);
const port = Number(process.env.PORT ?? 8787);

const lookup = createLookup({ googleKey: process.env.GOOGLE_BOOKS_API_KEY });
const apiKey = process.env.OPENAI_API_KEY;
const ask = apiKey
  ? createAsk({ db, apiKey, model: process.env.OPENAI_MODEL || undefined, dailyLimit: Number(process.env.AI_DAILY_LIMIT || 50) })
  : undefined;
const ai = ask ? { describe: createDescribe(db, ask), scan: createScan(ask) } : {};

serve({ fetch: createApp(store, children, lookup, ai).fetch, port });
console.log(`WhatBook API on http://localhost:${port} (database: ${dbPath})`);
