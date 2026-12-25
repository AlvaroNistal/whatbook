import { useEffect, useState } from "react";
import type { Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";

/** Fills in the plot and the Book DNA with the language model. Only ever runs when a parent taps the button: each new book costs a call. */
export function useDescribe(work: Work) {
  const [able, setAble] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => {
    api.features().then((f) => setAble(f.describe), () => {});
  }, []);
  async function describe() {
    setError(null);
    setBusy(true);
    try {
      await api.describeWork(work.id);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  }
  // Asking again about a book it does not know would give the same answer.
  return { able: able && error?.code !== "aiUnknown", busy, error, describe };
}
export type Describing = ReturnType<typeof useDescribe>;
