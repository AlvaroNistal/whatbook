/** The web build is only for automatic checks; families use the real website. */
export const storage = {
  get: async (key: string) => localStorage.getItem(key),
  set: async (key: string, value: string | null) => (value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value)),
};
