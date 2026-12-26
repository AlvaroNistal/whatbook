// Clickable preview: runs the real API routes in the browser over an in-memory store.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { applyFeedback, fold, primaryEdition, type Child, type DeckEntry, type Edition, type Feedback, type Work } from "@whatbook/shared";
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
const decks = new Map<string, DeckEntry[]>();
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
  create: ({ edition, ...w }: any, i: string) => works.has(i) ? copy(works.get(i)!) : copy(works.get(workStore.addAll([{ ...w, editions: [edition] }])[0])!),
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
  reportPlot: (i: string, problem: any) => {
    const w = works.get(i)!;
    if (!w.plot || w.plot.source === "parent") return null;
    w.plot = { ...w.plot, problem };
    return copy(w);
  },
  // Each book here is already the sample family's own.
  library: () => ({ version: "", suffix: "", own: workStore.list(), gone: [] }),
  keep: () => {},
  removed: () => [],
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
  deck: (childId: string) => copy(decks.get(childId) ?? []),
  saveDeck: (childId: string, _day: string, items: DeckEntry[]) => void decks.set(childId, items.map(({ workId, editionId }) => ({ workId, editionId }))),
  history: () => ({ offers: [], answers: [] }),
  forgetWork: (w: string) => kids.forEach((c) => (c.favouriteWorkIds = c.favouriteWorkIds.filter((x) => x !== w))),
};
await seedSample(workStore as never, childStore as never);
/** Always the same sample family, already logged in. */
const accounts = { bySession: async () => ({ id: "sample", name: "Ejemplo", consented: true, returning: false }) };
// The preview cannot reach outside sites, so search covers a few real results saved from Open Library.
const lookup = async (query: string) => {
  const words = fold(query).replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/);
  return saved.filter((b) => words.every((w) => fold([b.title, b.author, b.isbn].join(" ")).includes(w))) as never;
};
/** Works inside the preview only: the link it shows opens nothing outside. */
const links = new Map<string, string>();
const gifts = {
  find: async (childId: string) => links.get(childId) ?? null,
  create: async (childId: string) => links.get(childId) ?? (links.set(childId, id()), links.get(childId)!),
  remove: async (childId: string) => void links.delete(childId),
  open: async (token: string) => {
    const found = [...links].find(([, t]) => t === token);
    return found ? { childId: found[0], familyId: "sample" } : null;
  },
};
// The administration page, which reviews the reports and the results, is not part of the preview.
const api = createApp({ gifts, plots: {} as never, learning: {} as never, accounts: accounts as never, stores: () => ({ works: workStore, children: childStore }) as never, lookup });

// Voice is simulated, and the banner says so: nothing is recorded, and these answers come back whatever is said.
const nobody = { exposure: null, reading: null };
const heard = [
  {
    text: "Se llama Lola y tiene cinco años. En casa hablamos español y en el cole le hablan inglés todos los días. Le encantan los animales y todo lo del espacio. Su favorito es El grúfalo, y también El pez arcoíris.",
    nickname: "Lola", age: 5, languages: { es: { exposure: "dominant", reading: null }, en: { exposure: "regular", reading: null } },
    interests: ["animals", "space"], styles: [], avoid: [], books: [{ title: "El grúfalo", author: null, language: "es" }, { title: "El pez arcoíris", author: null, language: "es" }], authors: [], notes: null,
  },
  {
    text: "Está empezando a leer en español, en inglés todavía no. Le gustan los cuentos que hacen reír y los que riman, y mejor sin nada de miedo por la noche.",
    nickname: null, age: null, languages: { es: { ...nobody, reading: "starting" }, en: { ...nobody, reading: "notYet" } },
    interests: [], styles: ["humour", "rhyme"], avoid: ["scary"], books: [], authors: [], notes: null,
  },
];
let turn = 0;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
window.fetch = async (input, init) => {
  const path = String(input);
  if (path === "/api/features") return Response.json({ describe: false, scan: false, listen: true });
  if (path === "/api/listen") {
    await pause(1200);
    return Response.json(heard[turn++ % heard.length]);
  }
  return api.request(path, init);
};
const camera = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
Object.defineProperty(navigator, "mediaDevices", {
  value: {
    getUserMedia: async (wanted: MediaStreamConstraints) => {
      if (!wanted.audio) return camera!(wanted);
      return { getTracks: () => [] };
    },
  },
});
Object.assign(window, {
  MediaRecorder: class {
    static isTypeSupported = () => true;
    state = "inactive";
    mimeType = "audio/webm";
    onstop?: () => void;
    start() { this.state = "recording"; }
    stop() { this.state = "inactive"; this.onstop?.(); }
  },
  AudioContext: class {
    createAnalyser = () => ({ fftSize: 32, getByteTimeDomainData: (a: Uint8Array) => a.fill(128 + Math.random() * 40) });
    createMediaStreamSource = () => ({ connect: () => {} });
    close = async () => {};
  },
});

const banner = {
  margin: 0, padding: "6px 16px", paddingTop: "calc(6px + env(safe-area-inset-top))",
  fontSize: "0.78rem", textAlign: "center", background: "#211f1c", color: "#f8f5ef",
} as const;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <p style={banner}>Vista previa · los cambios se pierden al recargar · buscador con {saved.length} libros · los enlaces para regalar no se abren fuera de aquí · la voz no graba: usa respuestas de ejemplo</p>
    <App account={false} />
  </StrictMode>,
);
