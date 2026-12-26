import { ChevronRight, ShoppingCart } from "lucide-react";
import type { Edition, Work } from "@whatbook/shared";
import { AMAZON_TAG, amazonUrl } from "@whatbook/shared/src/phrases";
import { useI18n } from "../i18n";

/**
 * Opens a search on Amazon. We only send the title and the author.
 * Amazon's rules want to see which site a visit comes from, so this link names ours, and never the page:
 * every other link and image still tells nothing (see public/_headers).
 */
export function AmazonLink({ work, edition, big = false }: { work: Pick<Work, "author">; edition: Pick<Edition, "title">; big?: boolean }) {
  const { t } = useI18n();
  const url = amazonUrl(work, edition, AMAZON_TAG);
  return url && (
    <a className={big ? "buy" : "button"} href={url} target="_blank" rel="noopener sponsored" referrerPolicy="strict-origin" aria-label={t.amazon.buyFor(edition.title)}>
      <ShoppingCart size={big ? 22 : 16} aria-hidden="true" /> {t.amazon.buy}
      {big && <ChevronRight className="buy-go" size={20} aria-hidden="true" />}
    </a>
  );
}

/** What Amazon asks us to say, once wherever there are links. */
export function AmazonNotice() {
  const { t } = useI18n();
  return AMAZON_TAG && <p className="muted amazon-notice">{t.amazon.notice}</p>;
}
