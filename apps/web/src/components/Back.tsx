import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { Link } from "react-router-dom";

/** On a phone it stays at the top of the screen, within reach of a long page. */
export function Back({ to, children, action }: { to: string; children: string; /** What can be done with the page, on the other side. */ action?: ReactNode }) {
  return (
    <div className="back-bar">
      <Link className="back" to={to} state={{ back: true }}><span><ChevronLeft size={22} aria-hidden="true" /></span> {children}</Link>
      {action}
    </div>
  );
}
