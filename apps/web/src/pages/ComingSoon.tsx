import { Link } from "react-router-dom";
import { useI18n } from "../i18n";

/** Honest placeholder for sections that are not built yet. */
export function ComingSoon({ section }: { section: "discover" | "explore" | "family" }) {
  const { t } = useI18n();
  const [title, body] = t.soon[section];
  return (
    <section className="soon">
      <h1>{title}</h1>
      <p>{body}</p>
      <Link className="button primary" to="/biblioteca">{t.goToLibrary}</Link>
    </section>
  );
}
