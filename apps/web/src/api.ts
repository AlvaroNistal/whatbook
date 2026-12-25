import type { EditionInput, WorkInput } from "@whatbook/shared";
import { createAdding } from "@whatbook/shared/src/adding";
import { createApi, createRequest } from "@whatbook/shared/src/client";
import { createStore } from "@whatbook/shared/src/store";

export { ApiError, type GiftView, type Session } from "@whatbook/shared/src/client";

export interface AdminView {
  families: { id: string; name: string; consented: boolean; createdAt: string }[];
  ready: { contact: boolean; ai: boolean };
}

const request = createRequest({ onSessionEnd: () => window.dispatchEvent(new Event("whatbook:session")) });
export const store = createStore(createApi(request));
export const { api } = store;
export const adding = createAdding(api, () => crypto.randomUUID());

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
    correct: (id: string, change: Pick<WorkInput, "ageMin" | "ageMax" | "dna" | "plot">) => send<CatalogueBook>(`catalogue/${id}`, "PATCH", change),
  };
};
