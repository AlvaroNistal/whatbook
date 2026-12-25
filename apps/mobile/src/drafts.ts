import type { Draft } from "@whatbook/shared/src/profile";

/** Unfinished profiles, kept only while the app is open, until they are saved or cancelled. */
export const drafts = new Map<string, Draft>();
