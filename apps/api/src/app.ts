import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import {
  bestMatch, LANGUAGES, buildDeck, buildFeed, buildTogether, offered, oneOf, optionalText, primaryEdition, titleWords, parseChildInput, parseEditionInput, parseFeedbackPatch, parseEmail, parseNewWorkInput, parsePlot, PLOT_PROBLEMS,
  parseWorkInput, record, textList, ValidationError, type BookMatch, type ErrorCode,
} from "@whatbook/shared";
import { hash, SESSION_DAYS, type Accounts, type Family } from "./accounts.js";
import { STATUSES, type Catalogue } from "./catalogue.js";
import type { ChildStore } from "./children.js";
import type { Describe } from "./describe.js";
import type { Faults } from "./faults.js";
import type { Gifts } from "./gifts.js";
import type { Listen } from "./listen.js";
import type { Lookup } from "./lookup.js";
import { isAudio } from "./openai.js";
import type { Learning } from "./learning.js";
import type { Plots } from "./plots.js";
import type { Scan } from "./scan.js";
import { starterBooks } from "./seed.js";
import type { Waitlist } from "./waitlist.js";
import type { WorkStore } from "./works.js";

export interface Services {
  accounts: Accounts;
  /** The books and children of one family. */
  stores: (familyId: string) => { works: WorkStore; children: ChildStore };
  /** Where the books shared by every family are chosen. Left out in the preview, where each family has only its own. */
  catalogue?: Catalogue;
  gifts: Gifts;
  /** Left out in the preview. */
  faults?: Faults;
  plots: Plots;
  learning: Learning;
  waitlist: Waitlist;
  /** Whether this sender may sign up now. Left out where nothing counts, as in the tests. */
  mayJoin?: (sender: string) => Promise<boolean>;
  lookup: Lookup;
  /** Left out when there is no OpenAI key. */
  ai?: { describe: Describe; scan: Scan; listen: Listen };
  /** Opens the page that manages family links. Without a long one, that page is off. */
  adminKey?: string;
  /** Who is responsible for the data, shown on the privacy page. No family can join until it is set. */
  contact?: { name: string; email: string };
}

const STATUS: Partial<Record<ErrorCode, 401 | 403 | 404 | 422 | 429 | 502 | 503>> = {
  notFound: 404, lookup: 502, aiOff: 503, aiLimit: 429, aiUnknown: 422, login: 401, link: 401, admin: 401, consent: 403, setup: 503, tooMany: 429,
};
const COOKIE = "session";
const MIN_ADMIN_KEY = 16;
const MAX_BODY = 200_000;
/** Taking your data away or deleting it never depends on accepting a new privacy text. */
const WITHOUT_CONSENT = ["POST /api/consent", "GET /api/export", "DELETE /api/family"];

type Env = { Variables: { family: Family; works: WorkStore; children: ChildStore } };

