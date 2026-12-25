import { useState } from "react";
import { BookHeart, MessageCircleHeart, Sparkles } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { TRAITS, type BookDna } from "@whatbook/shared";
import { AmazonLink, AmazonNotice } from "../components/AmazonLink";
import { Cover } from "../components/Cover";
import { TraitCircles } from "../components/Traits";
import { useI18n } from "../i18n";
import { SAMPLES } from "../samples";

const STEPS = [MessageCircleHeart, Sparkles, BookHeart];

/** The only page open to everyone: what Cuentiboo is, and the way in for invited families. */
export function Welcome() {
  const { t } = useI18n();
  return (
    <div className="about-page">
      <section className="about-hero">
        <h1>{t.tour.title}</h1>
        <p>{t.tour.intro}</p>
      </section>
      <Invited />
      <section>
        <h2>{t.tour.how}</h2>
        <ol className="about-steps">
          {t.tour.steps.map(([title, text], i) => {
            const Icon = STEPS[i];
            return <li key={title}><i aria-hidden="true"><Icon size={26} strokeWidth={1.75} /></i><div><h3>{title}</h3><p>{text}</p></div></li>;
          })}
        </ol>
      </section>
      <section>
        <h2>{t.tour.books}</h2>
        <p className="muted">{t.tour.booksHint}</p>
        <Samples />
        <AmazonNotice />
      </section>
      <section>
        <h2>{t.tour.trust}</h2>
        <ul className="about-points">{t.tour.points.map((p) => <li key={p}>{p}</li>)}</ul>
        <p><Link to="/privacidad">{t.privacy.title}</Link></p>
      </section>
    </div>
  );
}

function Invited() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [pasted, setPasted] = useState("");
  return (
    <section className="card">
      <h2>{t.tour.invited}</h2>
      {/* On the home screen there is no address bar to open the link from. */}
      <form className="paste" onSubmit={(e) => {
        e.preventDefault();
        navigate(`/entrar#${pasted.trim().split("#").pop()}`);
      }}>
        <label>{t.tour.link}<input value={pasted} onChange={(e) => setPasted(e.target.value)} type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" required /></label>
        <button className="primary">{t.admin.open}</button>
      </form>
    </section>
  );
}

function Samples() {
  const { t, locale } = useI18n();
  return (
    <div className="about-books">
      {SAMPLES.map(({ author, ages, traits, [locale]: [title, cover, plot] }) => {
        const edition = { title, coverUrl: `https://covers.openlibrary.org/b/id/${cover}-L.jpg` };
        const levels = Object.fromEntries(TRAITS.map((trait, i) => [trait, Number(traits[i])])) as BookDna["traits"];
        return (
          <article className="card" key={title}>
            <Cover edition={edition} author={author} />
            <div>
              <h3>{title}</h3>
              <p className="muted">{author}<br />{t.book.ages(...ages)}</p>
            </div>
            <p>{plot}</p>
            <TraitCircles dna={{ traits: levels }} />
            <AmazonLink work={{ author }} edition={edition} />
          </article>
        );
      })}
    </div>
  );
}
