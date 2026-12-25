import { randomUUID } from "expo-crypto";
import { createAdding } from "@whatbook/shared/src/adding";
import { createApi, createRequest } from "@whatbook/shared/src/client";

/** Another address can be given while developing: EXPO_PUBLIC_SERVER=http://192.168.1.20:8787 */
export const SERVER = process.env.EXPO_PUBLIC_SERVER ?? "https://whatbookapp.alvaretion.workers.dev";

let token: string | null = null;
let sessionEnded = () => {};
export const setToken = (value: string | null) => void (token = value);
export const onSessionEnd = (listener: () => void) => void (sessionEnded = listener);

export const api = createApi(createRequest({
  base: SERVER,
  identify: () => (token ? { Authorization: `Bearer ${token}` } : {}) as Record<string, string>,
  onSessionEnd: () => sessionEnded(),
}));
export const adding = createAdding(api, randomUUID);
