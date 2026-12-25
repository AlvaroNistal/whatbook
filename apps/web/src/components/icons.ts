import { Baby, BookCheck, Bookmark, Brain, Cake, Check, CircleHelp, CircleX, Clock, Ellipsis, Eye, Globe, Heart, House, Languages, Meh, PenLine, Shapes, Shuffle, Smile, Star, ThumbsDown, ThumbsUp, type LucideIcon } from "lucide-react";
import type { DismissReason, PlotProblem, Rating, Reason } from "@whatbook/shared";

/** Every quick answer about a book. */
export type Answer = DismissReason | Rating | "yesHome" | "notHome" | "unread" | "approve" | PlotProblem;
export const ANSWER_ICONS: Record<Answer, LucideIcon> = {
  topic: Shapes, tooEasy: Baby, tooHard: Brain, languageEs: Languages, languageEn: Languages, other: Ellipsis,
  loved: Heart, liked: ThumbsUp, ok: Meh, notForUs: ThumbsDown,
  yesHome: House, notHome: BookCheck, unread: Clock, approve: Check,
  wrong: CircleX, spoils: Eye, unclear: CircleHelp,
};

/** Why a book was suggested. */
export const REASON_ICONS: Record<Reason["kind"], LucideIcon> = {
  interest: Star, like: Heart, wanted: Bookmark, style: Smile, author: PenLine, easyStart: Languages, fresh: Shuffle, known: Globe, age: Cake,
};
