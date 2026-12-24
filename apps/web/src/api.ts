import type { BookMatch, ScannedBook, Child, ChildInput, Feedback, FeedbackPatch, Section, EditionInput, NewWorkInput, Work, WorkInput } from "@whatbook/shared";
import type { Messages } from "./i18n";

export class ApiError extends Error {
  constructor(
    public code: keyof Messages["errors"],
    public field?: string,
  ) {
    super(code);
  }
}

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("network");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.code ?? "server", data.field);
  return data as T;
}

const work = (id: string) => `/api/works/${encodeURIComponent(id)}`;

const child = (id: string) => `/api/children/${encodeURIComponent(id)}`;

export const api = {
  features: () => request<{ describe: boolean; scan: boolean }>("/api/features"),
  scan: (photo: string) => request<ScannedBook[]>("/api/scan", "POST", { photo }),
  describeWork: (id: string) => request<Work>(`${work(id)}/dna`, "POST"),
  lookup: (q: string) => request<BookMatch[]>(`/api/lookup?q=${encodeURIComponent(q)}`),
  listFeedback: () => request<Feedback[]>("/api/feedback"),
  setFeedback: (childId: string, workId: string, patch: FeedbackPatch) =>
    request<Feedback>(`${child(childId)}/feedback/${workId}`, "PUT", patch),
  feed: (childId: string | null) => request<Section[]>(childId ? `${child(childId)}/feed` : "/api/feed/together"),
  listChildren: () => request<Child[]>("/api/children"),
  getChild: (id: string) => request<Child>(child(id)),
  createChild: (input: ChildInput) => request<Child>("/api/children", "POST", input),
  updateChild: (id: string, input: ChildInput) => request<Child>(child(id), "PATCH", input),
  deleteChild: (id: string) => request<void>(child(id), "DELETE"),
  listWorks: (q: string) => request<Work[]>(`/api/works?q=${encodeURIComponent(q.trim())}`),
  getWork: (id: string) => request<Work>(work(id)),
  createWork: (input: NewWorkInput) => request<Work>("/api/works", "POST", input),
  updateWork: (id: string, input: WorkInput) => request<Work>(work(id), "PATCH", input),
  deleteWork: (id: string) => request<void>(work(id), "DELETE"),
  addEdition: (id: string, input: EditionInput) => request<Work>(`${work(id)}/editions`, "POST", input),
  updateEdition: (id: string, editionId: string, input: EditionInput) =>
    request<Work>(`${work(id)}/editions/${editionId}`, "PATCH", input),
  deleteEdition: (id: string, editionId: string) => request<Work>(`${work(id)}/editions/${editionId}`, "DELETE"),
};
