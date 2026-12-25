import { useEffect, useRef, type ReactNode } from "react";
import type { ApiError } from "../api";
import { useI18n } from "../i18n";

/** Says what went wrong, and makes sure it is seen however far down the page the button was. */
export function ErrorNote({ error, children }: { error: ApiError | null; children?: ReactNode }) {
  const { t } = useI18n();
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) ref.current?.scrollIntoView({ block: "center" });
  }, [error]);
  return error && <p className="error" role="alert" ref={ref}>{t.errors[error.code]} {children}</p>;
}
