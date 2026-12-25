import type { LucideIcon } from "lucide-react";

/** For actions everyone knows by their picture, like editing or removing. The label is read aloud, and shown when pointing at it. */
export function IconButton({ icon: Icon, label, onClick, danger = false, disabled = false }: { icon: LucideIcon; label: string; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button type="button" className={danger ? "icon danger" : "icon"} aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      <Icon size={19} aria-hidden="true" />
    </button>
  );
}
