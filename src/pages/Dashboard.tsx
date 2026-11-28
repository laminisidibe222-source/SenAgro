import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  Droplets,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sprout,
  Wallet,
} from "lucide-react";
import AppShell from "../components/dash/AppShell";
import KpiCard from "../components/dash/KpiCard";
import GroupedBars from "../components/dash/GroupedBars";
import CropDonut from "../components/dash/CropDonut";
import { num, shortDate, type SavedAnalysis } from "../components/dash/types";
import { useAuth } from "../context/AuthContext";
import { apiFetch, getPlanInfo, type PlanInfo } from "../lib/api";

/**
 * Account home from the financial-dashboard reference: floating sidebar, a
 * checkerboard KPI grid, one wide comparison chart and a right rail with the
 * crop split and the parcel scores. Every figure comes from the user's rows.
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

  const stats = useMemo(() => {
    const chronological = [...rows].sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at));
    const scores = chronological.map((a) => a.fit_score ?? 0).filter((n) => n > 0);
    const totalHa = rows.reduce((sum, a) => sum + num(a.hectares), 0);
    const avgScore = scores.length ? Math.round(scores.reduce((s, n) => s + n, 0) / scores.length) : 0;
    const last = chronological.at(-1) ?? null;

    // Honest delta: last three relevés against the three before, only when both exist.
    let delta: number | null = null;
    if (scores.length >= 4) {
      const recent = scores.slice(-3);
      const before = scores.slice(-6, -3);
      if (before.length) {
        delta = Math.round(recent.reduce((s, n) => s + n, 0) / recent.length) - Math.round(before.reduce((s, n) => s + n, 0) / before.length);
      }
    }

    return { chronological, scores, totalHa, avgScore, last, delta };
  }, [rows]);

  const crops = useMemo(() => {
    const map = new Map<string, { count: number; total: number; scored: number }>();
    for (const row of rows) {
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
  }, [rows]);

  const filtered = useMemo(() => {
    if (!query.trim()) return rows;
    const q = query.trim().toLowerCase();
    return rows.filter((a) => `${a.parcel_name ?? ""} ${a.recommendation?.crop ?? ""}`.toLowerCase().includes(q));
  }, [rows, query]);

  const used = plan?.analysesLast30d ?? rows.length;
  const limit = plan?.limits.analysesPer30d ?? null;
  const quotaPct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 100;

  if (!user) return null;

  const today = new Date();
  const rawDate = today.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  const firstName = (user.name || user.email.split("@")[0] || "").split(" ")[0];
  const pending = fetching && analyses === null;
  const empty = analyses !== null && rows.length === 0;
  const parcels = filtered.slice(0, 4);

  return (
    <AppShell plan={plan} email={user.email} name={user.name} onSignOut={() => { signOut(); navigate("/"); }}>
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[24px] font-bold leading-tight tracking-tight sm:text-[27px]">Dossiers de récolte</h1>
          <p className="mt-0.5 text-[12px] text-ink/45">{dateLabel}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <label htmlFor="dash-search" className="sr-only">Rechercher un dossier</label>
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/35" />
            <input
              id="dash-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Chercher une parcelle"
              className="h-9 w-[180px] rounded-full bg-card pl-8 pr-3 text-[11.5px] text-ink placeholder-ink/35 ring-1 ring-ink/8 outline-none focus:ring-gold-400/70"
            />
          </div>
          <button
            onClick={() => setReloadKey((k) => k + 1)}
            aria-label="Rafraîchir"
            className="grid h-9 w-9 place-items-center rounded-full bg-card text-ink/50 ring-1 ring-ink/8 transition-colors hover:text-accent"
          >
            <RefreshCw size={14} className={fetching ? "animate-spin" : ""} />
          </button>
          <div className="hidden items-center gap-2 pl-1 sm:flex">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-ink text-[11px] font-extrabold text-gold-300">
              {(user.name || user.email).slice(0, 2).toUpperCase()}
            </span>
            <div className="max-w-[150px]">
              <p className="truncate text-[12px] font-bold leading-tight">{user.name || firstName}</p>
              <p className="truncate text-[10px] text-ink/45" title={user.email}>{user.email}</p>
            </div>
          </div>
        </div>
      </div>

      {failed && (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[12px] text-rose-700">
          <p className="font-semibold">Impossible de charger vos dossiers.</p>
          <p className="mt-0.5 text-rose-600/80">{failed}</p>
        </div>
      )}

      {pending && (
        <div className="mt-4 grid gap-3 xl:grid-cols-[1.55fr_1fr]">
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-[126px] animate-pulse rounded-2xl bg-card/70" />
            ))}
          </div>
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
              { icon: Wallet, text: "Dossier conservé pour comparer vos saisons" },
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
        <div className="mt-4 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
          {/* centre */}
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <KpiCard
                tone="dark"
                icon={Layers}
                label="Surface suivie"
                value={num(stats.totalHa).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
                suffix=" ha"
                badge={`${rows.length} dossier${rows.length === 1 ? "" : "s"}`}
                sub="Cumul de vos parcelles analysées"
              />
              <KpiCard
                icon={Sprout}
                label="Compatibilité moyenne"
                value={String(stats.avgScore)}
                suffix="/100"
                badge={stats.delta === null ? undefined : `${stats.delta >= 0 ? "+" : ""}${stats.delta} pts`}
                sub={`Sur ${stats.scores.length} score${stats.scores.length === 1 ? "" : "s"} enregistré${stats.scores.length === 1 ? "" : "s"}`}
              />
              <KpiCard
                icon={RefreshCw}
                label="Analyses ce mois"
                value={String(used)}
                suffix={limit === null ? "" : used > limit ? " analyses" : `/${limit}`}
                sub={
                  limit === null
                    ? "Forfait sans limite"
                    : used > limit
                      ? `Quota du forfait : ${limit} analyse${limit === 1 ? "" : "s"} / mois`
                      : `${quotaPct} % du quota utilisé`
                }
              />
              <KpiCard
                tone="dark"
                icon={Droplets}
                label="Dernier relevé"
                value={stats.last?.fit_score != null ? String(stats.last.fit_score) : "—"}
                suffix={stats.last?.fit_score != null ? "/100" : ""}
                badge={stats.last?.recommendation?.crop ?? undefined}
                sub={stats.last ? shortDate(stats.last.created_at) : "Aucun relevé"}
              />
            </div>

            <section className="rounded-2xl bg-card p-4 ring-1 ring-ink/[0.07] sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-[17px] font-bold">Compatibilité et humidité</h2>
                  <p className="mt-0.5 text-[11.5px] text-ink/45">Vos derniers relevés, du plus ancien au plus récent</p>
                </div>
                <span className="mono flex items-center gap-1 rounded-full bg-ink/[0.05] px-2.5 py-1 text-[9.5px] uppercase tracking-[0.1em] text-ink/50">
                  Tous les dossiers <ChevronDown size={11} />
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
                <GroupedBars analyses={filtered.length ? filtered : rows} />
              </div>
            </section>
          </div>

          {/* right rail */}
          <div className="space-y-4">
            <section className="rounded-2xl bg-[linear-gradient(160deg,#F3EEDF_0%,#E4EBDC_100%)] p-4 ring-1 ring-ink/[0.06] sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-[17px] font-bold">Répartition des cultures</h2>
                  <p className="mt-0.5 text-[11.5px] text-ink/50">Ce que le moteur recommande chez vous</p>
                </div>
                <span className="mono rounded-full bg-white/70 px-2.5 py-1 text-[9.5px] uppercase tracking-[0.1em] text-ink/50">
                  Depuis le début
                </span>
              </div>
              <div className="mt-4">
                {crops.length ? (
                  <CropDonut rows={crops} size={150} />
                ) : (
                  <p className="text-[12px] text-ink/50">Aucune culture recommandée pour l’instant.</p>
                )}
              </div>
            </section>

            <section className="rounded-2xl bg-card p-4 ring-1 ring-ink/[0.07] sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-[17px] font-bold">Vos parcelles</h2>
                  <p className="mt-0.5 text-[11.5px] text-ink/45">Score des derniers dossiers</p>
                </div>
                <Link to="/analyze" className="text-[11px] font-bold text-accent hover:underline">
                  Nouvelle
                </Link>
              </div>

              <div className="mt-4 grid grid-cols-[1.1fr_1fr] items-center gap-3">
                <div className="relative h-[118px]">
                  {parcels.map((row, index) => {
                    const score = row.fit_score ?? 0;
                    const clamped = Math.min(100, Math.max(0, score));
                    const size = 40 + Math.round((clamped / 100) * 14);
                    // Bigger bubbles sit lower in the stack so the smaller ones
                    // keep their number readable where the cluster overlaps.
                    const offsets = [
                      { left: 0, top: 30 },
                      { left: 56, top: 2 },
                      { left: 84, top: 56 },
                      { left: 30, top: 64 },
                    ];
                    const o = offsets[index] ?? offsets[0];
                    return (
                      <span
                        key={row.id}
                        className={`absolute grid place-items-center rounded-full text-[10px] font-extrabold ring-2 ring-card ${
                          index % 2 ? "bg-ink text-white" : "bg-gold-400 text-[#241a05]"
                        }`}
                        style={{ left: o.left, top: o.top, width: size, height: size, zIndex: 20 + index }}
                        title={`${row.parcel_name ?? "Parcelle"} · ${score}/100`}
                      >
                        {score || "—"}
                      </span>
                    );
                  })}
                  {!parcels.length && <p className="text-[11.5px] text-ink/40">Aucun dossier.</p>}
                </div>

                <ul className="space-y-2.5">
                  {parcels.slice(0, 4).map((row) => {
                    const score = row.fit_score ?? 0;
                    return (
                      <li key={row.id}>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[11.5px] font-semibold text-ink/80">{row.parcel_name ?? "Parcelle"}</span>
                          <span className="mono text-[9.5px] text-ink/45">{score}</span>
                        </div>
                        <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
                          <span
                            className={`block h-full rounded-full ${score >= 80 ? "bg-leaf" : score >= 60 ? "bg-gold-500" : "bg-ink/35"}`}
                            style={{ width: `${Math.min(100, Math.max(6, score))}%` }}
                          />
                        </span>
                      </li>
                    );
                  })}
                  {!parcels.length && <li className="text-[11px] text-ink/40">Rien à afficher.</li>}
                </ul>
              </div>

              <Link
                to="/analyze"
                className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-ink/[0.04] py-2.5 text-[11.5px] font-bold text-ink/70 transition-colors hover:bg-ink/[0.07] hover:text-ink"
              >
                <Plus size={13} /> Ouvrir un nouveau dossier
              </Link>
            </section>

            <section id="aide" className="rounded-2xl bg-card p-4 ring-1 ring-ink/[0.07]">
              <p className="mono text-[9px] uppercase tracking-[0.16em] text-ink/40">Comment lire ce tableau</p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink/60">
                Chaque chiffre vient de vos propres dossiers. Un dossier sans relevé de sol n’entre pas dans
                la moyenne — aucune donnée n’est inventée.
              </p>
              <Link to="/analyze" className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-accent hover:underline">
                Ajouter un relevé <ArrowUpRight size={11} />
              </Link>
            </section>
          </div>
        </div>
      )}

      {analyses !== null && rows.length > 0 && filtered.length === 0 && (
        <p className="mt-4 rounded-xl bg-card px-4 py-3 text-[12px] text-ink/55 ring-1 ring-ink/[0.06]">
          Aucun dossier ne correspond à « {query.trim()} ». <button onClick={() => setQuery("")} className="font-bold text-accent">Effacer</button>
        </p>
      )}
    </AppShell>
  );
}
