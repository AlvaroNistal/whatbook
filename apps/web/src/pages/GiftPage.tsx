import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api, ApiError, type GiftView } from "../api";
import { AmazonLink, AmazonNotice } from "../components/AmazonLink";
import { Back } from "../components/Back";
import { Cover } from "../components/Cover";
import { ErrorNote } from "../components/ErrorNote";
import { useI18n } from "../i18n";
import { useSession } from "../session";
import { Flag } from "../components/Flag";

/** What someone with the link sees, with no account. The secret is after the #, which browsers never send to servers or link previews. */
export function GiftPage() {
  const { t } = useI18n();
  const { hash } = useLocation();
  const { session } = useSession();
  const [list, setList] = useState<GiftView | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(() => {
    setError(null);
    setList(null);
    api.gift(hash.slice(1)).then(setList, (err) => setError(err instanceof ApiError ? err : new ApiError("server")));
  }, [hash]);
  useEffect(load, [load]);

  if (error?.code === "notFound") {
    return (
      <section className="soon">
        <h1>{t.gift.goneTitle}</h1>
        <p>{t.gift.gone}</p>
      </section>
    );
  }
  if (error) return <><ErrorNote error={error} /><button className="primary" onClick={load}>{t.retry}</button></>;
  if (!list) return <p className="muted">{t.loading}</p>;
  return (
    <>
      {session?.family?.consented && <Back to="/">{t.gift.back}</Back>}
      <h1>{t.gift.heading(list.nickname)}</h1>
      <p>{list.books.length ? t.gift.intro : t.gift.empty}</p>
      <ul className="gifts">
        {list.books.map((b, i) => (
          <li key={i} className="card">
            <Cover edition={b} author={b.author} />
            <div>
              <h2 lang={b.language}>{b.title}</h2>
              <p className="muted byline">{b.author} <Flag language={b.language} label={t.bookLanguage[b.language]} /></p>
              {b.isbn && <p className="isbn">ISBN {b.isbn}</p>}
              <AmazonLink work={b} edition={b} big />
            </div>
          </li>
        ))}
      </ul>
      {list.books.length > 0 && <AmazonNotice />}
      <p className="muted small">{t.gift.about} <Link to="/privacidad">{t.privacy.title}</Link></p>
    </>
  );
}