export function createApp({ accounts, stores, catalogue, gifts, faults, plots, learning, waitlist, mayJoin, lookup, ai, adminKey, contact }: Services) {
  const app = new Hono<Env>();
  type C = Context<Env>;

  app.onError(async (err, c) => {
    if (err instanceof ValidationError) return c.json({ code: err.code, field: err.field }, STATUS[err.code] ?? 400);
    console.error(JSON.stringify({ message: "request failed", path: c.req.routePath, error: err instanceof Error ? err.stack : String(err) }));
    // If the database is what failed, this fails too, and the health check says so.
    await faults?.record(c.req.routePath, err instanceof Error ? err.name : "unknown").catch(() => {});
    return c.json({ code: "server" }, 500);
  });
  app.use("/api/*", async (c, next) => {
    await next();
    if (!c.res.headers.get("Cache-Control")) c.header("Cache-Control", "no-store");
  });

  const small = bodyLimit({ maxSize: MAX_BODY, onError: () => { throw new ValidationError("tooLong", "body"); } });
  // Photos and voice messages have their own limits.
  app.use("/api/*", (c, next) => (["/api/scan", "/api/listen"].includes(c.req.path) ? next() : small(c, next)));

  // Open to everyone.

  /** For the alerts: it asks the database, and says how many requests failed in the last hour. */
  app.get("/api/health", async (c) => c.json({ ok: true, errors: (await faults?.recent()) ?? 0 }));

  /** Browsers send a cookie; the phone app sends the same thing in a header. */
  const sessionOf = (c: C) => c.req.header("Authorization")?.match(/^Bearer ([\w-]{1,100})$/)?.[1] ?? getCookie(c, COOKIE, "host");
  const currentFamily = (c: C) => accounts.bySession(sessionOf(c));
  app.get("/api/session", async (c) => c.json({ family: await currentFamily(c), contact: contact ?? null }));
  app.post("/api/session", async (c) => {
    const body = record(await readJson(c.req.raw));
    const link = optionalText(body.link, "link", 100);
    const login = link && (await accounts.login(link));
    if (!login) throw new ValidationError("link");
    // The phone app keeps it in the phone's keychain. A web page is never given it: the cookie is out of reach of scripts.
    if (body.app === true) return c.json({ family: login.family, contact: contact ?? null, token: login.session });
    setCookie(c, COOKIE, login.session, { prefix: "host", secure: true, httpOnly: true, sameSite: "Lax", path: "/", maxAge: SESSION_DAYS * 86_400 });
    return c.json({ family: login.family, contact: contact ?? null });
  });
  app.delete("/api/session", async (c) => {
    const session = sessionOf(c);
    if (session) await accounts.logout(session);
    deleteCookie(c, COOKIE, { prefix: "host", secure: true, path: "/" });
    return c.body(null, 204);
  });

  /** The public page's waiting list. Like families, nobody can join until it is known who is responsible for the data. */
  app.post("/api/waitlist", async (c) => {
    if (!contact) throw new ValidationError("setup");
    const body = record(await readJson(c.req.raw));
    const email = parseEmail(body.email);
    const language = oneOf(body.language, LANGUAGES, "language");
    if (mayJoin && !(await mayJoin(c.req.header("CF-Connecting-IP") ?? ""))) throw new ValidationError("tooMany");
    await waitlist.join(email, language);
    return c.body(null, 204);
  });

  /** What people with a gift link see: the nickname and the books still wanted, and nothing else about the family. */
  app.get("/api/gift", async (c) => {
    const token = c.req.header("X-Gift-List") ?? "";
    const list = token.length < 100 ? await gifts.open(token) : null;
    if (!list) throw new ValidationError("notFound");
    const { works, children } = stores(list.familyId);
    const [child, books, feedback] = await Promise.all([children.get(list.childId), works.list(), children.feedback()]);
    if (!child) throw new ValidationError("notFound");
    const wanted = new Set(feedback.filter((f) => f.childId === child.id && f.saved).map((f) => f.workId));
    return c.json({
      nickname: child.nickname,
      books: books.filter((w) => wanted.has(w.id) && !w.editions.some((e) => e.owned)).map((w) => {
        const { title, language, isbn, coverUrl } = primaryEdition(w);
        return { title, author: w.author, language, isbn, coverUrl };
      }),
    });
  });

  // For whoever runs Cuentiboo. It never shows anything a family has saved.

  app.use("/api/admin/*", async (c, next) => {
    if (!adminKey || adminKey.length < MIN_ADMIN_KEY) throw new ValidationError("setup");
    // Comparing hashes takes the same time however much of the key is right.
    if ((await hash(c.req.header("X-Admin-Key") ?? "")) !== (await hash(encodeURIComponent(adminKey)))) throw new ValidationError("admin");
    await next();
  });
  app.get("/api/admin/families", async (c) => c.json({ families: await accounts.list(), ready: { contact: !!contact, ai: !!ai } }));
  app.post("/api/admin/families", async (c) => {
    if (!contact) throw new ValidationError("setup");
    const name = optionalText(record(await readJson(c.req.raw)).name, "name", 60);
    if (!name) throw new ValidationError("required", "name");
    return c.json({ link: await accounts.create(name) }, 201);
  });
  app.post("/api/admin/families/:id/link", async (c) => {
    const link = await accounts.renewLink(c.req.param("id"));
    if (!link) throw new ValidationError("notFound");
    return c.json({ link });
  });
  app.delete("/api/admin/families/:id", async (c) => {
    if (!(await accounts.remove(c.req.param("id")))) throw new ValidationError("notFound");
    return c.body(null, 204);
  });

  app.get("/api/admin/waitlist", async (c) => c.json(await waitlist.list()));
  app.delete("/api/admin/waitlist/:email", async (c) => {
    if (!(await waitlist.remove(c.req.param("email")))) throw new ValidationError("notFound");
    return c.body(null, 204);
  });

  app.get("/api/admin/learning", async (c) => c.json(await learning.report()));
  app.get("/api/admin/plots", async (c) => c.json(await plots.report()));
  const plotWords = (body: Record<string, unknown>) => {
    const was = optionalText(body.was, "was", 1000);
    if (!was) throw new ValidationError("required", "was");
    return was;
  };
  app.post("/api/admin/plots/draft", async (c) => c.json(await plots.draft(plotWords(record(await readJson(c.req.raw))))));
  app.put("/api/admin/plots", async (c) => {
    const body = record(await readJson(c.req.raw));
    const plot = parsePlot({ es: body.es, en: body.en });
    if (!plot) throw new ValidationError("required", "plot");
    await plots.fix(plotWords(body), plot);
    return c.json(await plots.report());
  });

  if (catalogue) {
    const found = <T,>(book: T | null): T => {
      if (!book) throw new ValidationError("notFound");
      return book;
    };
    app.get("/api/admin/catalogue", async (c) => c.json(await catalogue.list()));
    app.post("/api/admin/catalogue/approve", async (c) => {
      const ids = textList(record(await readJson(c.req.raw)).ids, "ids", 2000);
      if (!ids.length) throw new ValidationError("required", "ids");
      return c.json({ approved: await catalogue.approveAll(ids) });
    });
    app.put("/api/admin/catalogue/:id/status", async (c) => {
      const status = oneOf(record(await readJson(c.req.raw)).status, STATUSES, "status");
      return c.json(found(await catalogue.decide(c.req.param("id"), status)));
    });
    app.patch("/api/admin/catalogue/:id", async (c) => {
      const book = found(await catalogue.get(c.req.param("id")));
      const { ageMin, ageMax, dna, plot } = parseWorkInput(await readJson(c.req.raw), book);
      if (!dna) throw new ValidationError("required", "dna");
      return c.json(found(await catalogue.correct(book.id, { ageMin, ageMax, dna: { ...dna, source: "estimate" }, plot: plot && { ...plot, source: "estimate" } })));
    });
  }

  // From here on, only for a logged-in family, and only that family's data.

  app.use("/api/*", async (c, next) => {
    const family = await currentFamily(c);
    if (!family) throw new ValidationError("login");
    if (!family.consented && !WITHOUT_CONSENT.includes(`${c.req.method} ${c.req.path}`)) throw new ValidationError("consent");
    const { works, children } = stores(family.id);
    c.set("family", family);
    c.set("works", works);
    c.set("children", children);
    await next();
  });

  app.post("/api/consent", async (c) => {
    const { id, returning } = c.var.family;
    if (record(await readJson(c.req.raw)).accept !== true) throw new ValidationError("consent");
    // Nothing is stored for a family before this point.
    if ((await accounts.consent(id)) && !returning) {
      // Where books are shared, a new family already sees them and nothing is written.
      if (!catalogue) await c.var.works.addAll(starterBooks());
    }
    return c.body(null, 204);
  });
  app.get("/api/family/preferences", async (c) => c.json({ otherLanguage: await accounts.otherLanguage(c.var.family.id) }));
  app.put("/api/family/preferences", async (c) => {
    const { otherLanguage } = record(await readJson(c.req.raw));
    if (typeof otherLanguage !== "boolean") throw new ValidationError("invalid", "otherLanguage");
    await accounts.setOtherLanguage(c.var.family.id, otherLanguage);
    return c.body(null, 204);
  });
  app.get("/api/export", async (c) => {
    const { id, name } = c.var.family;
    // Only what is theirs: the books they have done something with, and those they removed.
    const [children, books, removedBooks, feedback, history, consentedAt, otherLanguage] = await Promise.all([
      c.var.children.list(), c.var.works.list("", true), c.var.works.removed(), c.var.children.feedback(), c.var.children.history(), accounts.consentedAt(id), accounts.otherLanguage(id),
    ]);
    c.header("Content-Disposition", 'attachment; filename="cuentiboo.json"');
    return c.json({ family: name, consentedAt, otherLanguage, children, books, removedBooks, feedback, history });
  });
  app.delete("/api/family", async (c) => {
    await accounts.remove(c.var.family.id);
    deleteCookie(c, COOKIE, { prefix: "host", secure: true, path: "/" });
    return c.body(null, 204);
  });

  const findWork = async (c: C, param = "id") => {
    const work = await c.var.works.get(c.req.param(param)!);
    if (!work) throw new ValidationError("notFound");
    return work;
  };
  const findEdition = async (c: C) => {
    const work = await findWork(c);
    const edition = work.editions.find((e) => e.id === c.req.param("editionId"));
    if (!edition) throw new ValidationError("notFound");
    return { work, edition };
  };

  /** What this server can do, so clients never show a button that cannot work. */
  app.get("/api/features", (c) => c.json({ describe: !!ai, scan: !!ai, listen: !!ai }));
  app.post("/api/scan", bodyLimit({ maxSize: 7_000_000, onError: () => { throw new ValidationError("photo", "photo"); } }), async (c) => {
    if (!ai) throw new ValidationError("aiOff");
    const { photos } = record(await readJson(c.req.raw));
    return c.json(await ai.scan(photos, c.var.family.id));
  });
  /** A voice message as raw audio, or { text }. Returns what it says about a child; saving is a separate step. */
  app.post("/api/listen", bodyLimit({ maxSize: 4_000_000, onError: () => { throw new ValidationError("audio"); } }), async (c) => {
    if (!ai) throw new ValidationError("aiOff");
    const type = (c.req.header("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
    if (isAudio(type)) return c.json(await ai.listen(new Blob([await c.req.arrayBuffer()], { type }), c.var.family.id));
    const text = optionalText(record(await readJson(c.req.raw)).text, "text", 4000);
    if (!text) throw new ValidationError("required", "text");
    return c.json(await ai.listen(text, c.var.family.id));
  });
  app.get("/api/lookup", async (c) => {
    const q = c.req.query("q")?.trim() ?? "";
    if (!q) throw new ValidationError("required", "q");
    if (q.length > 200) throw new ValidationError("tooLong", "q");
    const [works, found] = await Promise.all([c.var.works.list(), lookup(q)]);
    const same = (match: Omit<BookMatch, "workId">) =>
      works.find((w) => w.editions.some((e) => e.isbn && e.isbn === match.isbn) ||
        bestMatch({ ...match, language: null }, w.editions.map((e) => ({ ...e, author: w.author }))) !== null);
    const matches = found.map((m): BookMatch => {
      const work = same(m);
      // Catalogues leave out some authors that we do know.
      return { ...m, author: m.author ?? work?.author ?? null, workId: work?.id ?? null };
    });
    // Between books with the same title, the one we know is likelier than a spin-off.
    const first = titleWords(matches[0]?.title ?? "");
    const known = (m: BookMatch) => Number(m.workId !== null && titleWords(m.title) === first);
    return c.json(matches.sort((a, b) => known(b) - known(a)));
  });

  /** What the apps ask for each time: only what is the family's own. */
  app.get("/api/library", async (c) => c.json(await c.var.works.library()));
  /** The books every family sees. A version never changes, so the browser may keep it. */
  app.get("/api/shared/:version", async (c) => {
    const books = await c.var.works.sharedList();
    if (!books) throw new ValidationError("notFound");
    return c.body(books.json(), 200, {
      "Content-Type": "application/json",
      "Cache-Control": c.req.param("version") === books.version ? "private, max-age=31536000, immutable" : "no-store",
    });
  });
  app.get("/api/works", async (c) => c.json(await c.var.works.list(c.req.query("q"))));
  app.post("/api/works", async (c) => {
    const body = await readJson(c.req.raw);
    return c.json(await c.var.works.create(parseNewWorkInput(body), newId(body)), 201);
  });
  app.get("/api/works/:id", async (c) => c.json(await findWork(c)));
  app.patch("/api/works/:id", async (c) => {
    const work = await findWork(c);
    return c.json(await c.var.works.update(work.id, parseWorkInput(await readJson(c.req.raw), work)));
  });
  /** Drafts the Book DNA and the plot, whichever is missing. A book that has both is returned as it is. */
  app.post("/api/works/:id/dna", async (c) => {
    const work = await findWork(c);
    if (work.dna && work.plot) return c.json(work);
    if (!ai) throw new ValidationError("aiOff");
    const { dna, plot } = await ai.describe(work, c.var.family.id);
    // A parent may have edited or deleted the book in the meantime; their version wins.
    const now = await findWork(c);
    return c.json(await c.var.works.update(now.id, { ...now, dna: now.dna ?? dna, plot: now.plot ?? plot }));
  });
  app.put("/api/works/:id/plot-problem", async (c) => {
    const { problem } = record(await readJson(c.req.raw));
    const { id } = await findWork(c);
    const work = await c.var.works.reportPlot(id, problem === null ? null : oneOf(problem, PLOT_PROBLEMS, "problem"));
    if (!work) throw new ValidationError("invalid", "problem");
    return c.json(work);
  });
  app.delete("/api/works/:id", async (c) => {
    const { id } = await findWork(c);
    await c.var.works.remove(id);
    await c.var.children.forgetWork(id);
    return c.body(null, 204);
  });

  app.post("/api/works/:id/editions", async (c) => {
    const work = await findWork(c);
    return c.json(await c.var.works.addEdition(work.id, parseEditionInput(await readJson(c.req.raw))), 201);
  });
  app.patch("/api/works/:id/editions/:editionId", async (c) => {
    const { work, edition } = await findEdition(c);
    const input = parseEditionInput(await readJson(c.req.raw), edition);
    return c.json(await c.var.works.updateEdition(work.id, edition.id, input));
  });
  app.delete("/api/works/:id/editions/:editionId", async (c) => {
    const { work, edition } = await findEdition(c);
    // A work with no editions would be invisible; delete the whole work instead.
    const left = await c.var.works.removeEdition(work.id, edition.id);
    if (!left) throw new ValidationError("lastEdition");
    return c.json(left);
  });

  const findChild = async (c: C) => {
    const child = await c.var.children.get(c.req.param("id")!);
    if (!child) throw new ValidationError("notFound");
    return child;
  };
  /** Favourites must point at books that exist. */
  const known = async (c: C, ids: string[]) => {
    if (!ids.length) return [];
    const mine = new Set((await c.var.works.list()).map((w) => w.id));
    const found = ids.filter((id) => mine.has(id));
    await c.var.works.keep(found);
    return found;
  };

  app.get("/api/children", async (c) => c.json(await c.var.children.list()));
  app.get("/api/children/:id", async (c) => c.json(await findChild(c)));
  app.post("/api/children", async (c) => {
    const body = await readJson(c.req.raw);
    const input = parseChildInput(body);
    return c.json(await c.var.children.create({ ...input, favouriteWorkIds: await known(c, input.favouriteWorkIds) }, newId(body)), 201);
  });
  app.patch("/api/children/:id", async (c) => {
    const child = await findChild(c);
    const input = parseChildInput(await readJson(c.req.raw), child);
    return c.json(await c.var.children.update(child.id, { ...input, favouriteWorkIds: await known(c, input.favouriteWorkIds) }));
  });
  app.delete("/api/children/:id", async (c) => {
    await c.var.children.remove((await findChild(c)).id);
    return c.body(null, 204);
  });

  app.get("/api/feedback", async (c) => c.json(await c.var.children.feedback()));
  app.put("/api/children/:id/feedback/:workId", async (c) => {
    const [child, work] = await Promise.all([findChild(c), findWork(c, "workId")]);
    await c.var.works.keep([work.id]);
    return c.json(await c.var.children.setFeedback(child.id, work.id, parseFeedbackPatch(await readJson(c.req.raw))));
  });
  /** The link to this child's gift list, or null while it is off. */
  app.get("/api/children/:id/gift", async (c) => c.json({ token: await gifts.find((await findChild(c)).id) }));
  app.put("/api/children/:id/gift", async (c) => c.json({ token: await gifts.create((await findChild(c)).id) }));
  app.delete("/api/children/:id/gift", async (c) => {
    await gifts.remove((await findChild(c)).id);
    return c.body(null, 204);
  });
  app.get("/api/children/:id/feed", async (c) => {
    const [child, works, feedback] = await Promise.all([findChild(c), c.var.works.list(), c.var.children.feedback()]);
    return c.json(buildFeed(child, works, feedback));
  });
  /** Today's five books. The day changes at midnight in Spain. */
  app.get("/api/children/:id/today", async (c) => {
    const child = await findChild(c);
    const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
    const [all, feedback, dealt, otherLanguage] = await Promise.all([c.var.works.list(), c.var.children.feedback(), c.var.children.deck(child.id, day), accounts.otherLanguage(c.var.family.id)]);
    const deck = buildDeck(child, offered(all, otherLanguage), feedback, dealt);
    const entries = deck.map(({ workId, editionId }) => ({ workId, editionId }));
    if (JSON.stringify(entries) !== JSON.stringify(dealt)) {
      // What was offered is remembered, and that needs the book to be theirs.
      await c.var.works.keep(deck.map((d) => d.workId));
      await c.var.children.saveDeck(child.id, day, deck);
    }
    return c.json(deck);
  });
  app.get("/api/feed/together", async (c) => {
    const [children, works, feedback] = await Promise.all([c.var.children.list(), c.var.works.list(), c.var.children.feedback()]);
    return c.json(buildTogether(children, works, feedback));
  });

  return app;
}

/** Clients may choose the id, so that sending the same thing again after a lost reply does not create it twice. */
function newId(body: unknown): string {
  const { id } = record(body);
  if (id === undefined) return crypto.randomUUID();
  if (typeof id !== "string" || !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(id)) throw new ValidationError("invalid", "id");
  return id;
}

async function readJson(req: Request): Promise<unknown> {
  // Other sites can only send JSON with our permission, which we never give.
  if (!req.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) throw new ValidationError("invalid", "body");
  try {
    return await req.json();
  } catch {
    throw new ValidationError("invalid", "body");
  }
}
