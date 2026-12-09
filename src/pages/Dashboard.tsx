import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  FolderOpen,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sprout,
  TrendingUp,
} from "lucide-react";
import AppShell from "../components/dash/AppShell";
import GroupedBars from "../components/dash/GroupedBars";
import CropDonut from "../components/dash/CropDonut";
import { num, shortDate, type SavedAnalysis } from "../components/dash/types";
import { useAuth } from "../context/AuthContext";
import { apiFetch, getPlanInfo, type PlanInfo } from "../lib/api";

type Period = "30" | "90" | "all";
const PERIODS: { id: Period; label: string; days: number | null }[] = [
  { id: "30", label: "30 derniers jours", days: 30 },
  { id: "90", label: "90 derniers jours", days: 90 },
  { id: "all", label: "Tout l'historique", days: null },
];

/** Statut d'un dossier — dérivé du score, jamais inventé. */
function statusOf(score: number | null | undefined) {
  if (score == null || score <= 0) return { label: "Sans relevé", cls: "bg-ink/[0.06] text-ink/50" };
  if (score >= 80) return { label: "Solide", cls: "bg-leaf/15 text-[#3f7a2c]" };
  if (score >= 65) return { label: "À surveiller", cls: "bg-gold-400/30 text-[#7a5407]" };
  return { label: "Limite", cls: "bg-rose-500/15 text-rose-700" };
}

/** Nom affiché : la localité quand le libellé en contient une. */
const placeOf = (value: string | null | undefined) => {
  const raw = (value ?? "").trim();
  const after = raw.split("·").pop()?.trim();
  return (after || raw || "Parcelle").replace(/^Parcelle\s+/i, "");
};

/** Deux initiales prises sur le nom de lieu, jamais sur « 12 ha ». */
const initials = (value: string | null | undefined) =>
  placeOf(value)
    .split(/[\s·—-]+/)
    .filter((w) => w && !/^\d+$/.test(w) && w.toLowerCase() !== "ha")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "—";

/**
 * Tableau de bord — grammaire de la référence « football manager » : un seul
 * cadre flottant sur un canevas pastel, salutation + grand titre, colonne
 * principale (dernier dossier façon fiche de match, dossiers récents façon
 * classement) et rail droit (répartition des scores, quatre tuiles chiffrées,
 * carte d'offre). Chaque chiffre vient des dossiers de l'utilisateur.
 */
