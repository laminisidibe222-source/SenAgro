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
 * Account frame from the financial-dashboard reference: a floating white
 * sidebar with labelled groups and a dark upgrade card, cards on a warm canvas.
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

  const navClass = (active: boolean) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-semibold transition-colors ${
      active ? "bg-ink text-white shadow-[0_10px_24px_-18px_rgba(27,24,19,0.9)]" : "text-ink/65 hover:bg-ink/[0.05] hover:text-ink"
    }`;

  return (
    <div className="min-h-screen bg-[#E7E1D5] text-ink">
      {/* mobile bar */}
      <header className="sticky top-0 z-40 flex items-center gap-2 border-b border-ink/8 bg-card/95 px-3 py-2.5 backdrop-blur-md lg:hidden">
        <button
          onClick={() => setOpen(true)}
          aria-label="Ouvrir le menu"
          aria-expanded={open}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink text-white"
        >
          <Menu size={18} />
        </button>
        <Link to="/dashboard" aria-label="SenAgro — accueil">
          <Logo size={28} />
        </Link>
        <Link to="/analyze" className="btn-gold ml-auto !bg-gold-400 !bg-none !px-3 !py-2 !text-[11px] !text-[#241a05]">
          <Plus size={13} /> Analyser
        </Link>
      </header>

      {/* drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button aria-label="Fermer le menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-ink/45 backdrop-blur-sm" />
          <div className="absolute inset-y-0 left-0 flex w-[84%] max-w-[300px] flex-col bg-card p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <Logo size={30} />
              <button
                onClick={() => setOpen(false)}
                aria-label="Fermer le menu"
                className="grid h-9 w-9 place-items-center rounded-lg text-ink/50 hover:bg-ink/[0.06] hover:text-ink"
              >
                <X size={17} />
              </button>
            </div>

            <p className="mono mt-6 text-[9px] uppercase tracking-[0.18em] text-ink/40">Menu</p>
            <nav className="mt-2 flex flex-col gap-1" aria-label="Navigation du compte">
              {MENU.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} onClick={() => setOpen(false)} className={({ isActive }) => navClass(isActive)}>
                  {({ isActive }) => (
                    <>
                      <Icon size={16} className={isActive ? "text-gold-300" : "text-ink/40"} />
                      {label}
                    </>
                  )}
                </NavLink>
              ))}
            </nav>

            <p className="mono mt-5 text-[9px] uppercase tracking-[0.18em] text-ink/40">Outils</p>
            <nav className="mt-2 flex flex-col gap-1" aria-label="Outils">
              {TOOLS.map(({ to, label, icon: Icon, anchor }) =>
                anchor ? (
                  <a key={to} href={`#${to}`} onClick={() => setOpen(false)} className={navClass(false)}>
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

            <div className="mt-auto space-y-3">
              <div className="rounded-2xl bg-ink p-4 text-white">
                <p className="text-[13px] font-bold">
                  {plan && plan.plan !== "free" ? "Forfait " + plan.limits.label : "Passer Pro"}
                </p>
                <p className="mt-0.5 text-[11px] text-white/55">
                  {limit === null
                    ? "Analyses illimitées"
                    : used > limit
                      ? `${used} analyses · quota ${limit} / mois`
                      : `${used} / ${limit} analyses ce mois`}
                </p>
                <Link
                  to="/pricing"
                  onClick={() => setOpen(false)}
                  className="mt-2.5 flex items-center justify-center gap-1 rounded-lg bg-gold-400 px-3 py-2 text-[11.5px] font-bold text-[#241a05]"
                >
                  {plan && plan.plan !== "free" ? "Gérer le forfait" : "Passer Pro"} <ChevronRight size={13} />
                </Link>
              </div>
              <button
                onClick={onSignOut}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-rose-600 hover:bg-rose-50"
              >
                <LogOut size={16} /> Déconnexion
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mx-auto flex w-full max-w-[1480px] gap-4 p-0 sm:p-4 lg:gap-5 lg:p-6">
        {/* sidebar */}
        <aside className="hidden w-[236px] shrink-0 flex-col rounded-[20px] bg-card p-4 ring-1 ring-ink/[0.06] lg:sticky lg:top-6 lg:flex lg:h-[calc(100vh-3rem)]">
          <Link to="/dashboard" className="flex items-center gap-2.5 px-1 py-1">
            <LogoMark size={38} />
            <span className="font-display text-[17px] font-bold leading-none tracking-tight">
              Sen<span className="text-accent">Agro</span>
            </span>
          </Link>

          <p className="mono mt-6 px-1 text-[9px] uppercase tracking-[0.18em] text-ink/40">Menu</p>
          <nav className="mt-2 flex flex-col gap-1" aria-label="Navigation du compte">
            {MENU.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={({ isActive }) => navClass(isActive)}>
                {({ isActive }) => (
                  <>
                    <Icon size={16} className={isActive ? "text-gold-300" : "text-ink/40"} />
                    {label}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <p className="mono mt-5 px-1 text-[9px] uppercase tracking-[0.18em] text-ink/40">Outils</p>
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

          <div className="relative mt-auto overflow-hidden rounded-[16px] bg-ink p-4 text-white">
            <svg className="pointer-events-none absolute -bottom-8 -right-8 h-32 w-32 opacity-25" viewBox="0 0 120 120" aria-hidden>
              <circle cx="60" cy="60" r="44" fill="none" stroke="#F5C544" strokeWidth="1" />
              <circle cx="60" cy="60" r="30" fill="none" stroke="#F5C544" strokeWidth="1" />
              <circle cx="60" cy="60" r="16" fill="#F5C544" fillOpacity="0.35" />
            </svg>
            <LogoMark size={26} tone="dark" />
            <p className="mt-2.5 text-[13.5px] font-bold leading-tight">
              {plan && plan.plan !== "free" ? `Forfait ${plan.limits.label}` : "Passer Pro"}
            </p>
            <p className="mt-1 text-[11px] leading-snug text-white/55">
              {limit === null
                ? "Analyses illimitées, même moteur."
                : used > limit
                  ? `${used} analyses ce mois · forfait limité à ${limit}`
                  : `${used} analyse${used === 1 ? "" : "s"} ce mois · forfait ${limit}`}
            </p>
            <Link
              to="/pricing"
              className="mt-3 flex items-center justify-center gap-1 rounded-lg bg-gold-400 px-3 py-2 text-[11.5px] font-bold text-[#241a05] transition hover:bg-gold-300"
            >
              {plan && plan.plan !== "free" ? "Gérer le forfait" : "Passer Pro"} <ChevronRight size={13} />
            </Link>
          </div>

          <div className="mt-3 flex items-center gap-2.5 rounded-xl px-1 py-1">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-gold-400 text-[11px] font-extrabold text-[#241a05]">
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-bold">{name || email.split("@")[0]}</p>
              <p className="truncate text-[10px] text-ink/45">{email}</p>
            </div>
            <button
              onClick={onSignOut}
              aria-label="Déconnexion"
              title="Déconnexion"
              className="grid h-8 w-8 place-items-center rounded-lg text-ink/40 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut size={15} />
            </button>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 pb-8 pt-4 sm:px-0 sm:pb-0 sm:pt-0">{children}</main>
      </div>
    </div>
  );
}
