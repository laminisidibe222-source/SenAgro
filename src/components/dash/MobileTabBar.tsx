import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import {
  CreditCard,
  FolderOpen,
  HelpCircle,
  LogOut,
  Plus,
  User,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

type Tab = {
  to: string;
  label: string;
  short: string;
  icon: typeof FolderOpen;
};

const TABS: Tab[] = [
  { to: "/dashboard", label: "Dossiers", short: "Dossiers", icon: FolderOpen },
  { to: "/analyze", label: "Nouvelle analyse", short: "Analyser", icon: Plus },
  { to: "/pricing", label: "Forfait", short: "Forfait", icon: CreditCard },
];

/**
 * Barre de navigation mobile : capsule flottante translucide détachée des bords,
 * quatre entrées, et pour l'onglet actif une pastille claire contenant l'icône
 * et son libellé — les autres restent en icônes seules.
 *
 * Rendue une seule fois par `App` pour que la barre ne soit jamais démontée
 * pendant une navigation.
 */
export default function MobileTabBar() {
  const { user, signOut } = useAuth();
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheet(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [sheet]);

  if (!user) return null;

  const initials = (user.name || user.email).trim().slice(0, 2).toUpperCase();

  return (
    <>
      {/* panneau Compte */}
      <div
        onClick={() => setSheet(false)}
        aria-hidden
        className={`fixed inset-0 z-[55] bg-ink/40 backdrop-blur-sm transition-opacity duration-200 lg:hidden ${
          sheet ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Compte"
        aria-hidden={!sheet}
        className={`fixed inset-x-0 bottom-0 z-[56] max-h-[82vh] overflow-y-auto rounded-t-[24px] border-t border-white/10 bg-[#252126] px-5 pb-[max(22px,env(safe-area-inset-bottom))] pt-3 text-white transition-transform duration-300 ease-out lg:hidden ${
          sheet ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />
        <div className="flex items-center justify-between">
          <p className="mono text-[9px] uppercase tracking-[0.18em] text-white/40">Compte</p>
          <button
            onClick={() => setSheet(false)}
            aria-label="Fermer"
            className="grid h-9 w-9 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
          >
            <X size={17} />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white/[0.06] p-3.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold-400 text-[11.5px] font-extrabold text-[#241a05]">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold">{user.name || user.email.split("@")[0]}</p>
            <p className="truncate text-[10.5px] text-white/45">{user.email}</p>
          </div>
        </div>

        <nav className="mt-2.5 overflow-hidden rounded-2xl bg-white/[0.06]" aria-label="Outils">
          <Link
            to="/pricing"
            onClick={() => setSheet(false)}
            className="flex min-h-11 items-center gap-3 px-3.5 py-3 text-[13px] font-semibold text-white/85"
          >
            <CreditCard size={16} className="text-gold-300" /> Forfait
          </Link>
          <a
            href="#/dashboard#aide"
            onClick={() => setSheet(false)}
            className="flex min-h-11 items-center gap-3 border-t border-white/10 px-3.5 py-3 text-[13px] font-semibold text-white/85"
          >
            <HelpCircle size={16} className="text-gold-300" /> Aide
          </a>
        </nav>

        <button
          onClick={signOut}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white/[0.08] py-3 text-[13px] font-bold text-white/90"
        >
          <LogOut size={15} /> Déconnexion
        </button>
      </div>

      {/* capsule */}
      <nav
        aria-label="Navigation du compte"
        className="fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(10px,env(safe-area-inset-bottom))] lg:hidden"
      >
        <div
          className="mx-auto flex w-full max-w-[420px] items-center justify-between gap-1 rounded-full border border-white/10 px-2 py-1.5 shadow-[0_18px_40px_-18px_rgba(27,24,19,0.65)] backdrop-blur-xl"
          style={{ backgroundColor: "rgba(37,33,38,0.94)" }}
        >
          {TABS.map(({ to, label, short, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              aria-label={label}
              className={({ isActive }) =>
                `flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full transition-all active:scale-[0.96] ${
                  isActive
                    ? "bg-gold-400 px-3.5 text-[#241a05]"
                    : "w-12 text-white/50 hover:text-white/80"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={17} strokeWidth={isActive ? 2.4 : 1.9} className="shrink-0" />
                  {isActive && (
                    <span className="whitespace-nowrap text-[10.5px] font-bold tracking-tight">{short}</span>
                  )}
                </>
              )}
            </NavLink>
          ))}

          <button
            onClick={() => setSheet(true)}
            aria-label="Compte"
            aria-expanded={sheet}
            className={`flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full transition-all active:scale-[0.96] ${
              sheet ? "bg-gold-400 px-3.5 text-[#241a05]" : "w-12 text-white/50 hover:text-white/80"
            }`}
          >
            <User size={17} strokeWidth={sheet ? 2.4 : 1.9} className="shrink-0" />
            {sheet && <span className="whitespace-nowrap text-[10.5px] font-bold tracking-tight">Compte</span>}
          </button>
        </div>
      </nav>
    </>
  );
}
