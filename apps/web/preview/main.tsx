// Clickable preview: runs the real API routes in the browser over an in-memory store.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { applyFeedback, fold, primaryEdition, type Child, type Edition, type Feedback, type Work } from "@whatbook/shared";
import { createApp } from "../../api/src/app";
import { seedSample } from "../../api/src/seed";
import { App } from "../src/App";
import saved from "./lookup.json";

try {
  window.localStorage.getItem("x");
} catch {
  const m = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    value: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) },
  });
}
// The preview frame blocks native dialogs; nothing here is permanent.
window.confirm = () => true;

let n = 0;
const id = () => `p${++n}`;
const copy = <T,>(v: T): T => structuredClone(v);
const works = new Map<string, Work>();
const kids = new Map<string, Child>();
let feedback: Feedback[] = [];
const edit = (workId: string, f: (e: Edition[]) => Edition[]) => {
  const w = works.get(workId)!;
  w.editions = f(w.editions);
  return copy(w);
};
const workStore = {
  list: (q = "") =>
    [...works.values()]
      .filter((w) => !q.trim() || [w.author, w.illustrator, ...w.editions.flatMap((e) => [e.title, e.isbn])]
        .some((v) => v && fold(v).includes(fold(q.trim()))))
      .sort((a, b) => primaryEdition(a).title.localeCompare(primaryEdition(b).title, "es"))
      .map(copy),
  get: (i: string) => (works.has(i) ? copy(works.get(i)!) : null),
  create: ({ edition, ...w }: any) => copy(works.get(workStore.addAll([{ ...w, editions: [edition] }])[0])!),
  addAll: (list: any[]): string[] =>
    list.map((w) => {
      const i = id();
      works.set(i, { ...w, id: i, editions: w.editions.map((e: any) => ({ ...e, id: id(), workId: i })) });
      return i;
    }),
  update: (i: string, input: any) => {
    const { edition, editions, ...rest } = input;
    Object.assign(works.get(i)!, rest, { id: i });
    return copy(works.get(i)!);
  },
  remove: (i: string) => {
    feedback = feedback.filter((f) => f.workId !== i);
    return works.delete(i);
  },
  addEdition: (w: string, e: any) => edit(w, (es) => [...es, { ...e, id: id(), workId: w }]),
  updateEdition: (w: string, i: string, e: any) => edit(w, (es) => es.map((x) => (x.id === i ? { ...e, id: i, workId: w } : x))),
  removeEdition: (w: string, i: string) => edit(w, (es) => es.filter((x) => x.id !== i)),
};
const childStore = {
  list: () => [...kids.values()].map(copy),
  get: (i: string) => (kids.has(i) ? copy(kids.get(i)!) : null),
  create: (input: any) => {
    const i = id();
    kids.set(i, { ...input, id: i });
    return copy(kids.get(i)!);
  },
  update: (i: string, input: any) => {
    kids.set(i, { ...input, id: i });
    return copy(kids.get(i)!);
  },
  remove: (i: string) => {
    kids.delete(i);
    feedback = feedback.filter((f) => f.childId !== i);
  },
  feedback: () => copy(feedback),
  setFeedback: (childId: string, workId: string, patch: any) => {
    const current = feedback.find((f) => f.childId === childId && f.workId === workId);
    const next = applyFeedback(childId, workId, current, patch);
    feedback = [...feedback.filter((f) => f !== current), next];
    return next;
  },
  forgetWork: (w: string) => kids.forEach((c) => (c.favouriteWorkIds = c.favouriteWorkIds.filter((x) => x !== w))),
};
await seedSample(workStore as never, childStore as never);
/** Always the same sample family, already logged in. */
const accounts = { bySession: async () => ({ id: "sample", name: "Ejemplo", consented: true }) };
// The preview cannot reach outside sites, so search covers a few real results saved from Open Library.
const lookup = async (query: string) => {
  const words = fold(query).replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/);
  return saved.filter((b) => words.every((w) => fold([b.title, b.author, b.isbn].join(" ")).includes(w))) as never;
};
const api = createApp({ accounts: accounts as never, stores: () => ({ works: workStore, children: childStore }) as never, lookup });
window.fetch = async (input, init) => api.request(String(input), init);

const banner = {
  margin: 0, padding: "6px 16px", paddingTop: "calc(6px + env(safe-area-inset-top))",
  fontSize: "0.78rem", textAlign: "center", background: "#211f1c", color: "#f8f5ef",
} as const;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <p style={banner}>Vista previa · los cambios se pierden al recargar · buscador con {saved.length} libros de ejemplo</p>
    <App account={false} />
  </StrictMode>,
);
