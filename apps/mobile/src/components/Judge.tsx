import { useState } from "react";
import { Pressable, View } from "react-native";
import type { PlotVote, Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { useApp } from "../session";
import { color } from "../theme";
import { ANSWER_ICONS } from "./icons";
import { Chip, ErrorNote, Icon, Text } from "./ui";

const PROBLEMS = ["wrong", "spoils", "unclear", "down"] as const;

/** Who wrote the plot, and whether it is any good. A thumb down counts at once; saying why is optional. */
export function Judge({ work }: { work: Work }) {
  const { t } = useApp();
  const [asking, setAsking] = useState(false);
  const [thanked, setThanked] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const { source, vote } = work.plot!;
  if (source === "parent") return <Text kind="muted">{t.plot.parent}</Text>;
  const say = (next: PlotVote | null) => {
    setError(null);
    setThanked(false);
    api.votePlot(work.id, next).catch((err) => {
      setError(toApiError(err));
      setAsking(false);
      setThanked(false);
    });
  };
  const down = !!vote && vote !== "up";
  const thumb = (name: "liked" | "notForUs", label: string, selected: boolean, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} hitSlop={{ top: 8, bottom: 8, left: 5, right: 5 }}
      style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: selected ? `${color.accent}1f` : undefined }}>
      <Icon name={ANSWER_ICONS[name]} size={16} tint={selected ? color.accent : color.muted} />
    </Pressable>
  );
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text kind="muted" accessibilityLiveRegion="polite">{thanked ? t.plot.thanks : t.plot[source]}</Text>
        {thumb("liked", t.plot.up, vote === "up", () => { say(vote === "up" ? null : "up"); setAsking(false); })}
        {thumb("notForUs", t.plot.down, down, () => { say(down ? null : "down"); setAsking(!down); })}
      </View>
      {asking && (
        <View style={{ gap: 8 }}>
          <Text kind="strong">{t.plot.ask}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {PROBLEMS.map((p) => <Chip key={p} icon={ANSWER_ICONS[p]} label={t.plot.votes[p]} selected={false} onPress={() => { say(p); setAsking(false); setThanked(true); }} />)}
          </View>
        </View>
      )}
      <ErrorNote error={error} />
    </>
  );
}
