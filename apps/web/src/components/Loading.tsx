import { useI18n } from "../i18n";

/** Appears only if the wait is long enough to notice, so that short ones do not flicker. */
export function Loading() {
  const { t } = useI18n();
  return <p className="muted loading" role="status">{t.loading}</p>;
}
