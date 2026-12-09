import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import {
  ChevronRight,
  CreditCard,
  FolderOpen,
  HelpCircle,
  LogOut,
  Menu,
  Plus,
  X,
} from "lucide-react";
import { Logo, LogoMark } from "../Logo";
import type { PlanInfo } from "../../lib/api";

const MENU = [
  { to: "/dashboard", label: "Dossiers", icon: FolderOpen },
  { to: "/analyze", label: "Nouvelle analyse", icon: Plus },
];

const TOOLS = [
  { to: "/pricing", label: "Forfait", icon: CreditCard },
  { to: "/dashboard#aide", label: "Aide", icon: HelpCircle, anchor: true },
];

/**
 * Cadre de compte calqué sur le tableau de bord « football manager » : la page
 * est un canevas pastel, l'application flotte dessus dans un seul cadre arrondi,
 * la barre latérale vit dans ce cadre avec une pastille dorée pour l'onglet
 * actif. Les couleurs restent celles de SenAgro (papier chaud, or, encre).
 */
export default function AppShell({
  plan,
  email,
  name,
  onSignOut,
  children,
}: {
  plan: PlanInfo | null;
  email: string;
  name?: string;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const initials = (name || email).trim().slice(0, 2).toUpperCase();
  const used = plan?.analysesLast30d ?? 0;
  const limit = plan?.limits.analysesPer30d ?? null;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  /** Onglet actif : pastille dorée pleine, comme la pastille teal de la référence. */
  const navClass = (active: boolean) =>
    `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors ${
      active
        ? "bg-gold-400 text-[#241a05] shadow-[0_12px_24px_-16px_rgba(0,0,0,0.9)]"
        : "text-white/60 hover:bg-white/10 hover:text-white"
    }`;

  const upgrade = (
    <>
      <div className="relative overflow-hidden rounded-[16px] bg-white/[0.07] p-4 text-white ring-1 ring-white/10">
        {/* accent doré, comme la pastille de la référence */}
        <span className="pointer-events-none absolute -right-7 -top-7 h-20 w-20 rounded-full bg-gold-400/20" aria-hidden />
        <span className="pointer-events-none absolute -right-2 -top-2 h-10 w-10 rounded-full bg-gold-400/30" aria-hidden />

        <span className="relative z-10 block">
          <LogoMark size={24} tone="dark" />
        </span>
        <p className="relative z-10 mt-2.5 text-[13px] font-bold leading-tight">
          {plan && plan.plan !== "free" ? `Forfait ${plan.limits.label}` : "Passer Pro"}
        </p>
        <p className="relative z-10 mt-1 text-[11px] leading-snug text-white/70">
          {limit === null
            ? "Analyses illimitées, même moteur."
            : used > limit
              ? `${used} analyses ce mois · quota ${limit}`
              : `${used} analyse${used === 1 ? "" : "s"} ce mois · quota ${limit}`}
        </p>
        <Link
          to="/pricing"
          onClick={() => setOpen(false)}
          className="relative z-10 mt-3 flex items-center justify-center gap-1 rounded-lg bg-gold-400 px-3 py-2 text-[11.5px] font-bold text-[#241a05] transition hover:bg-gold-300"
        >
          {plan && plan.plan !== "free" ? "Gérer le forfait" : "Passer Pro"} <ChevronRight size={13} />
        </Link>
      </div>
      <button
        onClick={onSignOut}
        className="mt-2 flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-[12.5px] font-semibold text-ink/50 transition-colors hover:bg-rose-50 hover:text-rose-600"
      >
        <LogOut size={15} /> Déconnexion
      </button>
    </>
  );

  return (
    <div className="sa-canvas min-h-screen text-ink">
      {/* barre mobile */}
      <header className="sticky top-0 z-40 flex items-center gap-2 border-b border-white/10 bg-[#252126] px-3 py-2.5 lg:hidden">
        <button
          onClick={() => setOpen(true)}
          aria-label="Ouvrir le menu"
          aria-expanded={open}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-white"
        >
          <Menu size={18} />
        </button>
        <Link to="/dashboard" aria-label="SenAgro — accueil">
          <Logo size={28} tone="dark" />
        </Link>
        <Link to="/analyze" className="btn-gold ml-auto !bg-gold-400 !bg-none !px-3 !py-2 !text-[11px] !text-[#241a05]">
          <Plus size={13} /> Analyser
        </Link>
      </header>

      {/* tiroir mobile */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button aria-label="Fermer le menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-ink/45 backdrop-blur-sm" />
          <div className="sa-side absolute inset-y-0 left-0 flex w-[84%] max-w-[300px] flex-col p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <Logo size={30} tone="dark" />
              <button
                onClick={() => setOpen(false)}
                aria-label="Fermer le menu"
                className="grid h-9 w-9 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X size={17} />
              </button>
            </div>

            <p className="mono mt-6 px-1 text-[9px] uppercase tracking-[0.18em] text-white/35">Menu</p>
            <nav className="mt-2 flex flex-col gap-1" aria-label="Navigation du compte">
              {MENU.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} onClick={() => setOpen(false)} className={({ isActive }) => navClass(isActive)}>
                  {({ isActive }) => (
                    <>
                      <Icon size={16} className={isActive ? "text-[#241a05]" : "text-white/45"} />
                      {label}
                    </>
                  )}
                </NavLink>
              ))}
            </nav>

            <p className="mono mt-5 px-1 text-[9px] uppercase tracking-[0.18em] text-white/35">Outils</p>
            <nav className="mt-2 flex flex-col gap-1" aria-label="Outils">
              {TOOLS.map(({ to, label, icon: Icon, anchor }) =>
                anchor ? (
                  <a key={to} href={`#${to}`} onClick={() => setOpen(false)} className={navClass(false)}>
                    <Icon size={16} className="text-white/45" />
                    {label}
                  </a>
                ) : (
                  <NavLink key={to} to={to} onClick={() => setOpen(false)} className={({ isActive }) => navClass(isActive)}>
                    <Icon size={16} className="text-ink/40" />
                    {label}
                  </NavLink>
                ),
              )}
            </nav>

            <div className="mt-auto pt-4">
              <div className="mb-3 flex items-center gap-2.5 rounded-xl px-1 py-1">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold-400 text-[11px] font-extrabold text-[#241a05]">
                  {initials}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-bold">{name || email.split("@")[0]}</p>
                  <p className="truncate text-[10px] text-white/45">{email}</p>
                </div>
              </div>
              {upgrade}
            </div>
          </div>
        </div>
      )}

      {/* plein écran : barre prune à gauche, contenu sur warm-white */}
      <div className="sa-frame min-h-[100dvh] w-full">
        <div className="flex min-h-[100dvh]">
          <aside className="sa-side sticky top-0 hidden h-[100dvh] w-[236px] shrink-0 flex-col px-4 py-5 lg:flex">
            <Link to="/dashboard" className="flex items-center gap-2.5 px-1">
              <LogoMark size={34} tone="dark" />
              <span className="font-display text-[16px] font-bold leading-none tracking-tight text-white">
                Sen<span className="text-gold-300">Agro</span>
              </span>
            </Link>

            <p className="mono mt-7 px-1 text-[9px] uppercase tracking-[0.18em] text-white/35">Pilotage</p>
            <nav className="mt-2 flex flex-col gap-1" aria-label="Navigation du compte">
              {MENU.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} className={({ isActive }) => navClass(isActive)}>
                  {({ isActive }) => (
                    <>
                      <Icon size={16} className={isActive ? "text-[#241a05]" : "text-white/45"} />
                      {label}
                    </>
                  )}
                </NavLink>
              ))}
            </nav>

            <p className="mono mt-5 px-1 text-[9px] uppercase tracking-[0.18em] text-white/35">Outils</p>
            <nav className="mt-2 flex flex-col gap-1" aria-label="Outils">
              {TOOLS.map(({ to, label, icon: Icon, anchor }) =>
                anchor ? (
                  <a key={to} href={`#${to}`} className={navClass(false)}>
                    <Icon size={16} className="text-ink/40" />
                    {label}
                  </a>
                ) : (
                  <NavLink key={to} to={to} className={({ isActive }) => navClass(isActive)}>
                    <Icon size={16} className="text-ink/40" />
                    {label}
                  </NavLink>
                ),
              )}
            </nav>

            <div className="mt-auto space-y-2">{upgrade}</div>
          </aside>

          <main className="min-w-0 flex-1 px-4 pb-10 pt-4 sm:px-6 sm:pb-8 sm:pt-6 lg:px-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
