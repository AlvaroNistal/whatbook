import { useState } from "react";
import * as Haptics from "expo-haptics";
import { RATINGS, type Child, type DismissReason, type Edition, type FeedbackPatch, type Rating, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { useApp } from "../session";
import { whyNot } from "./Deck";
import type { Option } from "./icons";
import { Question } from "./Question";
import type { Answer } from "./Recommendations";

/** What a parent can say about a book in a list: applied at once to everyone it is for, with its quick questions. */
export function useAnswers(readers: Child[], /** An answer to offer undoing, or null when it could not be saved. */ onAnswer: (answer: Answer | null) => void) {
  const { t } = useApp();
  /** "owned" is the answer to the first question. */
  const [asking, setAsking] = useState<{ work: Work; edition: Edition; step: "whyNot" | "have" | "opinion"; owned: boolean } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  /** An opinion belongs to one child, so together they only record owning. */
  const child = readers.length === 1 ? readers[0] : null;

  const setAll = (workId: string, patch: FeedbackPatch) => Promise.all(readers.map((c) => api.setFeedback(c.id, workId, patch)));
  /** The book changes at once. If it cannot be saved, it goes back. */
  function answer(action: () => Promise<unknown>, text: string, undo: () => Promise<unknown>) {
    setAsking(null);
    setError(null);
    onAnswer({ text, undo });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    action().catch((err) => {
      onAnswer(null);
      setError(toApiError(err));
    });
  }
  const want = (workId: string) => answer(() => setAll(workId, { saved: true }), t.discover.savedNotice, () => setAll(workId, { saved: false }));
  const unwant = (workId: string) => answer(() => setAll(workId, { saved: false }), t.explore.unsaved, () => setAll(workId, { saved: true }));
  const dismiss = (workId: string, dismissReason: DismissReason) =>
    answer(() => setAll(workId, { dismissed: true, dismissReason }), t.discover.learned[dismissReason], () => setAll(workId, { dismissed: false }));
  function record(edition: Edition, owned: boolean, rating: Rating | null) {
    const own = (value: boolean) => api.updateEdition(edition.workId, edition.id, { ...edition, owned: value });
    const newlyOwned = owned && !edition.owned;
    answer(
      () => Promise.all([newlyOwned && own(true), rating && setAll(edition.workId, { rating })]),
      rating && child ? t.discover.noted(child.nickname, t.ratings[rating]) : t.discover.addedHome,
      () => Promise.all([newlyOwned && own(false), rating && setAll(edition.workId, { rating: null })]),
    );
  }

  function ask(): { title: string; options: Option[] } {
    const { work, edition, step, owned } = asking!;
    if (step === "whyNot") return { title: t.discover.whyNot, options: [...whyNot({ work, edition }), "other" as const].map((r) => [r, t.discover.dismissReasons[r], () => dismiss(work.id, r)]) };
    if (step === "have") {
      if (!child) return { title: t.discover.haveIt, options: [["yesHome", t.discover.yesHome, () => record(edition, true, null)]] };
      const next = (value: boolean) => () => setAsking({ ...asking!, step: "opinion", owned: value });
      return { title: t.discover.haveIt, options: [["yesHome", t.discover.yesHome, next(true)], ["notHome", t.discover.notHome, next(false)]] };
    }
    const options: Option[] = RATINGS.map((r) => [r, t.ratings[r], () => record(edition, owned, r)]);
    if (owned && !edition.owned) options.push(["unread", t.discover.unread, () => record(edition, true, null)]);
    return { title: t.discover.opinion(child!.nickname), options };
  }

  return {
    error, want, unwant,
    refuse: (work: Work, edition: Edition) => setAsking({ work, edition, step: "whyNot", owned: false }),
    know: (work: Work, edition: Edition) => setAsking({ work, edition, step: edition.owned ? "opinion" : "have", owned: edition.owned }),
    /** Together, there is nothing to tell about a book already at home. */
    canTell: (edition: Edition) => child !== null || !edition.owned,
    question: asking && <Question {...ask()} about={asking.edition.title} cancel={t.form.cancel} onCancel={() => setAsking(null)} />,
  };
}
