import type { Language } from "@whatbook/shared";

/** A book's language at a glance: a round flag, named for screen readers. */
export function Flag({ language, label }: { language: Language; label: string }) {
  return (
    <svg className="flag" viewBox="0 0 24 24" role="img" aria-label={label}>
      <title>{label}</title>
      {language === "es" ? (
        <>
          <rect width="24" height="24" fill="#c60b1e" />
          <rect y="6" width="24" height="12" fill="#ffc400" />
        </>
      ) : (
        <>
          <rect width="24" height="24" fill="#012169" />
          <path d="M0 0 24 24M24 0 0 24" stroke="#fff" strokeWidth="5" />
          <path d="M0 0 24 24M24 0 0 24" stroke="#c8102e" strokeWidth="2" />
          <path d="M12 0V24M0 12H24" stroke="#fff" strokeWidth="8" />
          <path d="M12 0V24M0 12H24" stroke="#c8102e" strokeWidth="4.5" />
        </>
      )}
    </svg>
  );
}
