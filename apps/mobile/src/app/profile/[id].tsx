import { useCallback, useEffect, useState } from "react";
import { randomUUID } from "expo-crypto";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { Child, ChildInput, Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../../api";
import { Page } from "../../components/Page";
import { ProfileBuilder } from "../../components/ProfileBuilder";
import { Button, ErrorNote, Loading } from "../../components/ui";
import { useApp } from "../../session";

/** Creates a profile ("new") or edits one. */
export default function Profile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useApp();
  const router = useRouter();
  /** Sending the same id again never creates a second one, so trying again is safe. */
  const [newId] = useState(() => randomUUID());
  const [data, setData] = useState<{ child?: Child; works: Work[] } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const load = useCallback(() => {
    setError(null);
    Promise.all([id === "new" ? undefined : api.getChild(id), api.listWorks("")]).then(([child, works]) => setData({ child, works }), (err) => setError(toApiError(err)));
  }, [id]);
  useEffect(load, [load]);

  if (!data) return <Page bare>{error ? <><ErrorNote error={error} onRetry={load} /><Button label={t.build.back} onPress={() => router.back()} /></> : <Loading />}</Page>;
  const save = async (input: ChildInput) => {
    if (data.child) {
      await api.updateChild(id, input);
      return router.back();
    }
    const saved = await api.createChild({ ...input, id: newId });
    // Straight to their first books.
    router.dismissTo({ pathname: "/", params: { child: saved.id } });
  };
  return <ProfileBuilder {...data} onSave={save} onCancel={() => router.back()} />;
}
