import { useState } from "react";

const TONES = ["#284b63", "#7a3e48", "#3f5d45", "#8a5a2b", "#4b3f6b", "#2f5f63"];

/** The real cover when there is one that loads, otherwise a typeset placeholder. */
export function Cover({ edition, author }: { edition: { title: string; coverUrl: string | null }; author: string | null }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (edition.coverUrl && broken !== edition.coverUrl) {
    return (
      <div className="cover photo">
        {/* Covers come in every shape: the whole one is shown, over a blur of itself. */}
        <img className="cover-blur" src={edition.coverUrl} alt="" loading="lazy" />
        <img src={edition.coverUrl} alt="" loading="lazy" onError={() => setBroken(edition.coverUrl)}
          // A catalogue without the picture may answer with an empty dot.
          onLoad={(e) => e.currentTarget.naturalWidth < 10 && setBroken(edition.coverUrl)} />
      </div>
    );
  }
  const hash = [...edition.title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);
  return (
    <div className="cover" style={{ background: TONES[hash % TONES.length] }} aria-hidden="true">
      <span className="cover-title">{edition.title}</span>
      {author && <span className="cover-author">{author}</span>}
    </div>
  );
}
