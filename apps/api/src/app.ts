import { Hono, type Context } from "hono";
import { parseEditionInput, parseNewWorkInput, parseWorkInput, ValidationError } from "@whatbook/shared";
import type { WorkStore } from "./works.js";

export function createApp(store: WorkStore) {
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof ValidationError) {
      return c.json({ code: err.code, field: err.field }, err.code === "notFound" ? 404 : 400);
    }
    console.error(err);
    return c.json({ code: "server" }, 500);
  });

  const findWork = (c: Context) => {
    const work = store.get(c.req.param("id")!);
    if (!work) throw new ValidationError("notFound");
    return work;
  };
  const findEdition = (c: Context) => {
    const work = findWork(c);
    const edition = work.editions.find((e) => e.id === c.req.param("editionId"));
    if (!edition) throw new ValidationError("notFound");
    return { work, edition };
  };

  app.get("/api/health", (c) => c.json({ ok: true }));
  app.get("/api/works", (c) => c.json(store.list(c.req.query("q"))));
  app.post("/api/works", async (c) => c.json(store.create(parseNewWorkInput(await readJson(c.req.raw))), 201));
  app.get("/api/works/:id", (c) => c.json(findWork(c)));

  app.patch("/api/works/:id", async (c) => {
    const work = findWork(c);
    return c.json(store.update(work.id, parseWorkInput(await readJson(c.req.raw), work)));
  });

  app.delete("/api/works/:id", (c) => {
    store.remove(findWork(c).id);
    return c.body(null, 204);
  });

  app.post("/api/works/:id/editions", async (c) => {
    const work = findWork(c);
    return c.json(store.addEdition(work.id, parseEditionInput(await readJson(c.req.raw))), 201);
  });

  app.patch("/api/works/:id/editions/:editionId", async (c) => {
    const { work, edition } = findEdition(c);
    const input = parseEditionInput(await readJson(c.req.raw), edition);
    return c.json(store.updateEdition(work.id, edition.id, input));
  });

  app.delete("/api/works/:id/editions/:editionId", (c) => {
    const { work, edition } = findEdition(c);
    // A work with no editions would be invisible; delete the whole work instead.
    if (work.editions.length === 1) throw new ValidationError("lastEdition");
    return c.json(store.removeEdition(work.id, edition.id));
  });

  return app;
}

async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ValidationError("invalid", "body");
  }
}
