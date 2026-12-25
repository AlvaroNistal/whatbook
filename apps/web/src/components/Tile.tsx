import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** A big choice with its picture. */
export function Tile({ on, icon: Icon, hue, onClick, children }: { on: boolean; icon?: LucideIcon; hue?: number; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="tile" aria-pressed={on} onClick={onClick} style={hue === undefined ? undefined : { "--tint": `hsl(${hue} 55% 88%)`, "--deep": `hsl(${hue} 45% 32%)` } as object}>
      {Icon && <span className="tile-icon"><Icon size={28} aria-hidden="true" /></span>}
      <span>{children}</span>
    </button>
  );
}