export default function Dashboard() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [analyses, setAnalyses] = useState<SavedAnalysis[] | null>(null);
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [fetching, setFetching] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [period, setPeriod] = useState<Period>("all");

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setFetching(true);
    setFailed(null);
    (async () => {
      const [list, quota] = await Promise.all([apiFetch("/api/analyses", { method: "GET" }), getPlanInfo()]);
      if (cancelled) return;
      if (list.error) setFailed(list.error.message);
      else setAnalyses(Array.isArray(list.data?.analyses) ? (list.data.analyses as SavedAnalysis[]) : []);
      if (!quota.error) setPlan(quota.data);
      setFetching(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user, reloadKey]);

  const rows = analyses ?? [];

  const visible = useMemo(() => {
    const days = PERIODS.find((p) => p.id === period)?.days ?? null;
    if (days === null) return rows;
    const floor = Date.now() - days * 86_400_000;
    return rows.filter((a) => +new Date(a.created_at) >= floor);
  }, [rows, period]);

  const stats = useMemo(() => {
    const chronological = [...visible].sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at));
    const scores = chronological.map((a) => a.fit_score ?? 0).filter((n) => n > 0);
    const totalHa = visible.reduce((sum, a) => sum + num(a.hectares), 0);
    const avgScore = scores.length ? Math.round(scores.reduce((s, n) => s + n, 0) / scores.length) : 0;
    const last = chronological.at(-1) ?? null;

    let delta: number | null = null;
    if (scores.length >= 4) {
      const recent = scores.slice(-3);
      const before = scores.slice(-6, -3);
      if (before.length) {
        delta =
          Math.round(recent.reduce((s, n) => s + n, 0) / recent.length) -
          Math.round(before.reduce((s, n) => s + n, 0) / before.length);
      }
    }

    return { chronological, scores, totalHa, avgScore, last, delta };
  }, [visible]);

  /** Bandes de compatibilité : quatre tranches, comptées sur les dossiers visibles. */
  const bands = useMemo(() => {
    let solid = 0;
    let watch = 0;
    let low = 0;
    let none = 0;
    for (const a of visible) {
      const s = a.fit_score ?? 0;
      if (s <= 0) none += 1;
      else if (s >= 80) solid += 1;
      else if (s >= 65) watch += 1;
      else low += 1;
    }
    return { solid, watch, low, none, total: visible.length };
  }, [visible]);

  const crops = useMemo(() => {
    const map = new Map<string, { count: number; total: number; scored: number }>();
    for (const row of visible) {
      const crop = row.recommendation?.crop?.trim();
      if (!crop) continue;
      const entry = map.get(crop) ?? { count: 0, total: 0, scored: 0 };
      entry.count += 1;
      if (typeof row.fit_score === "number") {
        entry.total += row.fit_score;
        entry.scored += 1;
      }
      map.set(crop, entry);
    }
    return [...map.entries()]
      .map(([crop, e]) => ({ crop, count: e.count, score: e.scored ? Math.round(e.total / e.scored) : null }))
      .sort((a, b) => b.count - a.count);
  }, [visible]);

  const filtered = useMemo(() => {
    if (!query.trim()) return visible;
    const q = query.trim().toLowerCase();
    return visible.filter((a) => `${a.parcel_name ?? ""} ${a.recommendation?.crop ?? ""}`.toLowerCase().includes(q));
  }, [visible, query]);

  const recent = useMemo(
    () => [...filtered].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)),
    [filtered],
  );
  const recentShown = showAll ? recent : recent.slice(0, 6);

  const completeness = useMemo(() => {
    if (!visible.length) return 0;
    const full = visible.filter((a) => a.ph != null && a.moisture_pct != null && a.soil_type).length;
    return Math.round((full / visible.length) * 100);
  }, [visible]);

  const used = plan?.analysesLast30d ?? rows.length;
  const limit = plan?.limits.analysesPer30d ?? null;
  const quotaPct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 100;

  if (!user) return null;

  const rawDate = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  const rawName = (user.name || "").trim();
  const fromEmail = (user.email.split("@")[0] || "").replace(/[._-]+/g, " ");
  const displayName =
    rawName ||
    fromEmail
      .split(" ")
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  const firstName = (displayName || "à vous").split(" ")[0];
  const pending = fetching && analyses === null;
  const empty = analyses !== null && rows.length === 0;
  const shownPeriod = PERIODS.find((p) => p.id === period)?.label ?? "";

  const last = stats.last;
  const lastStatus = statusOf(last?.fit_score);
  const bandRows = [
    { key: "solid", label: "Solides", value: bands.solid, color: "#2F7D46" },
    { key: "watch", label: "À surveiller", value: bands.watch, color: "#E5A834" },
    { key: "low", label: "Limites", value: bands.low, color: "#D6455D" },
    { key: "none", label: "Sans relevé", value: bands.none, color: "rgba(27,24,19,0.16)" },
  ];
  const bandMax = bands.total || 1;

  const tiles = [
    { icon: TrendingUp, tint: "#EFE3C4", ink: "#7A5A08", label: "Score moyen", value: stats.scores.length ? `${stats.avgScore}` : "—", suffix: stats.scores.length ? "/100" : "" },
    { icon: Layers, tint: "#E3EBDD", ink: "#3f7a2c", label: "Surface suivie", value: num(stats.totalHa).toLocaleString("fr-FR", { maximumFractionDigits: 1 }), suffix: " ha" },
    { icon: FolderOpen, tint: "#EAE3D6", ink: "#5b4a2a", label: "Dossiers", value: String(visible.length), suffix: "" },
    { icon: CheckCircle2, tint: "#E6EFE4", ink: "#2F7D46", label: "Dossiers complets", value: `${completeness}`, suffix: " %" },
  ];

  return (
    <AppShell plan={plan} email={user.email} name={user.name} onSignOut={() => { signOut(); navigate("/"); }}>
      {/* ── En-tête : salutation, grand titre, actions ─────────────── */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[25px] font-bold leading-tight tracking-tight sm:text-[30px]">Tableau de bord</h1>
          <p className="mt-1 text-[11.5px] text-ink/45">{dateLabel}</p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          <label className="relative order-2 sm:order-1">
            <span className="sr-only">Période affichée</span>
            <CalendarDays size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/40" />
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as Period)}
              className="h-11 appearance-none rounded-full bg-white pl-8 pr-7 text-[11.5px] font-semibold text-ink/75 ring-1 ring-ink/8 outline-none focus:ring-gold-400/70 sm:h-10"
            >
              {PERIODS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
            <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink/35" />
          </label>

          <div className="relative order-1 w-full min-w-0 sm:order-2 sm:w-[186px]">
            <label htmlFor="dash-search" className="sr-only">Rechercher un dossier</label>
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/35" />
            <input
              id="dash-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Chercher une parcelle"
              className="h-11 w-full rounded-full bg-white pl-8 pr-3 text-[11.5px] text-ink placeholder-ink/35 ring-1 ring-ink/8 outline-none focus:ring-gold-400/70 sm:h-9 sm:w-[180px]"
            />
          </div>

          <button
            onClick={() => setReloadKey((k) => k + 1)}
            aria-label="Rafraîchir les dossiers"
            title="Rafraîchir"
            className="order-3 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-ink/50 ring-1 ring-ink/8 transition-colors hover:text-accent sm:h-10 sm:w-10"
          >
            <RefreshCw size={14} className={fetching ? "animate-spin" : ""} />
          </button>

          <div className="order-4 hidden items-center gap-2 pl-1 lg:flex">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-ink text-[11px] font-extrabold text-gold-300">
              {(user.name || user.email).slice(0, 2).toUpperCase()}
            </span>
            <div className="max-w-[140px]">
              <p className="truncate text-[12px] font-bold leading-tight">{displayName || firstName}</p>
              <p className="mono truncate text-[9.5px] uppercase tracking-[0.1em] text-ink/40">Connecté</p>
            </div>
          </div>

          <Link
            to="/analyze"
            className="order-5 inline-flex h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-full bg-ink px-3.5 sm:w-auto text-[11.5px] font-bold text-white shadow-[0_12px_24px_-18px_rgba(27,24,19,0.9)] transition-colors hover:bg-ink/90 sm:h-10"
          >
            <Plus size={13} className="text-gold-300" /> Nouveau dossier
          </Link>
        </div>
      </header>

      {/* Carte d'accueil orange (réf. « Hello Sophia ! ») */}
      <section className="sa-hero relative mt-4 overflow-hidden rounded-[22px] px-5 py-5 sm:px-6 sm:py-6">
        <div className="relative z-10 max-w-[62%] sm:max-w-[58%]">
          <p className="font-display text-[20px] font-bold leading-tight sm:text-[24px]">
            Bonjour {firstName} 👋
          </p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[#3a2600]/75 sm:text-[12.5px]">
            {rows.length > 0
              ? `${rows.length} dossier${rows.length > 1 ? "s" : ""} suivi${rows.length > 1 ? "s" : ""} · score moyen ${stats.scores.length ? `${stats.avgScore}/100` : "en attente"} · ${num(stats.totalHa).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ha cartographiés.`
              : "Décrivez une parcelle une seule fois : SenAgro en déduit la culture la plus adaptée et explique chaque point du score."}
          </p>
          <Link
            to="/analyze"
            className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#252126] px-4 py-2 text-[11.5px] font-bold text-white transition-colors hover:bg-[#3a343c]"
          >
            <Plus size={13} className="text-gold-300" /> Analyser une parcelle
          </Link>
        </div>

        {/* illustration à plat : soleil, collines, sillons — pas de photo inventée */}
        <svg
          className="pointer-events-none absolute -bottom-2 right-0 h-[120%] w-[46%] max-w-[320px]"
          viewBox="0 0 220 180"
          aria-hidden
        >
          <circle cx="150" cy="52" r="26" fill="#FFD983" />
          <circle cx="150" cy="52" r="38" fill="#FFD983" fillOpacity="0.35" />
          <path d="M-10 132c40-26 74-26 116-6 30 14 64 16 114 2v56H-10z" fill="#E4C07A" />
          <path d="M-10 150c46-18 82-18 122 0 26 12 58 14 96 4v30H-10z" fill="#C9A263" />
          <g stroke="#8A6A32" strokeWidth="3" strokeLinecap="round" opacity="0.55">
            <path d="M24 168h44" />
            <path d="M86 174h44" />
            <path d="M148 168h40" />
          </g>
          <g fill="#2F7D46">
            <path d="M46 138c0-9 5-15 11-18 0 10-3 16-11 18z" />
            <path d="M46 138c-6-4-9-10-9-18 8 3 11 9 9 18z" />
          </g>
        </svg>
      </section>

      {failed && (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[12px] text-rose-700">
          <p className="font-semibold">Impossible de charger vos dossiers.</p>
          <p className="mt-0.5 text-rose-600/80">{failed}</p>
        </div>
      )}

      {pending && (
        <div className="mt-4 grid gap-3 xl:grid-cols-[1.5fr_1fr]">
          <div className="space-y-3">
            <div className="h-[220px] animate-pulse rounded-[20px] bg-white/80" />
            <div className="h-[260px] animate-pulse rounded-[20px] bg-white/80" />
          </div>
          <div className="space-y-3">
            <div className="h-[150px] animate-pulse rounded-[20px] bg-white/80" />
            <div className="grid grid-cols-2 gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-[92px] animate-pulse rounded-[20px] bg-white/80" />
              ))}
            </div>
          </div>
        </div>
      )}

      {empty && (
        <div className="mt-4 grid gap-3 xl:grid-cols-[1.5fr_1fr]">
          <section className="relative overflow-hidden rounded-[18px] bg-ink p-6 text-white">
            <svg className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 opacity-40" viewBox="0 0 200 200" aria-hidden>
              <circle cx="100" cy="100" r="60" fill="none" stroke="#F5C544" strokeOpacity="0.25" strokeWidth="1" />
              <circle cx="100" cy="100" r="88" fill="none" stroke="#F5C544" strokeOpacity="0.15" strokeWidth="1" />
              <circle cx="162" cy="42" r="11" fill="#F5C544" />
            </svg>
            <p className="mono relative text-[9px] uppercase tracking-[0.2em] text-white/45">Premier dossier</p>
            <h2 className="font-display relative mt-2 text-[23px] font-bold leading-tight">
              Une parcelle, un sol,
              <br />
              <span className="text-gold-300">une recommandation claire.</span>
            </h2>
            <p className="relative mt-2 max-w-sm text-[12.5px] leading-relaxed text-white/65">
              Décrivez votre terrain une fois : pH, humidité, sol et objectif. SenAgro calcule la culture
              adaptée, explique le score et ouvre le plan cultural.
            </p>
            <Link to="/analyze" className="btn-gold relative mt-4 !bg-gold-400 !bg-none !px-4 !py-2.5 !text-[12px] !text-[#241a05]">
              <Sprout size={14} /> Analyser ma première parcelle
            </Link>
          </section>
          <div className="grid gap-2">
            {[
              { icon: Layers, text: "Score sur 100, expliqué facteur par facteur" },
              { icon: CalendarDays, text: "Plan cultural daté sur 12 semaines" },
              { icon: Sprout, text: "Dossier conservé pour comparer vos saisons" },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-2.5 rounded-[14px] bg-card p-3 ring-1 ring-ink/8">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gold-400/15 text-accent">
                  <Icon size={14} />
                </span>
                <p className="text-[12px] font-semibold text-ink/70">{text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {analyses !== null && rows.length > 0 && (
        <>
          <div className="mt-4 grid gap-3 xl:grid-cols-[1.52fr_1fr] xl:items-start">
            {/* ── Colonne principale ─────────────────────────────── */}
            <div className="min-w-0 space-y-3">
              {/* Dernier dossier, façon fiche de match */}
              <section className="sa-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="mono text-[9.5px] uppercase tracking-[0.16em] text-ink/50">Dernier dossier</p>
                    <h2 className="font-display mt-1 text-[16.5px] font-bold leading-tight">
                      {last ? placeOf(last.parcel_name) : "Aucun dossier sur la période"}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-ink/45">
                      {last ? `${shortDate(last.created_at)} · ${shownPeriod.toLowerCase()}` : shownPeriod}
                    </p>
                  </div>
                  {last && (
                    <Link to="/analyze" className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#5f4606] hover:underline">
                      Ouvrir le plan <ArrowUpRight size={11} />
                    </Link>
                  )}
                </div>

                {last ? (
                  <>
                    <div className="mt-3 flex items-start justify-between gap-2 rounded-[16px] bg-[#F7F3E6] px-3 py-3.5">
                      <div className="min-w-0 flex-1 text-center">
                        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-card text-[13px] font-extrabold text-ink ring-1 ring-ink/10">
                          {initials(last.parcel_name)}
                        </span>
                        <p className="mt-1.5 truncate text-[11.5px] font-bold text-ink">
                          {placeOf(last.parcel_name)}
                        </p>
                        <p className="mono truncate text-center text-[9px] uppercase tracking-[0.1em] text-ink/50">
                          {last.hectares ? `${num(last.hectares)} ha` : "surface non renseignée"}
                        </p>
                      </div>

                      <span
                        className="mt-0.5 grid h-11 shrink-0 place-items-center rounded-full bg-gold-400 px-3 text-[12px] font-extrabold leading-none text-[#241a05] shadow-[0_10px_20px_-14px_rgba(122,90,8,0.9)]"
                        title="Compatibilité sol / culture"
                      >
                        {last.fit_score != null ? `${Math.round(last.fit_score)}/100` : "—"}
                      </span>

                      <div className="min-w-0 flex-1 text-center">
                        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-ink text-[12px] font-extrabold text-gold-300">
                          {initials(last.recommendation?.crop)}
                        </span>
                        <p className="mt-1.5 truncate text-[11.5px] font-bold text-ink">
                          {last.recommendation?.crop ?? "Culture non renseignée"}
                        </p>
                        <p className="mono truncate text-center text-[9px] uppercase tracking-[0.1em] text-ink/50">recommandation</p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink/55">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays size={12} /> {shortDate(last.created_at)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Sprout size={12} /> {last.recommendation?.crop ?? "culture non renseignée"}
                      </span>
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${lastStatus.cls}`}>
                        {lastStatus.label}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="mt-3 text-[12px] text-ink/50">
                    Aucun dossier sur « {shownPeriod.toLowerCase()} ». Élargissez la période ou créez une analyse.
                  </p>
                )}

              </section>

              {/* Dossiers récents, façon classement */}
              <section className="sa-card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-5">
                  <div>
                    <h2 className="font-display text-[16px] font-bold">Dossiers récents</h2>
                    <p className="mt-0.5 text-[11px] text-ink/45">Du plus récent au plus ancien</p>
                  </div>
                  <Link to="/analyze" className="inline-flex items-center gap-1 text-[11px] font-bold text-accent hover:underline">
                    Tout voir <ArrowUpRight size={11} />
                  </Link>
                </div>

                <div className="mono mt-3 hidden grid-cols-[1.5fr_1fr_62px_88px] gap-2 px-4 pb-1.5 text-[8.5px] uppercase tracking-[0.12em] text-ink/35 sm:grid sm:px-5">
                  <span>Parcelle</span>
                  <span>Culture</span>
                  <span className="text-right">Score</span>
                  <span className="text-right">Statut</span>
                </div>

                <ul>
                  {recentShown.map((row) => {
                    const st = statusOf(row.fit_score);
                    return (
                      <li
                        key={row.id}
                        className="grid grid-cols-[1fr_auto] items-center gap-2 border-t border-ink/[0.05] px-4 py-2.5 sm:grid-cols-[1.5fr_1fr_62px_88px] sm:px-5"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gold-400/15 text-[9px] font-extrabold text-accent">
                            {initials(row.parcel_name)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[12px] font-semibold text-ink/85">{row.parcel_name ?? "Parcelle"}</span>
                            <span className="mono block truncate text-[9.5px] uppercase tracking-[0.08em] text-ink/35 sm:hidden">
                              {row.recommendation?.crop ?? "culture —"} · {shortDate(row.created_at)}
                            </span>
                          </span>
                        </span>
                        <span className="hidden truncate text-[11.5px] text-ink/60 sm:block">{row.recommendation?.crop ?? "—"}</span>
                        <span className="mono hidden text-right text-[11px] font-bold text-ink/60 sm:block">
                          {row.fit_score != null ? Math.round(row.fit_score) : "—"}
                        </span>
                        <span className="flex items-center justify-end gap-1.5">
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                        </span>
                      </li>
                    );
                  })}
                  {!recent.length && (
                    <li className="border-t border-ink/[0.05] px-4 py-4 text-[12px] text-ink/50 sm:px-5">
                      Aucun dossier ne correspond à « {query.trim()} ».{" "}
                      <button onClick={() => setQuery("")} className="font-bold text-accent">Effacer</button>
                    </li>
                  )}
                </ul>

                {recent.length > 6 && (
                  <button
                    onClick={() => setShowAll((v) => !v)}
                    className="flex w-full items-center justify-center gap-1.5 border-t border-ink/[0.05] py-2.5 text-[11.5px] font-bold text-ink/60 transition-colors hover:bg-ink/[0.03] hover:text-ink"
                  >
                    {showAll ? "Réduire la liste" : `Voir les ${recent.length} dossiers`}
                    <ChevronDown size={12} className={showAll ? "rotate-180 transition-transform" : "transition-transform"} />
                  </button>
                )}
              </section>
            </div>

            {/* ── Rail droit ─────────────────────────────────────── */}
            <div className="min-w-0 space-y-3">
              {/* Répartition des scores */}
              <section className="sa-card p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-[16px] font-bold">Répartition des scores</h2>
                    <p className="mt-0.5 text-[11px] text-ink/45">{shownPeriod}</p>
                  </div>
                  <span className="mono rounded-full bg-ink/[0.05] px-2 py-0.5 text-[10px] font-bold text-ink/50">
                    {bands.total} dossier{bands.total === 1 ? "" : "s"}
                  </span>
                </div>

                <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-ink/[0.06]" role="img" aria-label="Répartition des dossiers par bande de compatibilité">
                  {bandRows.map((b) => (
                    <span key={b.key} style={{ width: `${(b.value / bandMax) * 100}%`, background: b.color }} />
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
                  {bandRows.filter((b) => b.value > 0).map((b) => (
                    <div key={b.key}>
                      <p className="mono truncate text-[8.5px] uppercase tracking-[0.08em] text-ink/50">{b.label}</p>
                      <p className="font-display mt-0.5 text-[17px] font-bold leading-none tabular-nums">{b.value}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-ink/[0.06] pt-2.5 text-[10.5px] text-ink/50">
                  <span>Moyenne de la période</span>
                  <span className="mono font-bold text-ink/70">
                    {stats.scores.length ? `${stats.avgScore}/100` : "—"}
                    {stats.delta !== null && (
                      <span className={stats.delta >= 0 ? "ml-1.5 text-[#3f7a2c]" : "ml-1.5 text-rose-600"}>
                        {stats.delta >= 0 ? "+" : ""}
                        {stats.delta}
                      </span>
                    )}
                  </span>
                </div>
              </section>

              {/* Quatre tuiles chiffrées */}
              <div className="grid grid-cols-2 gap-3">
                {tiles.map(({ icon: Icon, tint, ink, label, value, suffix }) => (
                  <div key={label} className="sa-card p-3.5 sm:p-4">
                    <span className="grid h-9 w-9 place-items-center rounded-full" style={{ background: tint, color: ink }}>
                      <Icon size={16} />
                    </span>
                    <p className="mono mt-2 truncate text-[8.5px] uppercase tracking-[0.1em] text-ink/50">{label}</p>
                    <p className="font-display mt-1 text-[20px] font-bold leading-none tabular-nums">
                      {value}
                      {suffix && <span className="ml-0.5 text-[11px] font-semibold text-ink/40">{suffix}</span>}
                    </p>
                  </div>
                ))}
              </div>

              {/* Offre */}
              <section className="relative overflow-hidden rounded-[18px] bg-[linear-gradient(150deg,#22301b_0%,#1B1813_55%,#2B2A16_100%)] p-4 text-white sm:p-5">
                <svg className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 opacity-20" viewBox="0 0 120 120" aria-hidden>
                  <circle cx="60" cy="60" r="46" fill="none" stroke="#F5C544" strokeWidth="1" />
                  <circle cx="60" cy="60" r="26" fill="none" stroke="#F5C544" strokeWidth="1" />
                </svg>
                <p className="mono relative text-[9px] uppercase tracking-[0.18em] text-white/45">Aller plus loin</p>
                <h2 className="font-display relative mt-1.5 text-[16px] font-bold leading-snug">
                  {plan && plan.plan !== "free" ? `Forfait ${plan.limits.label} actif` : "Plus de dossiers, même moteur"}
                </h2>
                <p className="relative mt-1 max-w-[240px] text-[11.5px] leading-relaxed text-white/70">
                  {limit === null
                    ? "Analyses illimitées, historique complet et export des plans culturaux."
                    : `Votre forfait autorise ${limit} analyse${limit === 1 ? "" : "s"} par mois. Pro lève la limite.`}
                </p>

                <div className="relative mt-3">
                  <div className="flex items-baseline justify-between gap-2 text-[10px] text-white/65">
                    <span>{limit !== null && used > limit ? "Quota dépassé" : "Forfait du mois"}</span>
                    <span className="mono font-bold text-white/80">{used} / {limit === null ? "∞" : limit}</span>
                  </div>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/15">
                    <span
                      className={`block h-full rounded-full ${limit !== null && used > limit ? "bg-rose-400" : "bg-gold-400"}`}
                      style={{ width: `${quotaPct}%` }}
                    />
                  </span>
                </div>

                <Link
                  to="/pricing"
                  className="relative mt-3 inline-flex items-center gap-1 rounded-lg bg-gold-400 px-3 py-2 text-[11.5px] font-bold text-[#241a05] transition hover:bg-gold-300"
                >
                  {plan && plan.plan !== "free" ? "Gérer le forfait" : "Passer Pro"} <ArrowUpRight size={12} />
                </Link>
              </section>
            </div>
          </div>

          {/* ── Relevés et cultures ──────────────────────────────── */}
          <div className="mt-3 grid gap-3 xl:grid-cols-[1.52fr_1fr]">
            <section id="aide" className="sa-card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-[16px] font-bold">Compatibilité et humidité</h2>
                  <p className="mt-0.5 text-[11px] text-ink/45">Vos derniers relevés, du plus ancien au plus récent</p>
                </div>
                <span className="mono flex items-center gap-1 rounded-full bg-ink/[0.05] px-2.5 py-1 text-[9.5px] uppercase tracking-[0.1em] text-ink/50">
                  {shownPeriod}
                </span>
              </div>
              <div className="mt-2.5 flex items-center gap-4 text-[10.5px] font-semibold text-ink/55">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-gold-400" /> Compatibilité
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#9FBE97]" /> Humidité %
                </span>
              </div>
              <div className="mt-2 overflow-hidden">
                <GroupedBars analyses={filtered.length ? filtered : visible} />
              </div>
              <p className="mt-3 border-t border-ink/[0.06] pt-2.5 text-[10.5px] leading-relaxed text-ink/45">
                Chaque chiffre vient de vos propres dossiers. Un dossier sans relevé n’entre pas dans la
                moyenne, et une période sans données s’affiche vide plutôt que d’être comblée : aucune donnée
                n’est inventée.
              </p>
            </section>

            <section className="sa-card p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-[16px] font-bold">Répartition des cultures</h2>
                  <p className="mt-0.5 text-[11px] text-ink/45">Ce que le moteur recommande chez vous</p>
                </div>
              </div>
              <div className="mt-3">
                {crops.length ? (
                  <CropDonut rows={crops} size={150} />
                ) : (
                  <p className="text-[12px] text-ink/50">Aucune culture recommandée pour l’instant.</p>
                )}
              </div>
              {crops.length === 1 && (
                <p className="mt-3 rounded-xl bg-ink/[0.03] px-3 py-2 text-[10.5px] leading-snug text-ink/50">
                  Une seule culture : la répartition se dessine dès le deuxième dossier.
                </p>
              )}
            </section>
          </div>
        </>
      )}
    </AppShell>
  );
}
