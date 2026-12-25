import type { DismissReason, PlotVote, Rating, Reason } from "@whatbook/shared";
import type { IconName } from "./ui";

/** Every quick answer about a book. */
export type Answer = DismissReason | Rating | "yesHome" | "notHome" | "unread" | Exclude<PlotVote, "up">;
/** What it is, what it says, and what it does. */
export type Option = [Answer, string, () => void];
const translate: IconName = { ios: "character.bubble", android: "translate", web: "translate" };
export const ANSWER_ICONS: Record<Answer, IconName> = {
  topic: { ios: "square.on.circle", android: "category", web: "category" },
  tooEasy: { ios: "figure.child", android: "child_care", web: "child_care" },
  tooHard: { ios: "brain", android: "psychology", web: "psychology" },
  languageEs: translate,
  languageEn: translate,
  other: { ios: "ellipsis", android: "more_horiz", web: "more_horiz" },
  loved: { ios: "heart", android: "favorite", web: "favorite" },
  liked: { ios: "hand.thumbsup", android: "thumb_up", web: "thumb_up" },
  ok: { ios: "face.dashed", android: "sentiment_neutral", web: "sentiment_neutral" },
  notForUs: { ios: "hand.thumbsdown", android: "thumb_down", web: "thumb_down" },
  yesHome: { ios: "house", android: "home", web: "home" },
  notHome: { ios: "book", android: "menu_book", web: "menu_book" },
  unread: { ios: "clock", android: "schedule", web: "schedule" },
  wrong: { ios: "xmark.circle", android: "cancel", web: "cancel" },
  spoils: { ios: "eye", android: "visibility", web: "visibility" },
  unclear: { ios: "questionmark.circle", android: "help", web: "help" },
  down: { ios: "ellipsis", android: "more_horiz", web: "more_horiz" },
};

/** Why a book was suggested. */
export const REASON_ICONS: Record<Reason["kind"], IconName> = {
  interest: { ios: "star", android: "star", web: "star" },
  like: { ios: "heart", android: "favorite", web: "favorite" },
  style: { ios: "face.smiling", android: "sentiment_very_satisfied", web: "sentiment_very_satisfied" },
  author: { ios: "pencil.line", android: "edit", web: "edit" },
  easyStart: translate,
  fresh: { ios: "shuffle", android: "shuffle", web: "shuffle" },
  known: { ios: "globe", android: "language", web: "language" },
  age: { ios: "birthday.cake", android: "cake", web: "cake" },
};
