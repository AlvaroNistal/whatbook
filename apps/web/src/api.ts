import type { EditionInput, Language, Plot, PlotProblem, Reason, WorkInput } from "@whatbook/shared";
import { createAdding } from "@whatbook/shared/src/adding";
import { createApi, createRequest } from "@whatbook/shared/src/client";
import { createStore } from "@whatbook/shared/src/store";

export { ApiError, type GiftView, type Session } from "@whatbook/shared/src/client";

export interface AdminView {
  families: { id: string; name: string; consented: boolean; createdAt: string }[];
  ready: { contact: boolean; ai: boolean };
}

export interface Waiting { email: string; language: Language; joinedAt: string }

const request = createRequest({ onSessionEnd: () => window.dispatchEvent(new Event("whatbook:session")) });
export const store = createStore(createApi(request));
export const { api } = store;
export const adding = createAdding(api, () => crypto.randomUUID());

interface Outcome { offered: number; yes: number; no: number }
/** How the daily books are doing, in totals. */
export interface LearningReport {
  weeks: ({ week: string } & Outcome)[];
  reasons: ({ kind: Reason["kind"] } & Outcome)[];
}

type Reports = Record<PlotProblem, number>;
/** The mistakes families report in the plots, in totals. */
export interface PlotReport {
  flagged: { was: string; title: string; author: string | null; plot: Plot; reports: Reports }[];
  totals: Record<"estimate" | "ai", Reports>;
  fixed: number;
  canDraft: boolean;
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
    waitlist: () => send<Waiting[]>("waitlist"),
    leaveWaitlist: (email: string) => send<void>(`waitlist/${encodeURIComponent(email)}`, "DELETE"),
    learning: () => send<LearningReport>("learning"),
    plots: () => send<PlotReport>("plots"),
    draftPlot: (was: string) => send<{ es: string | null; en: string | null }>("plots/draft", "POST", { was }),
    fixPlot: (was: string, plot: { es: string; en: string }) => send<PlotReport>("plots", "PUT", { was, ...plot }),
    catalogue: () => send<CatalogueBook[]>("catalogue"),
    decide: (id: string, status: CatalogueBook["status"]) => send<CatalogueBook>(`catalogue/${id}/status`, "PUT", { status }),
    approveAll: (ids: string[]) => send<{ approved: string[] }>("catalogue/approve", "POST", { ids }),
    correct: (id: string, change: Pick<WorkInput, "ageMin" | "ageMax" | "dna" | "plot">) => send<CatalogueBook>(`catalogue/${id}`, "PATCH", change),
  };
};
