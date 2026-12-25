import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

/** For actions everyone knows by their picture, like editing or removing. The label is read aloud, and shown when pointing at it. */
export function IconButton({ icon: Icon, label, onClick, danger = false, disabled = false }: { icon: LucideIcon; label: string; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button type="button" className={danger ? "icon danger" : "icon"} aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      <Icon size={19} aria-hidden="true" />
    </button>
  );
}

/** The same, when it leads to another screen. */
export const IconLink = ({ icon: Icon, label, to }: { icon: LucideIcon; label: string; to: string }) => (
  <Link className="button icon" to={to} aria-label={label} title={label}><Icon size={19} aria-hidden="true" /></Link>
);
