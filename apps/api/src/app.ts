import { Hono } from "hono";
import { parseBookInput, ValidationError } from "@whatbook/shared";
import type { BookStore } from "./books.js";

export function createApp(store: BookStore) {
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof ValidationError) return c.json({ error: err.message }, 400);
    console.error(err);
    return c.json({ error: "Internal server error" }, 500);
  });

  app.get("/api/health", (c) => c.json({ ok: true }));

  app.get("/api/books", (c) => c.json(store.list(c.req.query("q"))));

  app.post("/api/books", async (c) => {
    const input = parseBookInput(await readJson(c.req.raw));
    return c.json(store.create(input), 201);
  });

  app.get("/api/books/:id", (c) => {
    const book = store.get(c.req.param("id"));
    return book ? c.json(book) : c.json({ error: "Book not found" }, 404);
  });

  app.patch("/api/books/:id", async (c) => {
    const id = c.req.param("id");
    const current = store.get(id);
    if (!current) return c.json({ error: "Book not found" }, 404);
    const input = parseBookInput(await readJson(c.req.raw), current);
    return c.json(store.update(id, input));
  });

  app.delete("/api/books/:id", (c) => {
    return store.remove(c.req.param("id")) ? c.body(null, 204) : c.json({ error: "Book not found" }, 404);
  });

  return app;
}

async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ValidationError("Body must be valid JSON");
  }
}
