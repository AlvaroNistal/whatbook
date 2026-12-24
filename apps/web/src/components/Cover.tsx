import type { Edition } from "@whatbook/shared";

const TONES = ["#284b63", "#7a3e48", "#3f5d45", "#8a5a2b", "#4b3f6b", "#2f5f63"];

/** A typeset placeholder used until real cover images exist. */
export function Cover({ edition, author }: { edition: Edition; author: string | null }) {
  const hash = [...edition.title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);
  return (
    <div className="cover" style={{ background: TONES[hash % TONES.length] }} aria-hidden="true">
      <span className="cover-title">{edition.title}</span>
      {author && <span className="cover-author">{author}</span>}
    </div>
  );
}
