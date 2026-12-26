import { useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { Child } from "@whatbook/shared";
import { useI18n } from "../i18n";

/** Whose books these are, as one initial in the corner of the card. Tapping it changes who. */
export function WhoCorner({ children, current, choose }: { children: Child[]; current: Child; choose: (who: string) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="who-corner" aria-haspopup="dialog" aria-label={`${t.discover.for} ${current.nickname}`} onClick={() => setOpen(true)}>
        {current.nickname[0].toUpperCase()}
      </button>
      {open && (
        <Picker title={t.discover.for} cancel={t.phone.close} onCancel={() => setOpen(false)}>
          {children.map((c) => (
            <button key={c.id} type="button" className="option" aria-pressed={c.id === current.id} onClick={() => { setOpen(false); choose(c.id); }}>
              <i aria-hidden="true">{c.nickname[0].toUpperCase()}</i> {c.nickname}
            </button>
          ))}
          <button type="button" className="option" onClick={() => { setOpen(false); choose("juntos"); }}>{t.discover.together}</button>
        </Picker>
      )}
    </>
  );
}

function Picker({ title, cancel, onCancel, children }: { title: string; cancel: string; onCancel: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className="question who-pick" ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onCancel(); }}
      onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div>
        <div className="question-head">
          <div><h2>{title}</h2></div>
          <button type="button" className="icon" aria-label={cancel} onClick={onCancel}><X size={18} aria-hidden="true" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
