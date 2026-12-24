import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createWorkStore } from "./works.js";
import { openDatabase } from "./db.js";

const dbPath = process.env.DB_PATH ?? "data/whatbook.db";
const store = createWorkStore(openDatabase(dbPath));
const port = Number(process.env.PORT ?? 8787);

serve({ fetch: createApp(store).fetch, port });
console.log(`WhatBook API on http://localhost:${port} (database: ${dbPath})`);
