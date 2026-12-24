import { Hono } from "hono";
import { serve } from "@hono/node-server";
import type { Book } from "@whatbook/shared";

const app = new Hono();

app.get("/api/health", (c) => c.json({ ok: true }));

// Placeholder: books will come from the database once it is added.
app.get("/api/books", (c) => c.json<Book[]>([]));

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port });
console.log(`WhatBook API listening on http://localhost:${port}`);
