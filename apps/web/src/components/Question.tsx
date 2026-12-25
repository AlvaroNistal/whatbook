import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { ANSWER_ICONS, type Answer } from "./icons";

/** What it is, what it says, and what it does. */
export type Option = [Answer, string, () => void];

/** One quick answer, with its picture. */
export function AnswerButton({ option: [key, label, choose] }: { option: Option }) {
  const Icon = ANSWER_ICONS[key];
  return <button type="button" onClick={choose}><Icon size={17} aria-hidden="true" /> {label}</button>;
}

/** A question answered with one tap, shown in place of a card's buttons. */
export function Question(props: { title: string; options: Option[]; cancel: string; onCancel: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // The button they pressed is gone, so the question takes the focus.
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div className="question" role="group" aria-label={props.title} tabIndex={-1} ref={ref}>
      <strong>{props.title}</strong>
      <button type="button" className="close" aria-label={props.cancel} onClick={props.onCancel}>
        <X size={18} aria-hidden="true" />
      </button>
      <div className="chips">
        {props.options.map((o) => <AnswerButton key={o[0]} option={o} />)}
      </div>
    </div>
  );
}
