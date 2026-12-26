import { useEffect, useLayoutEffect, useRef } from "react";
import { Camera, Compass, LibraryBig, Sparkles, Users } from "lucide-react";
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigationType } from "react-router-dom";
import { I18nProvider, useI18n } from "./i18n";
import { Crash } from "./components/Crash";
import { LanguageSwitch } from "./components/Settings";
import { SessionProvider, useSession, wasMember } from "./session";
import { Consent, Enter, Privacy } from "./pages/Access";
import { Admin } from "./pages/Admin";
import { BookPage } from "./pages/BookPage";
import { EditBook } from "./pages/EditBook";
import { Discover } from "./pages/Discover";
import { Explore } from "./pages/Explore";
import { ChildPage, Family, NewChild } from "./pages/Family";
import { GiftPage } from "./pages/GiftPage";
import { Library } from "./pages/Library";
import { AddBooks } from "./pages/AddBooks";
import { Landing } from "./pages/Landing";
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

/** How deep each address is, so that screens slide in the right direction. */
const depth = (path: string) => path.split("/").filter(Boolean).length;
/** Where each visited screen was scrolled to, to return to the same spot. */
const places = new Map<string, number>();

/** New screens start at the top; going back finds the page where it was, as soon as it is long enough again. */
function useScroll() {
  const { key, pathname } = useLocation();
  const type = useNavigationType();
  const previous = useRef(pathname);
  useEffect(() => {
    window.history.scrollRestoration = "manual";
  }, []);
  useLayoutEffect(() => {
    const moved = previous.current !== pathname;
    previous.current = pathname;
    const target = type === "POP" ? places.get(key) ?? 0 : 0;
    let frame = 0;
    // Something opened over the same page: this is where the page was.
    if (!moved) places.set(key, window.scrollY);
    if (moved) {
      window.scrollTo(0, 0);
      const until = performance.now() + 1500;
      const stop = () => cancelAnimationFrame(frame);
      const back = () => {
        if (document.documentElement.scrollHeight >= target + window.innerHeight) window.scrollTo(0, target);
        else if (performance.now() < until) frame = requestAnimationFrame(back);
      };
      if (target) {
        back();
        // Whoever starts scrolling is in charge.
        window.addEventListener("touchstart", stop, { once: true, passive: true });
        window.addEventListener("wheel", stop, { once: true, passive: true });
      }
    }
    const remember = () => places.set(key, window.scrollY);
    window.addEventListener("scroll", remember, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", remember);
    };
  }, [key, pathname]);
}

/** Pages anyone can open, whether or not they have an account. */
const OPEN = /^\/(entrar|lista|privacidad|admin)\/?$/;

function Shell() {
  const { t } = useI18n();
  const { pathname, search } = useLocation();
  const { session, error, refresh } = useSession();
  const inside = session?.family?.consented ?? false;
  useScroll();
  const last = useRef(pathname);
  const direction = useRef("");
  if (last.current !== pathname) {
    const by = depth(pathname) - depth(last.current);
    direction.current = by > 0 ? "forward" : by < 0 ? "backward" : "across";
    last.current = pathname;
  }
  /** The menu leads back to what was being explored, and to the same child in both places. */
  const exploring = useRef("");
  if (pathname === "/" || pathname === "/explorar") {
    const now = new URLSearchParams(search);
    const next = new URLSearchParams(pathname === "/explorar" ? search : exploring.current);
    next.delete("libro");
    if (now.has("para")) next.set("para", now.get("para")!);
    else if (pathname === "/explorar") next.delete("para");
    exploring.current = String(next);
  }
  const who = new URLSearchParams(exploring.current).get("para");
  const links = [
    ["/", t.nav.discover, Sparkles],
    ["/explorar", t.nav.explore, Compass],
    ["/biblioteca", t.nav.library, LibraryBig],
    ["/familia", t.nav.family, Users],
    ["/biblioteca/nuevo", t.nav.add, Camera],
  ] as const;
  // Creating a profile or editing a book is one task from start to finish, with its own way out.
  const tabs = inside && pathname !== "/familia/nuevo" && !/^\/biblioteca\/[^/]+\/./.test(pathname);
  // The camera is for adding books, so on a phone it comes with the library.
  const adding = tabs && (pathname === "/biblioteca" || pathname === "/biblioteca/nuevo");
  // The public page has its own header and look. Families, who find the app at "/", can see and share it at "/landing".
  const landing = /^\/landing\/?$/.test(pathname) || (!OPEN.test(pathname) && !session?.family && (!!session || !wasMember()));
  useEffect(() => {
    if (!landing) document.title = "Cuentiboo";
  }, [landing]);
  if (landing) return <Crash><Landing /></Crash>;
  return (
    <div className={`app${inside ? " inside" : ""}${tabs ? " tabs" : ""}${adding ? " adding" : ""}`}>
      <header className="top">
        <Link className="brand" to="/">Cuentiboo</Link>
        <nav aria-label={t.nav.main}>
          {tabs && links.filter(([to]) => adding || to !== "/biblioteca/nuevo").map(([to, label, Icon]) => {
            const add = to === "/biblioteca/nuevo";
            return (
              <NavLink key={to} to={to === "/explorar" ? { pathname: to, search: exploring.current } : to === "/" && who ? `/?para=${who}` : to} end={to === "/"} state={add ? { camera: true } : undefined} onClick={() => pathname === to && window.scrollTo({ top: 0, behavior: "smooth" })}
                className={({ isActive }) => [add ? "tab-add" : "", isActive && (add || pathname !== "/biblioteca/nuevo") ? "active" : ""].join(" ")}>
                <i><Icon size={add ? 26 : 23} strokeWidth={1.8} aria-hidden="true" /></i><span>{label}</span>
              </NavLink>
            );
          })}
        </nav>
        <LanguageSwitch />
      </header>
      <main>
        <Crash key={pathname}>
        <div className={`screen ${direction.current}`}>
        <Routes>
          <Route path="/entrar" element={<Enter />} />
          <Route path="/lista" element={<GiftPage />} />
          <Route path="/privacidad" element={<Privacy />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={
            error ? <><p className="error" role="alert">{t.errors[error.code]}</p><button onClick={refresh}>{t.retry}</button></>
              : !session ? <p className="muted">{t.loading}</p>
              : !inside ? <Consent />
              : <Pages />
          } />
        </Routes>
        </div>
        </Crash>
      </main>
    </div>
  );
}

function Pages() {
  return (
    <Routes>
      <Route path="/" element={<Discover />} />
      <Route path="/explorar" element={<Explore />} />
      <Route path="/biblioteca" element={<Library />} />
      <Route path="/biblioteca/nuevo" element={<AddBooks />} />
      <Route path="/biblioteca/:id" element={<BookPage />} />
      <Route path="/biblioteca/:id/editar" element={<EditBook part="work" />} />
      <Route path="/biblioteca/:id/adn" element={<EditBook part="dna" />} />
      <Route path="/biblioteca/:id/ediciones/:edition" element={<EditBook part="edition" />} />
      <Route path="/familia" element={<Family />} />
      <Route path="/familia/nuevo" element={<NewChild />} />
      <Route path="/familia/:id" element={<ChildPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
