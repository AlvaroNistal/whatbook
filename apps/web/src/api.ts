import type { HeardProfile, BookMatch, ScannedBook, Child, ChildInput, DeckItem, Edition, Feedback, FeedbackPatch, Section, EditionInput, NewWorkInput, Work, WorkInput } from "@whatbook/shared";
import type { Messages } from "./i18n";

export class ApiError extends Error {
  constructor(
    public code: keyof Messages["errors"],
    public field?: string,
  ) {
    super(code);
  }
}

export interface Session {
  family: { id: string; name: string; consented: boolean; returning: boolean } | null;
  contact: { name: string; email: string } | null;
}
export interface AdminView {
  families: { id: string; name: string; consented: boolean; createdAt: string }[];
  ready: { contact: boolean; ai: boolean };
}

async function request<T>(path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json", ...headers },
      body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("network");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (data.code === "login" || data.code === "consent") window.dispatchEvent(new Event("whatbook:session"));
  if (!res.ok) throw new ApiError(data.code ?? "server", data.field);
  return data as T;
}

const work = (id: string) => `/api/works/${encodeURIComponent(id)}`;

const child = (id: string) => `/api/children/${encodeURIComponent(id)}`;

/** What someone with a gift link gets. */
export interface GiftView {
  nickname: string;
  books: (Pick<Edition, "title" | "language" | "isbn" | "coverUrl"> & Pick<Work, "author">)[];
}

/** A book of the shared catalogue; families see it once it is approved. */
export type CatalogueBook = WorkInput & { id: string; status: "pending" | "approved" | "rejected"; editions: EditionInput[] };

/** Requests from the administration page, which sends its key each time. */
export const adminApi = (key: string) => {
  const send = <T>(path: string, method?: string, body?: unknown) =>
    request<T>(`/api/admin/${path}`, method, body, { "X-Admin-Key": encodeURIComponent(key) });
  return {
    list: () => send<AdminView>("families"),
    create: (name: string) => send<{ link: string }>("families", "POST", { name }),
    renew: (id: string) => send<{ link: string }>(`families/${id}/link`, "POST"),
    remove: (id: string) => send<void>(`families/${id}`, "DELETE"),
    catalogue: () => send<CatalogueBook[]>("catalogue"),
    decide: (id: string, status: CatalogueBook["status"]) => send<CatalogueBook>(`catalogue/${id}/status`, "PUT", { status }),
    correct: (id: string, change: Pick<WorkInput, "ageMin" | "ageMax" | "dna">) => send<CatalogueBook>(`catalogue/${id}`, "PATCH", change),
  };
};

export const api = {
  session: () => request<Session>("/api/session"),
  login: (link: string) => request<Session>("/api/session", "POST", { link }),
  logout: () => request<void>("/api/session", "DELETE"),
  consent: () => request<void>("/api/consent", "POST", { accept: true }),
  deleteFamily: () => request<void>("/api/family", "DELETE"),
  features: () => request<{ describe: boolean; scan: boolean; listen: boolean }>("/api/features"),
  /** A voice message or a text about a child. */
  listen: (message: Blob | string) =>
    typeof message === "string"
      ? request<HeardProfile>("/api/listen", "POST", { text: message })
      : request<HeardProfile>("/api/listen", "POST", message, { "Content-Type": message.type }),
  scan: (photos: string[]) => request<ScannedBook[]>("/api/scan", "POST", { photos }),
  describeWork: (id: string) => request<Work>(`${work(id)}/dna`, "POST"),
  lookup: (q: string) => request<BookMatch[]>(`/api/lookup?q=${encodeURIComponent(q)}`),
  listFeedback: () => request<Feedback[]>("/api/feedback"),
  setFeedback: (childId: string, workId: string, patch: FeedbackPatch) =>
    request<Feedback>(`${child(childId)}/feedback/${workId}`, "PUT", patch),
  feed: (childId: string | null) => request<Section[]>(childId ? `${child(childId)}/feed` : "/api/feed/together"),
  gift: (token: string) => request<GiftView>("/api/gift", "GET", undefined, { "X-Gift-List": encodeURIComponent(token) }),
  giftLink: (childId: string) => request<{ token: string | null }>(`${child(childId)}/gift`),
  createGiftLink: (childId: string) => request<{ token: string }>(`${child(childId)}/gift`, "PUT"),
  removeGiftLink: (childId: string) => request<void>(`${child(childId)}/gift`, "DELETE"),
  today: (childId: string) => request<DeckItem[]>(`${child(childId)}/today`),
  listChildren: () => request<Child[]>("/api/children"),
  getChild: (id: string) => request<Child>(child(id)),
  /** Sending the same id again never creates a second one, so trying again is safe. */
  createChild: (input: ChildInput & { id: string }) => request<Child>("/api/children", "POST", input),
  updateChild: (id: string, input: ChildInput) => request<Child>(child(id), "PATCH", input),
  deleteChild: (id: string) => request<void>(child(id), "DELETE"),
  listWorks: (q: string) => request<Work[]>(`/api/works?q=${encodeURIComponent(q.trim())}`),
  getWork: (id: string) => request<Work>(work(id)),
  createWork: (input: NewWorkInput & { id: string }) => request<Work>("/api/works", "POST", input),
  updateWork: (id: string, input: Partial<WorkInput>) => request<Work>(work(id), "PATCH", input),
  deleteWork: (id: string) => request<void>(work(id), "DELETE"),
  addEdition: (id: string, input: EditionInput) => request<Work>(`${work(id)}/editions`, "POST", input),
  updateEdition: (id: string, editionId: string, input: EditionInput) =>
    request<Work>(`${work(id)}/editions/${editionId}`, "PATCH", input),
  deleteEdition: (id: string, editionId: string) => request<Work>(`${work(id)}/editions/${editionId}`, "DELETE"),
};
