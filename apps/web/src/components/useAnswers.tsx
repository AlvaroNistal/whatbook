import { useEffect, useState } from "react";
import { RATINGS, type Child, type DismissReason, type Edition, type FeedbackPatch, type Rating, type Work } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { api } from "../api";
import { useI18n } from "../i18n";
import { whyNot } from "./Deck";
import { Question, type Option } from "./Question";

/** What a parent can say about a book in a list: applied at once to everyone it is for, with its quick questions and the offer to undo it. */
export function useAnswers(readers: Child[]) {
  const { t } = useI18n();
  const [error, setError] = useState<ApiError | null>(null);
  /** "owned" is the answer to the first question. */
  const [asking, setAsking] = useState<{ work: Work; edition: Edition; step: "whyNot" | "have" | "opinion"; owned: boolean } | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo: () => Promise<unknown> } | null>(null);
  /** An opinion belongs to one child, so together they only record owning. */
  const child = readers.length === 1 ? readers[0] : null;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [notice]);

  const act = (action: () => Promise<unknown>) => {
    setError(null);
    return action().then(() => true, (err) => {
      setError(toApiError(err));
      return false;
    });
  };
  /** Applies an answer from a card at once and offers to undo it. If it cannot be saved, the card comes back. */
  async function answer(action: () => Promise<unknown>, text: string, undo: () => Promise<unknown>) {
    setAsking(null);
    const offer = { text, undo };
    setNotice(offer);
    if (!(await act(action))) setNotice((n) => (n === offer ? null : n));
  }
  const setAll = (workId: string, patch: FeedbackPatch) =>
    Promise.all(readers.map((c) => api.setFeedback(c.id, workId, patch)));
  const want = (workId: string) =>
    answer(() => setAll(workId, { saved: true }), t.discover.savedNotice, () => setAll(workId, { saved: false }));
  const unwant = (workId: string) =>
    answer(() => setAll(workId, { saved: false }), t.explore.unsaved, () => setAll(workId, { saved: true }));
  const dismiss = (workId: string, dismissReason: DismissReason) =>
    answer(
      () => setAll(workId, { dismissed: true, dismissReason }),
      t.discover.learned[dismissReason],
      () => setAll(workId, { dismissed: false }),
    );
  /** Records owning and an opinion together, so neither answer hides the card before the other. */
  const record = (edition: Edition, owned: boolean, rating: Rating | null) => {
    const own = (value: boolean) => api.updateEdition(edition.workId, edition.id, { ...edition, owned: value });
    const newlyOwned = owned && !edition.owned;
    return answer(
      () => Promise.all([newlyOwned && own(true), rating && setAll(edition.workId, { rating })]),
      rating && child ? t.discover.noted(child.nickname, t.ratings[rating]) : t.discover.addedHome,
      () => Promise.all([newlyOwned && own(false), rating && setAll(edition.workId, { rating: null })]),
    );
  };

  function ask(): { title: string; options: Option[] } {
    const { work, edition, step, owned } = asking!;
    if (step === "whyNot") {
      const reasons: DismissReason[] = [...whyNot({ work, edition }), "other"];
      return { title: t.discover.whyNot, options: reasons.map((r) => [r, t.discover.dismissReasons[r], () => dismiss(work.id, r)]) };
    }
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
    error, act, setAll, want, unwant,
    refuse: (work: Work, edition: Edition) => setAsking({ work, edition, step: "whyNot", owned: false }),
    know: (work: Work, edition: Edition) => setAsking({ work, edition, step: edition.owned ? "opinion" : "have", owned: edition.owned }),
    /** Together, there is nothing to tell about a book already at home. */
    canTell: (edition: Edition) => child !== null || !edition.owned,
    question: asking && <Question {...ask()} about={asking.edition.title} cancel={t.form.cancel} onCancel={() => setAsking(null)} />,
    notice: notice && (
      <div className="notice" role="status">
        {notice.text}
        <button onClick={() => {
          setNotice(null);
          act(notice.undo);
        }}>{t.discover.undo}</button>
      </div>
    ),
  };
}
