import { ChevronLeft } from "lucide-react";
import { Link } from "react-router-dom";

/** On a phone it stays at the top of the screen, within reach of a long page. */
export function Back({ to, children }: { to: string; children: string }) {
  return (
    <div className="back-bar">
      <Link className="back" to={to} state={{ back: true }}><span><ChevronLeft size={22} aria-hidden="true" /></span> {children}</Link>
    </div>
  );
}
