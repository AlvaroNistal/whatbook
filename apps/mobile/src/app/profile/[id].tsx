import { useState } from "react";
import { randomUUID } from "expo-crypto";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { ChildInput } from "@whatbook/shared";
import { api } from "../../api";
import { Page } from "../../components/Page";
import { ProfileBuilder } from "../../components/ProfileBuilder";
import { Button, ErrorNote, Loading, Text } from "../../components/ui";
import { useFamily } from "../../fresh";
import { useApp } from "../../session";

/** Creates a profile ("new") or edits one. */
export default function Profile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useApp();
  const router = useRouter();
  /** Sending the same id again never creates a second one, so trying again is safe. */
  const [newId] = useState(() => randomUUID());
  const { family, checked, error, refresh } = useFamily();
  const child = family?.children.find((c) => c.id === id);

  if (!family || (id !== "new" && !child)) {
    return (
      <Page bare>
        {checked ? <Text>{t.family.notFound}</Text> : error ? <ErrorNote error={error} onRetry={refresh} /> : <Loading />}
        {(checked || error) && <Button label={t.build.back} onPress={() => router.back()} />}
      </Page>
    );
  }
  const save = async (input: ChildInput) => {
    if (child) {
      await api.updateChild(id, input);
      return router.back();
    }
    const saved = await api.createChild({ ...input, id: newId });
    // Straight to their first books.
    router.dismissTo({ pathname: "/", params: { child: saved.id } });
  };
  return <ProfileBuilder child={child} works={family.works} onSave={save} onCancel={() => router.back()} />;
}
