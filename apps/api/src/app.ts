import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { buildFeed, buildTogether, fold, parseChildInput, parseFeedbackPatch, parseEditionInput, parseNewWorkInput, parseWorkInput, record, ValidationError, type BookMatch, type ErrorCode } from "@whatbook/shared";
import type { Describe } from "./describe.js";
import type { Lookup } from "./lookup.js";
import type { Scan } from "./scan.js";
import type { ChildStore } from "./children.js";
import type { WorkStore } from "./works.js";

const STATUS: Partial<Record<ErrorCode, 404 | 422 | 429 | 502 | 503>> = {
  notFound: 404, lookup: 502, aiOff: 503, aiLimit: 429, aiUnknown: 422,
};

export function createApp(store: WorkStore, children: ChildStore, lookup: Lookup, { describe, scan }: { describe?: Describe; scan?: Scan } = {}) {
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof ValidationError) {
      return c.json({ code: err.code, field: err.field }, STATUS[err.code] ?? 400);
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
  /** What this server can do, so clients never show a button that cannot work. */
  app.get("/api/features", (c) => c.json({ describe: describe !== undefined, scan: scan !== undefined }));
  app.post("/api/scan", bodyLimit({ maxSize: 7_000_000, onError: () => { throw new ValidationError("photo", "photo"); } }), async (c) => {
    if (!scan) throw new ValidationError("aiOff");
    const { photo } = record(await readJson(c.req.raw));
    return c.json(await scan(photo));
  });
  app.get("/api/lookup", async (c) => {
    const q = c.req.query("q")?.trim() ?? "";
    if (!q) throw new ValidationError("required", "q");
    if (q.length > 200) throw new ValidationError("tooLong", "q");
    const works = store.list();
    const same = (match: Omit<BookMatch, "workId">) =>
      works.find((w) => w.editions.some((e) => (e.isbn && e.isbn === match.isbn) || fold(e.title) === fold(match.title)));
    return c.json((await lookup(q)).map((m): BookMatch => ({ ...m, workId: same(m)?.id ?? null })));
  });
  app.get("/api/works", (c) => c.json(store.list(c.req.query("q"))));
  app.post("/api/works", async (c) => c.json(store.create(parseNewWorkInput(await readJson(c.req.raw))), 201));
  app.get("/api/works/:id", (c) => c.json(findWork(c)));

  app.patch("/api/works/:id", async (c) => {
    const work = findWork(c);
    return c.json(store.update(work.id, parseWorkInput(await readJson(c.req.raw), work)));
  });

  /** Drafts the Book DNA. A book that already has one is returned as it is. */
  app.post("/api/works/:id/dna", async (c) => {
    const work = findWork(c);
    if (work.dna) return c.json(work);
    if (!describe) throw new ValidationError("aiOff");
    const dna = await describe(work);
    // A parent may have edited or deleted the book in the meantime; their version wins.
    const { id, editions, ...current } = findWork(c);
    return c.json(current.dna ? { id, editions, ...current } : store.update(id, { ...current, dna }));
  });

  app.delete("/api/works/:id", (c) => {
    const { id } = findWork(c);
    store.remove(id);
    children.forgetWork(id);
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

  const findChild = (c: Context) => {
    const child = children.get(c.req.param("id")!);
    if (!child) throw new ValidationError("notFound");
    return child;
  };
  /** Favourites must point at books that exist. */
  const known = (ids: string[]) => ids.filter((id) => store.get(id));

  app.get("/api/children", (c) => c.json(children.list()));
  app.get("/api/children/:id", (c) => c.json(findChild(c)));
  app.post("/api/children", async (c) => {
    const input = parseChildInput(await readJson(c.req.raw));
    return c.json(children.create({ ...input, favouriteWorkIds: known(input.favouriteWorkIds) }), 201);
  });
  app.patch("/api/children/:id", async (c) => {
    const child = findChild(c);
    const input = parseChildInput(await readJson(c.req.raw), child);
    return c.json(children.update(child.id, { ...input, favouriteWorkIds: known(input.favouriteWorkIds) }));
  });
  app.delete("/api/children/:id", (c) => {
    children.remove(findChild(c).id);
    return c.body(null, 204);
  });

  app.get("/api/feedback", (c) => c.json(children.feedback()));
  app.put("/api/children/:id/feedback/:workId", async (c) => {
    const child = findChild(c);
    const work = store.get(c.req.param("workId"));
    if (!work) throw new ValidationError("notFound");
    const patch = parseFeedbackPatch(await readJson(c.req.raw));
    return c.json(children.setFeedback(child.id, work.id, patch));
  });
  app.get("/api/children/:id/feed", (c) => c.json(buildFeed(findChild(c), store.list(), children.feedback())));
  app.get("/api/feed/together", (c) => c.json(buildTogether(children.list(), store.list(), children.feedback())));

  return app;
}

async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ValidationError("invalid", "body");
  }
}
