import type { PlotProblem, BookMatch, Edition, EditionInput, NewWorkInput, ScannedBook, Work, WorkInput } from "./index.js";
import type { Child, ChildInput, HeardProfile } from "./child.js";
import type { Messages } from "./messages.js";
import type { DeckItem, Feedback, FeedbackPatch, Section } from "./recommend.js";

export class ApiError extends Error {
  constructor(
    public code: keyof Messages["errors"],
    public field?: string,
  ) {
    super(code);
  }
}
export const toApiError = (err: unknown) => (err instanceof ApiError ? err : new ApiError("server"));

export interface Session {
  family: { id: string; name: string; consented: boolean; returning: boolean } | null;
  contact: { name: string; email: string } | null;
}
/** A voice message read from the phone's own file. */
export interface Recording { data: ArrayBuffer; type: string }
/** What someone with a gift link gets. */
export interface GiftView {
  nickname: string;
  books: (Pick<Edition, "title" | "language" | "isbn" | "coverUrl"> & Pick<Work, "author">)[];
}

export type Request = <T>(path: string, method?: string, body?: unknown, headers?: Record<string, string>) => Promise<T>;

/** How to reach the server: the web uses its own address and a cookie, the phone app a full address and a token. */
export function createRequest({ base = "", identify = () => ({}), onSessionEnd }: {
  base?: string;
  identify?: () => Record<string, string>;
  /** Any request can find that the session has ended or that the privacy text has changed. */
  onSessionEnd: () => void;
}): Request {
  return async <T>(path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}): Promise<T> => {
    let res: Response;
    try {
      res = await fetch(base + path, {
        method,
        headers: { "Content-Type": "application/json", ...identify(), ...headers },
        body: body === undefined || body instanceof Blob || body instanceof ArrayBuffer ? body : JSON.stringify(body),
      });
    } catch {
      throw new ApiError("network");
    }
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => ({}));
    if (data.code === "login" || data.code === "consent") onSessionEnd();
    if (!res.ok) throw new ApiError(data.code ?? "server", data.field);
    return data as T;
  };
}

const work = (id: string) => `/api/works/${encodeURIComponent(id)}`;

const child = (id: string) => `/api/children/${encodeURIComponent(id)}`;

export const createApi = (request: Request) => ({
  session: () => request<Session>("/api/session"),
  login: (link: string) => request<Session>("/api/session", "POST", { link }),
  /** The phone app gets its session as a token, to keep in the phone's keychain. */
  loginPhone: (link: string) => request<Session & { token: string }>("/api/session", "POST", { link, app: true }),
  logout: () => request<void>("/api/session", "DELETE"),
  exportData: () => request<unknown>("/api/export"),
  consent: () => request<void>("/api/consent", "POST", { accept: true }),
  deleteFamily: () => request<void>("/api/family", "DELETE"),
  features: () => request<{ describe: boolean; scan: boolean; listen: boolean }>("/api/features"),
  /** A voice message or a text about a child. */
  listen: (message: Blob | Recording | string) =>
    typeof message === "string"
      ? request<HeardProfile>("/api/listen", "POST", { text: message })
      : request<HeardProfile>("/api/listen", "POST", "data" in message ? message.data : message, { "Content-Type": message.type }),
  scan: (photos: string[]) => request<ScannedBook[]>("/api/scan", "POST", { photos }),
  describeWork: (id: string) => request<Work>(`${work(id)}/dna`, "POST"),
  reportPlot: (id: string, problem: PlotProblem | null) => request<Work>(`${work(id)}/plot-problem`, "PUT", { problem }),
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
});
export type Api = ReturnType<typeof createApi>;
