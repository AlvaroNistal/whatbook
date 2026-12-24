import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createChildStore } from "./children.js";
import { createLookup } from "./lookup.js";
import { seedOnce } from "./seed.js";
import { createWorkStore } from "./works.js";
import { openDatabase } from "./db.js";

const dbPath = process.env.DB_PATH ?? "data/whatbook.db";
const db = openDatabase(dbPath);
const store = createWorkStore(db);
const children = createChildStore(db);
if (process.env.SAMPLE_DATA !== "false") seedOnce(db, store, children);
const port = Number(process.env.PORT ?? 8787);

serve({ fetch: createApp(store, children, createLookup({ googleKey: process.env.GOOGLE_BOOKS_API_KEY })).fetch, port });
console.log(`WhatBook API on http://localhost:${port} (database: ${dbPath})`);
