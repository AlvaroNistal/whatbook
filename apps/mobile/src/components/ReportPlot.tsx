import { useState } from "react";
import { Pressable, View } from "react-native";
import { PLOT_PROBLEMS, type PlotProblem, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { useApp } from "../session";
import { ANSWER_ICONS } from "./icons";
import { Chip, ErrorNote, Text } from "./ui";

/** Tells us that a summary we wrote is wrong, for when a parent would rather not rewrite it. */
export function ReportPlot({ work }: { work: Work }) {
  const { t } = useApp();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  if (!work.plot || work.plot.source === "parent") return null;
  const report = (problem: PlotProblem | null) => {
    setError(null);
    setAsking(false);
    api.reportPlot(work.id, problem).catch((err) => setError(toApiError(err)));
  };
  const quiet = (label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}>
      <Text kind="muted" style={{ textDecorationLine: "underline" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 8, marginTop: -8 }}>
      {asking ? (
        <>
          <Text kind="strong" style={{ marginTop: 8 }}>{t.plot.ask}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {PLOT_PROBLEMS.map((p) => <Chip key={p} icon={ANSWER_ICONS[p]} label={t.plot.problems[p]} selected={false} onPress={() => report(p)} />)}
          </View>
        </>
      ) : work.plot.problem ? (
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 10 }}>
          <Text kind="muted" accessibilityLiveRegion="polite">{t.plot.thanks}</Text>
          {quiet(t.plot.withdraw, () => report(null))}
        </View>
      ) : quiet(t.plot.report, () => setAsking(true))}
      <ErrorNote error={error} />
    </View>
  );
}
