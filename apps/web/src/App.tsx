import { useEffect } from "react";
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { LANGUAGES } from "@whatbook/shared";
import { I18nProvider, useI18n } from "./i18n";
import { Crash } from "./components/Crash";
import { SessionProvider, useSession } from "./session";
import { Consent, Enter, Privacy, Welcome } from "./pages/Access";
import { Admin } from "./pages/Admin";
import { BookPage } from "./pages/BookPage";
import { ComingSoon } from "./pages/ComingSoon";
import { Discover } from "./pages/Discover";
import { ChildPage, Family, NewChild } from "./pages/Family";
import { Library } from "./pages/Library";
import { AddBooks } from "./pages/AddBooks";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/inter";
import "./styles.css";

export function App({ account = true }: { account?: boolean }) {
  return (
    <I18nProvider>
      <BrowserRouter>
        <SessionProvider account={account}>
          <Shell />
        </SessionProvider>
      </BrowserRouter>
    </I18nProvider>
  );
}

function Shell() {
  const { t, locale, setLocale } = useI18n();
  const { pathname } = useLocation();
  const { session, error, refresh } = useSession();
  const inside = session?.family?.consented ?? false;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  const links = [
    ["/", t.nav.discover],
    ["/explorar", t.nav.explore],
    ["/biblioteca", t.nav.library],
    ["/familia", t.nav.family],
  ];
  return (
    <>
      <header className="top">
        <Link className="brand" to="/">WhatBook</Link>
        <nav aria-label={t.nav.main}>
          {inside && links.map(([to, label]) => <NavLink key={to} to={to} end={to === "/"}>{label}</NavLink>)}
        </nav>
        <div className="lang" role="group" aria-label={t.uiLanguage}>
          {LANGUAGES.map((l) => (
            <button key={l} lang={l} aria-pressed={locale === l} aria-label={t.bookLanguage[l]} onClick={() => setLocale(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </header>
      <main>
        <Crash key={pathname}>
        <Routes>
          <Route path="/entrar" element={<Enter />} />
          <Route path="/privacidad" element={<Privacy />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={
            error ? <><p className="error" role="alert">{t.errors[error.code]}</p><button onClick={refresh}>{t.retry}</button></>
              : !session ? <p className="muted">{t.loading}</p>
              : !session.family ? <Welcome />
              : !inside ? <Consent />
              : <Pages />
          } />
        </Routes>
        </Crash>
      </main>
    </>
  );
}

function Pages() {
  return (
    <Routes>
      <Route path="/" element={<Discover />} />
      <Route path="/explorar" element={<ComingSoon section="explore" />} />
      <Route path="/biblioteca" element={<Library />} />
      <Route path="/biblioteca/nuevo" element={<AddBooks />} />
      <Route path="/biblioteca/:id" element={<BookPage />} />
      <Route path="/familia" element={<Family />} />
      <Route path="/familia/nuevo" element={<NewChild />} />
      <Route path="/familia/:id" element={<ChildPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
