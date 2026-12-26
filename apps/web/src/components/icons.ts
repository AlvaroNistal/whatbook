import {
  Baby, Backpack, Blocks, Bone, BookCheck, Bookmark, BookOpen, BookOpenCheck, Brain, Cake, Check, CircleHelp, CircleX, Clock, Cloud, Cookie, Drama, Ellipsis, Eye, Fingerprint, FlaskConical,
  Ghost, Globe, GraduationCap, Hand, HandHeart, Handshake, Heart, House, Languages, Leaf, Lightbulb, Meh, Moon, Mountain, Palette, PawPrint, PenLine, Rocket, Search, Shapes, Shield,
  Shuffle, Smile, Sprout, Star, ThumbsDown, ThumbsUp, WandSparkles, Waves, type LucideIcon,
} from "lucide-react";
import type { DismissReason, Kind, PlotProblem, Rating, Reason, Theme, Topic, Word } from "@whatbook/shared";
import { TRAIT_ICONS } from "./TraitBars";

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

export const TOPIC_ICONS: Record<Topic, LucideIcon> = {
  animals: PawPrint, dinosaurs: Bone, science: FlaskConical, space: Rocket, nature: Leaf, sea: Waves, family: House, school: Backpack,
  food: Cookie, bedtime: Moon, monsters: Ghost, magic: WandSparkles, colours: Palette, books: BookOpen,
};
const THEME_ICONS: Record<Theme, LucideIcon> = {
  friendship: Handshake, courage: Shield, emotions: Drama, love: Heart, imagination: Cloud, identity: Fingerprint,
  perseverance: Mountain, curiosity: Search, growingUp: Sprout, kindness: HandHeart, cleverness: Lightbulb,
};
const KIND_ICONS: Record<Kind, LucideIcon> = { story: BookOpen, nonfiction: GraduationCap, concept: Blocks, interactive: Hand, earlyReader: BookOpenCheck };
/** Every word a book can be described with. */
export const WORD_ICONS: Record<Word, LucideIcon> = { ...TOPIC_ICONS, ...THEME_ICONS, ...TRAIT_ICONS, ...KIND_ICONS };
