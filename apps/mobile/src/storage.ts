import { deleteItemAsync, getItemAsync, setItemAsync } from "expo-secure-store";

/** The phone's keychain: the session token opens the family's data. */
export const storage = {
  get: (key: string) => getItemAsync(key),
  set: (key: string, value: string | null) => (value === null ? deleteItemAsync(key) : setItemAsync(key, value)),
};
