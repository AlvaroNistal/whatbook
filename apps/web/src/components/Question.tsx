import { useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import { ANSWER_ICONS, type Answer } from "./icons";

/** What it is, what it says, and what it does. */
export type Option = [Answer, string, () => void];

/** A question answered with one tap, in the middle of the screen wherever the page is. */
export function Question({ title, about, options, cancel, onCancel }: {
  title: string;
  /** The book it is about, whose card may be gone, or what the answer means. */
  about?: string;
  options: Option[];
  cancel: string;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    // Closing it, and not only taking it away, gives the focus back to what opened it.
    return () => dialog.close();
  }, []);
  // Each new question is read out from the start, and no answer looks chosen beforehand.
  useLayoutEffect(() => ref.current!.focus({ preventScroll: true }), [title]);
  return (
    <dialog className="question" ref={ref} aria-label={title} tabIndex={-1} onCancel={(e) => { e.preventDefault(); onCancel(); }}
      // Only the dimmed page around it belongs to the dialog itself.
      onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div>
        <div className="question-head">
          <div><h2>{title}</h2>{about && <p className="muted">{about}</p>}</div>
          <button type="button" className="icon" aria-label={cancel} onClick={onCancel}><X size={18} aria-hidden="true" /></button>
        </div>
        {options.map(([key, label, choose]) => {
          const Icon = ANSWER_ICONS[key];
          return <button key={key} type="button" className="option" onClick={choose}><Icon size={20} aria-hidden="true" /> {label}</button>;
        })}
      </div>
    </dialog>
  );
}
