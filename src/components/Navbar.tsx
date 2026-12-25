import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogOut, Menu, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";

/**
 * Navigation publique — comportement calqué sur Orange Digital Center :
 *  - en haut de page : barre noire pleine largeur (64 px), logo à gauche,
 *    liens gras blancs à droite du centre (actif en or), pastilles à droite ;
 *  - au scroll (desktop) : la barre se transforme en capsule noire flottante
 *    centrée (452 px, coins 32 px, ombre portée), liens masqués, un hamburger
 *    ouvre le panneau noir des liens sous la capsule ;
 *  - mobile : barre pleine largeur + panneau noir pleine largeur sous la barre.
 * Transition width / border-radius / margin / shadow en cubic-bezier(.45,0,.2,1).
 */

type LinkDef = { label: string; to?: string; section?: string };

const LINKS: LinkDef[] = [
  { label: "Accueil", to: "/" },
  { label: "Intelligence foncière", section: "land" },
  { label: "Cultures", section: "crops" },
  { label: "Tarifs", to: "/pricing" },
];

/** Pastille carrée or avec le symbole SenAgro en encre. */
function NavBadge() {
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-gold-400" aria-hidden>
      <svg viewBox="0 0 56 56" width="30" height="30" fill="none">
        <circle cx="28" cy="15" r="7.6" fill="#0B0A07" />
        <g fill="#0B0A07">
          <rect x="17" y="28" width="22" height="4.2" />
          <rect x="13" y="37" width="30" height="4.2" />
          <rect x="9" y="46" width="38" height="4.2" />
        </g>
      </svg>
    </span>
  );
}

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("Accueil");
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const onLanding = location.pathname === "/";
  const headerRef = useRef<HTMLElement>(null);

  /* seuil : la barre devient capsule après ~120 px de scroll */
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 120);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* retour en haut de page : le panneau se referme (les liens sont dans la barre) */
  useEffect(() => {
    if (!scrolled) setOpen(false);
  }, [scrolled]);

  /* ferme le panneau au changement de page */
  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.hash]);

  /* lien actif : route pour /pricing, section visible pour les ancres */
  useEffect(() => {
    if (!onLanding) {
      setActive("Tarifs");
      return;
    }
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 320) {
        setActive("Accueil");
        return;
      }
      let current = "Accueil";
      for (const l of LINKS) {
        if (!l.section) continue;
        const el = document.getElementById(l.section);
        if (el && el.getBoundingClientRect().top <= 140) current = l.label;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [onLanding]);

  /* panneau ouvert : Échap, clic extérieur, scroll de page verrouillé */
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const scrollToSection = (id: string) => {
    const go = () => {
      const el = document.getElementById(id);
      if (!el) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const top = el.getBoundingClientRect().top + window.scrollY - 76;
      window.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
    };
    if (onLanding) {
      go();
    } else {
      navigate("/");
      window.setTimeout(go, 220);
    }
  };

  const linkClass = (label: string) =>
    `text-[15px] font-semibold tracking-[-0.01em] transition-colors ${
      active === label ? "text-gold-400" : "text-white hover:text-gold-300"
    }`;

  const signOutNow = () => {
    signOut();
    setOpen(false);
    navigate("/");
  };

  return (
    <header
      ref={headerRef}
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col items-center text-white"
    >
      {/* ── Barre : pleine largeur en haut, capsule centrée au scroll ────── */}
      <nav
        aria-label="Navigation principale"
        className={`pointer-events-auto flex h-16 w-full shrink-0 items-center gap-4 bg-[#0B0A07] px-4 transition-[width,margin,border-radius,box-shadow,padding] duration-[800ms] ease-[cubic-bezier(0.45,0,0.2,1)] sm:px-6 lg:px-8 ${
          scrolled
            ? "md:mt-3 md:w-[452px] md:rounded-[32px] md:px-4 md:shadow-[0_12px_36px_rgba(0,0,0,0.22)]"
            : "md:mt-0 md:w-full md:max-w-[1360px] md:rounded-none md:shadow-none"
        }`}
      >
        {/* Logo : accroche + mot-symbole + pastille or */}
        <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="SenAgro — accueil">
          <span className="flex flex-col leading-none">
            <span className="text-[8.5px] font-semibold uppercase tracking-[0.16em] text-gold-400">
              Intelligence agricole
            </span>
            <span className="mt-0.5 font-display text-[22px] font-bold leading-none tracking-[-0.02em] text-white">
              Sen<span className="text-gold-400">Agro</span>
            </span>
          </span>
          <NavBadge />
        </Link>

        {/* Liens — desktop, masqués quand la barre devient capsule */}
        {!scrolled && (
          <div className="ml-auto hidden items-center gap-8 md:flex md:mr-4 lg:gap-11 lg:mr-8">
            {LINKS.map((l) =>
              l.section ? (
                <a
                  key={l.label}
                  href={`#${l.section}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(l.section as string);
                  }}
                  className={linkClass(l.label)}
                  aria-current={active === l.label ? "true" : undefined}
                >
                  {l.label}
                </a>
              ) : (
                <Link
                  key={l.label}
                  to={l.to as string}
                  className={linkClass(l.label)}
                  aria-current={active === l.label ? "page" : undefined}
                >
                  {l.label}
                </Link>
              )
            )}
          </div>
        )}

        {/* Pastilles compte / CTA — desktop, en haut de page seulement */}
        {!scrolled && (
          <div className="ml-auto hidden items-center gap-2.5 md:flex md:ml-0">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="inline-flex h-9 items-center rounded-full border border-white/30 px-4 text-[13.5px] font-semibold text-white transition-colors hover:border-white/70"
                >
                  Mon compte
                </Link>
                <button
                  onClick={signOutNow}
                  aria-label="Se déconnecter"
                  title="Se déconnecter"
                  className="grid h-9 w-9 place-items-center rounded-full border border-white/30 text-white transition-colors hover:border-rose-400 hover:text-rose-300"
                >
                  <LogOut size={15} />
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex h-9 items-center rounded-full border border-white/30 px-4 text-[13.5px] font-semibold text-white transition-colors hover:border-white/70"
              >
                Se connecter
              </Link>
            )}
            <Link
              to="/analyze"
              className="inline-flex h-9 items-center rounded-full bg-gold-400 px-5 text-[13.5px] font-semibold text-[#241a05] transition-colors hover:bg-gold-300"
            >
              Analysez mon terrain
            </Link>
          </div>
        )}

        {/* Capsule (desktop, au scroll) : compte + hamburger */}
        {scrolled && (
          <div className="ml-auto hidden items-center gap-2 md:flex">
            <Link
              to={user ? "/dashboard" : "/login"}
              className="inline-flex h-9 items-center rounded-full border border-white/30 px-4 text-[13px] font-semibold text-white transition-colors hover:border-white/70"
            >
              {user ? "Mon compte" : "Se connecter"}
            </Link>
            <button
              onClick={() => setOpen((v) => !v)}
              aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
              aria-expanded={open}
              aria-controls="menu-mobile"
              className="grid h-11 w-11 place-items-center text-white"
            >
              {open ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        )}

        {/* Mobile : pastille compte + hamburger sans bordure */}
        <div className="ml-auto flex items-center gap-2 md:hidden">
          <Link
            to={user ? "/dashboard" : "/login"}
            className="inline-flex h-9 items-center rounded-full border border-white/30 px-3.5 text-[13px] font-semibold text-white"
          >
            {user ? "Compte" : "Connexion"}
          </Link>
          <button
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={open}
            aria-controls="menu-mobile"
            className="grid h-11 w-11 place-items-center text-white"
          >
            {open ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </nav>

      {/* ── Panneau : pleine largeur sous la barre (mobile), carte sous la capsule (desktop) ── */}
      {open && (
        <div
          id="menu-mobile"
          className="pointer-events-auto absolute left-0 right-0 top-16 border-t border-white/[0.06] bg-[#080807] px-4 pb-6 pt-2 md:left-1/2 md:right-auto md:top-[84px] md:w-[452px] md:-translate-x-1/2 md:rounded-[24px] md:border md:border-white/10 md:p-3 md:shadow-[0_24px_60px_rgba(0,0,0,0.55)] md:animate-[menuIn_0.22s_cubic-bezier(0.45,0,0.2,1)]"
        >
          <nav aria-label="Menu" className="flex flex-col">
            {LINKS.map((l) =>
              l.section ? (
                <a
                  key={l.label}
                  href={`#${l.section}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(l.section as string);
                    setOpen(false);
                  }}
                  className={`rounded-[10px] px-3.5 py-4 text-[18px] font-semibold md:py-3 md:text-[16px] ${
                    active === l.label ? "bg-white/[0.07] text-gold-400" : "text-white hover:bg-white/[0.04]"
                  }`}
                >
                  {l.label}
                </a>
              ) : (
                <Link
                  key={l.label}
                  to={l.to as string}
                  onClick={() => setOpen(false)}
                  className={`rounded-[10px] px-3.5 py-4 text-[18px] font-semibold md:py-3 md:text-[16px] ${
                    active === l.label ? "bg-white/[0.07] text-gold-400" : "text-white hover:bg-white/[0.04]"
                  }`}
                >
                  {l.label}
                </Link>
              )
            )}
            {user && (
              <button
                onClick={signOutNow}
                className="rounded-[10px] px-3.5 py-4 text-left text-[18px] font-semibold text-white/80 hover:bg-white/[0.04] md:py-3 md:text-[16px]"
              >
                Déconnexion
              </button>
            )}
          </nav>
          {/* CTA : pleine largeur sur mobile, seulement visible dans la carte desktop quand on est déjà connecté */}
          <Link
            to="/analyze"
            onClick={() => setOpen(false)}
            className="mt-3 flex h-12 w-full items-center justify-center rounded-full bg-gold-400 text-[15px] font-bold text-[#241a05] active:scale-[0.99] md:h-10 md:text-[14px]"
          >
            Analysez mon terrain
          </Link>
        </div>
      )}
    </header>
  );
}
