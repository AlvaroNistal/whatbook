/** Unfinished profiles, kept only in this tab until they are saved or cancelled. */
const PREFIX = "whatbook:draft:";

// Private windows and embedded pages may not allow storage; then a draft just lasts as long as its screen.
export function readDraft<T>(id: string): T | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(PREFIX + id) ?? "null");
  } catch {
    return null;
  }
}
export function writeDraft(id: string, value: unknown): void {
  try {
    if (value === null) window.sessionStorage.removeItem(PREFIX + id);
    else window.sessionStorage.setItem(PREFIX + id, JSON.stringify(value));
  } catch {
    // See above.
  }
}
export function forgetDrafts(): void {
  try {
    Object.keys(window.sessionStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => window.sessionStorage.removeItem(k));
  } catch {
    // See above.
  }
}
