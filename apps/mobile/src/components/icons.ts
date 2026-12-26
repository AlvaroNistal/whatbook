import type { DismissReason, Kind, PlotProblem, Rating, Reason, Theme, Topic, Word } from "@whatbook/shared";
import { TRAIT_ICONS } from "./Dna";
import type { IconName } from "./ui";

/** Every quick answer about a book. */
export type Answer = DismissReason | Rating | "yesHome" | "notHome" | "unread" | PlotProblem;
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
};

/** Why a book was suggested. */
export const REASON_ICONS: Record<Reason["kind"], IconName> = {
  interest: { ios: "star", android: "star", web: "star" },
  like: { ios: "heart", android: "favorite", web: "favorite" },
  wanted: { ios: "bookmark", android: "bookmark", web: "bookmark" },
  style: { ios: "face.smiling", android: "sentiment_very_satisfied", web: "sentiment_very_satisfied" },
  author: { ios: "pencil.line", android: "edit", web: "edit" },
  easyStart: translate,
  fresh: { ios: "shuffle", android: "shuffle", web: "shuffle" },
  known: { ios: "globe", android: "language", web: "language" },
  age: { ios: "birthday.cake", android: "cake", web: "cake" },
};

export const TOPIC_ICONS: Record<Topic, IconName> = {
  animals: { ios: "pawprint.fill", android: "pets", web: "pets" },
  dinosaurs: { ios: "lizard.fill", android: "footprint", web: "footprint" },
  science: { ios: "testtube.2", android: "science", web: "science" },
  space: { ios: "moon.stars.fill", android: "rocket_launch", web: "rocket_launch" },
  nature: { ios: "leaf.fill", android: "eco", web: "eco" },
  sea: { ios: "water.waves", android: "waves", web: "waves" },
  family: { ios: "house.fill", android: "home", web: "home" },
  school: { ios: "backpack.fill", android: "backpack", web: "backpack" },
  food: { ios: "fork.knife", android: "restaurant", web: "restaurant" },
  bedtime: { ios: "bed.double.fill", android: "bedtime", web: "bedtime" },
  monsters: { ios: "eyes", android: "visibility", web: "visibility" },
  magic: { ios: "wand.and.stars", android: "auto_fix_high", web: "auto_fix_high" },
  colours: { ios: "paintpalette.fill", android: "palette", web: "palette" },
  books: { ios: "books.vertical.fill", android: "auto_stories", web: "auto_stories" },
};
const THEME_ICONS: Record<Theme, IconName> = {
  friendship: { ios: "person.2.fill", android: "handshake", web: "handshake" },
  courage: { ios: "shield.fill", android: "shield", web: "shield" },
  emotions: { ios: "theatermasks.fill", android: "theater_comedy", web: "theater_comedy" },
  love: { ios: "heart.fill", android: "favorite", web: "favorite" },
  imagination: { ios: "cloud.fill", android: "cloud", web: "cloud" },
  identity: { ios: "person.fill", android: "fingerprint", web: "fingerprint" },
  perseverance: { ios: "mountain.2.fill", android: "landscape", web: "landscape" },
  curiosity: { ios: "magnifyingglass", android: "search", web: "search" },
  growingUp: { ios: "arrow.up.heart.fill", android: "psychiatry", web: "psychiatry" },
  kindness: { ios: "hands.sparkles.fill", android: "volunteer_activism", web: "volunteer_activism" },
  cleverness: { ios: "lightbulb.fill", android: "lightbulb", web: "lightbulb" },
};
const KIND_ICONS: Record<Kind, IconName> = {
  story: { ios: "book.fill", android: "menu_book", web: "menu_book" },
  nonfiction: { ios: "graduationcap.fill", android: "school", web: "school" },
  concept: { ios: "square.on.circle", android: "category", web: "category" },
  interactive: { ios: "hand.tap.fill", android: "touch_app", web: "touch_app" },
  earlyReader: { ios: "text.book.closed.fill", android: "local_library", web: "local_library" },
};
/** Every word a book can be described with. */
export const WORD_ICONS: Record<Word, IconName> = { ...TOPIC_ICONS, ...THEME_ICONS, ...TRAIT_ICONS, ...KIND_ICONS };
