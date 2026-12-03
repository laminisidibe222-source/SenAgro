import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sprout,
} from "lucide-react";
import AppShell from "../components/dash/AppShell";
import KpiCard from "../components/dash/KpiCard";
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
  return { label: "Limite", cls: "bg-rose-500/10 text-rose-600" };
}

/**
 * Tableau de bord — grammaire de la référence « Siohioma » : app dans un cadre,
 * barre latérale sombre, rangée de tuiles dont une carte d'alerte sombre,
 * liste de dossiers avec statuts, barres de suivi et anneau des cultures.
 * Chaque chiffre sort des dossiers de l'utilisateur, ou n'est pas affiché.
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

    // Delta honnête : les trois derniers relevés contre les trois précédents,
    // uniquement quand les deux groupes existent.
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

    const weakest = [...visible]
      .filter((a) => (a.fit_score ?? 0) > 0)
      .sort((a, b) => (a.fit_score ?? 0) - (b.fit_score ?? 0))[0] ?? null;

    return { chronological, scores, totalHa, avgScore, last, delta, weakest };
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
  const recentShown = showAll ? recent : recent.slice(0, 5);

  const completeness = useMemo(() => {
    if (!visible.length) return 0;
    const full = visible.filter((a) => a.ph != null && a.moisture_pct != null && a.soil_type).length;
    return Math.round((full / visible.length) * 100);
  }, [visible]);

  const used = plan?.analysesLast30d ?? rows.length;
  const limit = plan?.limits.analysesPer30d ?? null;
  const quotaPct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  const topCrops = crops.slice(0, 3);

  if (!user) return null;

  const rawDate = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  const firstName = (user.name || user.email.split("@")[0] || "").split(" ")[0];
  const pending = fetching && analyses === null;
  const empty = analyses !== null && rows.length === 0;
  const shownPeriod = PERIODS.find((p) => p.id === period)?.label ?? "";

  return (
    <AppShell plan={plan} email={user.email} name={user.name} onSignOut={() => { signOut(); navigate("/"); }}>
      {/* barre haute */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[24px] font-bold leading-tight tracking-tight sm:text-[27px]">Tableau de bord</h1>
          <p className="mt-0.5 text-[11.5px] text-ink/45">Vos parcelles, vos sols, vos cultures · {dateLabel}</p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          <label className="relative order-2 sm:order-1">
            <span className="sr-only">Période affichée</span>
            <CalendarDays size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/40" />
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as Period)}
              className="h-11 appearance-none sm:h-9 rounded-full bg-card pl-8 pr-7 text-[11.5px] font-semibold text-ink/75 ring-1 ring-ink/8 outline-none focus:ring-gold-400/70"
            >
              {PERIODS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
            <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink/35" />
          </label>

          <div className="relative order-1 min-w-0 flex-1 sm:order-2 sm:flex-none">
            <label htmlFor="dash-search" className="sr-only">Rechercher un dossier</label>
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/35" />
            <input
              id="dash-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Chercher une parcelle"
              className="h-11 w-full sm:h-9 rounded-full bg-card pl-8 pr-3 text-[11.5px] text-ink placeholder-ink/35 ring-1 ring-ink/8 outline-none focus:ring-gold-400/70 sm:w-[180px]"
            />
          </div>

          <button
            onClick={() => setReloadKey((k) => k + 1)}
            aria-label="Rafraîchir les dossiers"
            title="Rafraîchir"
            className="order-3 grid h-11 w-11 shrink-0 sm:h-9 sm:w-9 place-items-center rounded-full bg-card text-ink/50 ring-1 ring-ink/8 transition-colors hover:text-accent"
          >
            <RefreshCw size={14} className={fetching ? "animate-spin" : ""} />
          </button>

          <div className="order-4 hidden items-center gap-2 pl-1 lg:flex">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-ink text-[11px] font-extrabold text-gold-300">
              {(user.name || user.email).slice(0, 2).toUpperCase()}
            </span>
            <div className="max-w-[150px]">
              <p className="truncate text-[12px] font-bold leading-tight">{user.name || firstName}</p>
              <p className="mono truncate text-[9.5px] uppercase tracking-[0.1em] text-ink/40">Connecté</p>
            </div>
          </div>

          <Link
            to="/analyze"
            className="order-5 inline-flex h-11 shrink-0 sm:h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[11.5px] font-bold text-white shadow-[0_12px_24px_-18px_rgba(27,24,19,0.9)] transition-colors hover:bg-ink/90"
          >
            <Plus size={13} className="text-gold-300" /> Nouveau dossier
          </Link>
        </div>
      </header>

      {failed && (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[12px] text-rose-700">
          <p className="font-semibold">Impossible de charger vos dossiers.</p>
          <p className="mt-0.5 text-rose-600/80">{failed}</p>
        </div>
      )}

      {pending && (
        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[148px] animate-pulse rounded-2xl bg-card/70" />
          ))}
          <div className="h-[300px] animate-pulse rounded-2xl bg-card/70 lg:col-span-2" />
          <div className="h-[300px] animate-pulse rounded-2xl bg-card/70" />
        </div>
      )}

      {empty && (
        <div className="mt-4 grid gap-3 xl:grid-cols-[1.55fr_1fr]">
          <section className="relative overflow-hidden rounded-2xl bg-ink p-6 text-white">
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
              <div key={text} className="flex items-center gap-2.5 rounded-xl bg-card p-3 ring-1 ring-ink/8">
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
          {/* rangée de tuiles */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <section className="relative overflow-hidden rounded-2xl bg-[linear-gradient(140deg,#22301b_0%,#1B1813_55%,#2B2A16_100%)] p-4 text-white ring-1 ring-white/10 sm:p-5">
              <svg className="pointer-events-none absolute -right-6 -top-8 h-32 w-32 opacity-[0.16]" viewBox="0 0 120 120" aria-hidden>
                <circle cx="60" cy="60" r="46" fill="none" stroke="#F5C544" strokeWidth="1" />
                <circle cx="60" cy="60" r="26" fill="none" stroke="#F5C544" strokeWidth="1" />
              </svg>
              <div className="relative flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#E2543B]/20 text-[#F2A184]">
                  <AlertTriangle size={15} />
                </span>
                <div>
                  <p className="mono text-[9px] uppercase tracking-[0.18em] text-white/50">Point d’attention</p>
                  <p className="text-[10px] text-white/40">
                    {stats.weakest ? shortDate(stats.weakest.created_at) : dateLabel}
                  </p>
                </div>
              </div>
              {stats.weakest ? (
                <>
                  <p className="relative mt-3 text-[13.5px] font-semibold leading-snug">
                    {stats.weakest.parcel_name ?? "Parcelle"}
                    <span className="mt-1 block text-[21px] font-bold leading-none text-gold-300">
                      {stats.weakest.fit_score ?? 0}/100
                    </span>
                  </p>
                  <p className="relative mt-1.5 truncate text-[11px] text-white/55">
                    {(stats.weakest.recommendation?.crop ?? "Culture non renseignée")} · score le plus bas de la période
                  </p>
                  <Link to="/analyze" className="relative mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-gold-300 hover:underline">
                    Voir ce qui bloque <ArrowUpRight size={11} />
                  </Link>
                </>
              ) : (
                <>
                  <p className="relative mt-3 text-[13.5px] font-semibold leading-snug">Aucun score enregistré</p>
                  <p className="relative mt-1.5 text-[11px] text-white/55">
                    Les dossiers sans relevé de sol n’entrent pas dans les moyennes.
                  </p>
                </>
              )}
            </section>

            <KpiCard
              icon={Layers}
              label="Surface suivie"
              value={num(stats.totalHa).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
              suffix=" ha"
              badge={`${visible.length} dossier${visible.length === 1 ? "" : "s"}`}
              sub={`${shownPeriod} · cumul des parcelles`}
            />

            <KpiCard
              icon={Sprout}
              label="Compatibilité moyenne"
              value={stats.scores.length ? String(stats.avgScore) : "—"}
              suffix={stats.scores.length ? "/100" : ""}
              trend={
                stats.delta === null
                  ? null
                  : { dir: stats.delta >= 0 ? "up" : "down", label: `${stats.delta >= 0 ? "+" : ""}${stats.delta} pts` }
              }
              sub={
                stats.scores.length
                  ? `Sur ${stats.scores.length} score${stats.scores.length === 1 ? "" : "s"} de la période`
                  : "Renseignez un sol pour obtenir un score"
              }
            />
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1.62fr_1fr]">
            {/* colonne principale */}
            <div className="min-w-0 space-y-4">
              <section className="rounded-2xl bg-card p-4 ring-1 ring-ink/[0.07] sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-[17px] font-bold">Dossiers récents</h2>
                    <p className="mt-0.5 text-[11.5px] text-ink/45">Vos parcelles analysées, du plus récent au plus ancien</p>
                  </div>
                  <Link to="/analyze" className="mono flex items-center gap-1 rounded-full bg-ink/[0.05] px-2.5 py-1 text-[9.5px] uppercase tracking-[0.1em] text-ink/55 hover:text-ink">
                    Nouveau <Plus size={10} />
                  </Link>
                </div>

                <ul className="mt-3 divide-y divide-ink/[0.06]">
                  {recentShown.map((row) => {
                    const st = statusOf(row.fit_score);
                    return (
                      <li key={row.id} className="flex items-center gap-3 py-2.5">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold-400/15 text-accent">
                          <Sprout size={15} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-semibold text-ink/85">{row.parcel_name ?? "Parcelle"}</p>
                          <p className="truncate text-[10.5px] text-ink/45">
                            {shortDate(row.created_at)} · {row.recommendation?.crop ?? "culture non renseignée"}
                          </p>
                        </div>
                        <span className="mono hidden text-[11px] font-bold text-ink/60 sm:block">
                          {row.fit_score != null ? `${Math.round(row.fit_score)}/100` : "—"}
                        </span>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                      </li>
                    );
                  })}
                  {!recent.length && (
                    <li className="py-4 text-[12px] text-ink/50">
                      Aucun dossier ne correspond à « {query.trim()} ».{" "}
                      <button onClick={() => setQuery("")} className="font-bold text-accent">Effacer</button>
                    </li>
                  )}
                </ul>

                {recent.length > 5 && (
                  <button
                    onClick={() => setShowAll((v) => !v)}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-ink/[0.04] py-2 text-[11.5px] font-bold text-ink/70 transition-colors hover:bg-ink/[0.07] hover:text-ink"
                  >
                    {showAll ? "Réduire la liste" : `Voir les ${recent.length} dossiers`}
                    <ChevronDown size={12} className={showAll ? "rotate-180 transition-transform" : "transition-transform"} />
                  </button>
                )}
              </section>

              <section className="rounded-2xl bg-card p-4 ring-1 ring-ink/[0.07] sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-[17px] font-bold">Compatibilité et humidité</h2>
                    <p className="mt-0.5 text-[11.5px] text-ink/45">Vos derniers relevés, du plus ancien au plus récent</p>
                  </div>
                  <span className="mono flex items-center gap-1 rounded-full bg-ink/[0.05] px-2.5 py-1 text-[9.5px] uppercase tracking-[0.1em] text-ink/50">
                    {shownPeriod} <ChevronDown size={11} />
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-4 text-[10.5px] font-semibold text-ink/55">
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
              </section>

              <section id="aide" className="rounded-2xl bg-card p-4 ring-1 ring-ink/[0.07] sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="mono text-[9px] uppercase tracking-[0.16em] text-ink/40">Comment lire ce tableau</p>
                  <Link to="/analyze" className="inline-flex items-center gap-1 text-[11px] font-bold text-accent hover:underline">
                    Ajouter un relevé <ArrowUpRight size={11} />
                  </Link>
                </div>
                <p className="mt-1.5 max-w-2xl text-[11.5px] leading-relaxed text-ink/60">
                  Chaque chiffre vient de vos propres dossiers. Un dossier sans relevé de sol n’entre pas dans
                  la moyenne, et une période sans données s’affiche vide plutôt que d’être comblée : aucune
                  donnée n’est inventée.
                </p>
              </section>
            </div>

            {/* rail droit */}
            <div className="min-w-0 space-y-4">
              <section className="rounded-2xl bg-[linear-gradient(160deg,#F3EEDF_0%,#E4EBDC_100%)] p-4 ring-1 ring-ink/[0.06] sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-[17px] font-bold">Répartition des cultures</h2>
                    <p className="mt-0.5 text-[11.5px] text-ink/50">Ce que le moteur recommande chez vous</p>
                  </div>
                  <span className="mono rounded-full bg-white/70 px-2.5 py-1 text-[9.5px] uppercase tracking-[0.1em] text-ink/50">
                    {shownPeriod}
                  </span>
                </div>
                <div className="mt-4">
                  {crops.length ? (
                    <CropDonut rows={crops} size={150} />
                  ) : (
                    <p className="text-[12px] text-ink/50">Aucune culture recommandée pour l’instant.</p>
                  )}
                </div>
                {crops.length === 1 && (
                  <p className="mt-3 rounded-xl bg-white/60 px-3 py-2 text-[10.5px] leading-snug text-ink/50">
                    Une seule culture : la répartition se dessine dès le deuxième dossier.
                  </p>
                )}
              </section>

              <section className="rounded-2xl bg-card p-4 ring-1 ring-ink/[0.07] sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-[17px] font-bold">Ce que vous suivez</h2>
                    <p className="mt-0.5 text-[11.5px] text-ink/45">Comptes réels de vos dossiers</p>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-ink/70">Dossiers complets</span>
                      <span className="mono text-[10px] font-bold text-accent">{completeness} %</span>
                    </div>
                    <span className="mt-1 block h-2 overflow-hidden rounded-full bg-ink/[0.07]">
                      <span className="block h-full rounded-full bg-gold-500" style={{ width: `${Math.max(3, completeness)}%` }} />
                    </span>
                    <p className="mt-1 text-[10px] text-ink/40">pH + humidité + sol renseignés</p>
                  </div>

                  {topCrops.map((c) => (
                    <div key={c.crop}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[11.5px] font-semibold text-ink/70">{c.crop}</span>
                        <span className="mono text-[10px] font-bold text-ink/50">
                          {c.count} · {Math.round((c.count / Math.max(visible.length, 1)) * 100)} %
                        </span>
                      </div>
                      <span className="mt-1 block h-2 overflow-hidden rounded-full bg-ink/[0.07]">
                        <span
                          className="block h-full rounded-full bg-[#9FBE97]"
                          style={{ width: `${Math.max(4, Math.round((c.count / Math.max(visible.length, 1)) * 100))}%` }}
                        />
                      </span>
                    </div>
                  ))}
                  {!topCrops.length && <p className="text-[11.5px] text-ink/45">Aucune culture suivie.</p>}
                </div>

                <div className="mt-4 rounded-xl bg-ink/[0.04] px-3 py-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[10.5px] font-semibold text-ink/55">Forfait du mois</span>
                    <span className="mono text-[10.5px] font-bold text-ink/70">
                      {used} / {limit === null ? "∞" : limit}
                    </span>
                  </div>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-ink/[0.08]">
                    <span
                      className={`block h-full rounded-full ${limit !== null && used > limit ? "bg-rose-500" : "bg-ink/45"}`}
                      style={{ width: `${quotaPct}%` }}
                    />
                  </span>
                </div>
              </section>

              <section className="relative overflow-hidden rounded-2xl bg-[linear-gradient(150deg,#EDE6CF_0%,#DCE7D2_100%)] p-4 ring-1 ring-ink/[0.06] sm:p-5">
                <svg className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 text-gold-500/50" viewBox="0 0 100 100" aria-hidden>
                  <path d="M50 4 61 36 95 38 68 58 77 92 50 71 23 92 32 58 5 38 39 36Z" fill="currentColor" opacity="0.35" />
                </svg>
                <p className="mono relative text-[9px] uppercase tracking-[0.18em] text-ink/45">Aller plus loin</p>
                <h2 className="font-display relative mt-1.5 text-[17px] font-bold leading-snug">
                  {plan && plan.plan !== "free" ? `Forfait ${plan.limits.label} actif` : "Plus de dossiers, même moteur"}
                </h2>
                <p className="relative mt-1 max-w-[240px] text-[11.5px] leading-relaxed text-ink/55">
                  {limit === null
                    ? "Analyses illimitées, historique complet et export des plans culturaux."
                    : `Votre forfait autorise ${limit} analyse${limit === 1 ? "" : "s"} par mois. Pro lève la limite.`}
                </p>
                <Link
                  to="/pricing"
                  className="relative mt-3 inline-flex items-center gap-1 rounded-lg bg-ink px-3 py-2 text-[11.5px] font-bold text-white hover:bg-ink/90"
                >
                  {plan && plan.plan !== "free" ? "Gérer le forfait" : "Passer Pro"} <ArrowUpRight size={12} className="text-gold-300" />
                </Link>
              </section>
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
