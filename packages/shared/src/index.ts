export type Language = "en" | "es";

export interface Book {
  id: string;
  title: string;
  author?: string;
  language: Language;
  ageRange?: { min: number; max: number };
  coverImageUrl?: string;
  spineImageUrl?: string;
}

export interface ChildProfile {
  id: string;
  name: string;
  birthYear?: number;
  likedBookIds: string[];
  dislikedBookIds: string[];
  interests: string[];
}
