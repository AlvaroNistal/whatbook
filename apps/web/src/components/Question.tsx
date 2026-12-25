import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** A question answered with one tap, shown in place of a card's buttons. */
export function Question(props: { title: string; options: [string, () => void][]; cancel: string; onCancel: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // The button they pressed is gone, so the question takes the focus.
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div className="question" role="group" aria-label={props.title} tabIndex={-1} ref={ref}>
      <strong>{props.title}</strong>
      <button className="close" aria-label={props.cancel} onClick={props.onCancel}>
        <X size={18} aria-hidden="true" />
      </button>
      <div className="chips">
        {props.options.map(([label, choose]) => <button key={label} onClick={choose}>{label}</button>)}
      </div>
    </div>
  );
}
