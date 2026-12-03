import { useMemo, useState, useEffect } from "react";
import { Sprout, Leaf, ChevronRight, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";

interface Season {
  label: string;
  yield: number; // indice relatif 0–100
  rain: number;  // mm sur la saison
}

interface Parcel {
  id: string;
  name: string;
  ha: number;
  ph: number;
  health: number;          // 0–100
  crop: [string, string];
  seasons: Season[];
  sustainability: number;  // 0–100
  soil: string;
}

const PARCELS: Parcel[] = [
  {
    id: "A1", name: "Parcelle A1 · Crête Nord", ha: 42, ph: 6.2, health: 87,
    crop: ["Soja", "Arachide"], sustainability: 82, soil: "Limon argileux",
    seasons: [
      { label: "2021", yield: 58, rain: 412 },
      { label: "2022", yield: 56, rain: 398 },
      { label: "2023", yield: 67, rain: 505 },
      { label: "2024", yield: 64, rain: 470 },
      { label: "2025", yield: 78, rain: 560 },
      { label: "2026", yield: 84, rain: 615 },
    ],
  },
  {
    id: "B2", name: "Parcelle B2 · Méandre de la rivière", ha: 28, ph: 5.8, health: 74,
    crop: ["Maïs", "Sorgho"], sustainability: 68, soil: "Limon alluvial",
    seasons: [
      { label: "2021", yield: 52, rain: 380 },
      { label: "2022", yield: 51, rain: 410 },
      { label: "2023", yield: 60, rain: 455 },
      { label: "2024", yield: 57, rain: 430 },
      { label: "2025", yield: 70, rain: 520 },
      { label: "2026", yield: 76, rain: 565 },
    ],
  },
  {
    id: "C3", name: "Parcelle C3 · Ancienne terrasse", ha: 61, ph: 6.9, health: 91,
    crop: ["Maïs", "Sorgho"], sustainability: 90, soil: "Limon profond",
    seasons: [
      { label: "2021", yield: 64, rain: 450 },
      { label: "2022", yield: 66, rain: 470 },
      { label: "2023", yield: 78, rain: 540 },
      { label: "2024", yield: 74, rain: 560 },
      { label: "2025", yield: 85, rain: 600 },
      { label: "2026", yield: 92, rain: 640 },
    ],
  },
  {
    id: "D4", name: "Parcelle D4 · Collines de sable", ha: 35, ph: 5.6, health: 58,
    crop: ["Mil", "Arachide"], sustainability: 74, soil: "Dune sableuse",
    seasons: [
      { label: "2021", yield: 40, rain: 300 },
      { label: "2022", yield: 38, rain: 280 },
      { label: "2023", yield: 48, rain: 340 },
      { label: "2024", yield: 45, rain: 320 },
      { label: "2025", yield: 56, rain: 390 },
      { label: "2026", yield: 62, rain: 430 },
    ],
  },
  {
    id: "E5", name: "Parcelle E5 · Zones humides Est", ha: 24, ph: 6.4, health: 66,
    crop: ["Riz", "Maïs"], sustainability: 61, soil: "Bas-fond argileux",
    seasons: [
      { label: "2021", yield: 49, rain: 620 },
      { label: "2022", yield: 52, rain: 590 },
      { label: "2023", yield: 60, rain: 660 },
      { label: "2024", yield: 57, rain: 640 },
      { label: "2025", yield: 69, rain: 700 },
      { label: "2026", yield: 73, rain: 730 },
    ],
  },
  {
    id: "F6", name: "Parcelle F6 · Plateau sud", ha: 53, ph: 6.6, health: 83,
    crop: ["Arachide", "Maïs"], sustainability: 85, soil: "Latérite rouge",
    seasons: [
      { label: "2021", yield: 60, rain: 420 },
      { label: "2022", yield: 63, rain: 450 },
      { label: "2023", yield: 72, rain: 480 },
      { label: "2024", yield: 68, rain: 520 },
      { label: "2025", yield: 82, rain: 560 },
      { label: "2026", yield: 88, rain: 600 },
    ],
  },
];

/* ── Statistiques réelles calculées sur la série ─────────────────────────── */

const mean = (xs: number[]) => xs.reduce((s, n) => s + n, 0) / Math.max(1, xs.length);

/** Pente par régression linéaire simple, en points d'indice par saison. */
function slope(ys: number[]) {
  const n = ys.length;
  const mx = (n - 1) / 2;
  const my = mean(ys);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - mx) * (ys[i] - my);
    den += (i - mx) ** 2;
  }
  return den ? num / den : 0;
}

/** Coefficient de corrélation pluie → rendement (Pearson). */
function pearson(xs: number[], ys: number[]) {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return 0;
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}

/* ── Géométrie de la courbe ─────────────────────────────────────────────── */

const CW = 320;
const CH = 168;
const PAD = { t: 22, r: 46, b: 26, l: 40 };
const IW = CW - PAD.l - PAD.r;
const IH = CH - PAD.t - PAD.b;

const xOf = (i: number, n: number) => PAD.l + (n > 1 ? (i / (n - 1)) * IW : IW / 2);
const yOf = (v: number) => PAD.t + IH - (Math.max(0, Math.min(100, v)) / 100) * IH;

/** Courbe lissée (Catmull-Rom → Bézier cubique), pas une suite de segments. */
function smoothPath(pts: { x: number; y: number }[]) {
  if (pts.length < 2) return "";
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

export default function LandIntel() {
  const [selected, setSelected] = useState<Parcel>(PARCELS[0]);
  const [animatedHealth, setAnimatedHealth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    setAnimatedHealth(0);
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 900);
      const eased = 1 - Math.pow(1 - p, 3);
      setAnimatedHealth(Math.round(selected.health * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [selected]);

  const stats = useMemo(() => {
    const ys = selected.seasons.map((s) => s.yield);
    const rains = selected.seasons.map((s) => s.rain);
    const m = mean(ys);
    const sd = Math.sqrt(mean(ys.map((y) => (y - m) ** 2)));
    const k = slope(ys);
    const r = pearson(rains, ys);
    const last = ys.at(-1)!;
    const first = ys[0];
    return {
      mean: Math.round(m),
      sd: +sd.toFixed(1),
      slope: +k.toFixed(1),
      r: +r.toFixed(2),
      r2: Math.round(r * r * 100),
      gain: last - first,
      last,
      rainMean: Math.round(mean(rains)),
      rainLast: rains.at(-1)!,
    };
  }, [selected]);

  const points = useMemo(
    () => selected.seasons.map((s, i) => ({ x: xOf(i, selected.seasons.length), y: yOf(s.yield) })),
    [selected],
  );
  const line = useMemo(() => smoothPath(points), [points]);
  const area = points.length
    ? `${line} L${points.at(-1)!.x.toFixed(1)},${(PAD.t + IH).toFixed(1)} L${points[0].x.toFixed(1)},${(PAD.t + IH).toFixed(1)} Z`
    : "";

  // Géométrie de la jauge radiale
  const R = 44;
  const C = 2 * Math.PI * R;
  const gaugeOffset = C - (animatedHealth / 100) * C;
  const rainMax = Math.max(...selected.seasons.map((s) => s.rain)) * 1.25;

  return (
    <section id="land" className="relative overflow-hidden bg-page py-24 lg:py-28">
      <div className="pointer-events-none absolute -left-40 top-1/3 h-96 w-96 rounded-full bg-gold-400/[0.05] blur-3xl" />
      <div className="pointer-events-none absolute -right-40 bottom-0 h-96 w-96 rounded-full bg-leaf/[0.04] blur-3xl" />

      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mb-12 max-w-2xl">
          <p className="mono mb-4 text-[10px] uppercase tracking-[0.3em] text-accent">Intelligence foncière · démonstration</p>
          <h2 className="font-display text-3xl font-bold text-ink sm:text-5xl">
            Cliquez sur une parcelle. <span className="text-gradient-gold">Lisez son avenir.</span>
            <span className="mt-4 block max-w-lg font-sans text-sm font-normal leading-relaxed text-ink/60">
              Jeu de démonstration, pas des données réelles : les parcelles ci-dessous illustrent la lecture
              que SenAgro fait de vos propres relevés.
            </span>
          </h2>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          {/* ── Carte topographique SVG ── */}
          <div className="relative overflow-hidden rounded-3xl border border-ink/10 bg-[#171b13]">
            <svg viewBox="0 0 560 480" className="h-full w-full" role="application" aria-label="Carte des parcelles du Delta Verde">
              <defs>
                <linearGradient id="terr" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#1f2b18" />
                  <stop offset="55%" stopColor="#262a1a" />
                  <stop offset="100%" stopColor="#241f14" />
                </linearGradient>
                <radialGradient id="river" cx="38%" cy="55%" r="45%">
                  <stop offset="0%" stopColor="#1d3a4a" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#1d3a4a" stopOpacity="0" />
                </radialGradient>
              </defs>

              <rect width="560" height="480" fill="url(#terr)" />
              <rect width="560" height="480" fill="url(#river)" />
              {[100, 160, 220, 280, 340, 400].map((y) => (
                <path key={y} d={`M0 ${y} Q 140 ${y - 34} 280 ${y} T 560 ${y - 16}`} stroke="#f5f0e6" strokeOpacity="0.07" strokeWidth="1.4" fill="none" strokeDasharray="6 9" />
              ))}
              <path d="M40 -20 C 120 90, 80 210, 170 300 S 300 430, 380 500" stroke="#2e596e" strokeWidth="34" strokeLinecap="round" fill="none" strokeOpacity="0.75" />
              <path d="M40 -20 C 120 90, 80 210, 170 300 S 300 430, 380 500" stroke="#7ba9bd" strokeWidth="2" strokeLinecap="round" fill="none" strokeOpacity="0.5" strokeDasharray="4 14" />

              {[
                { id: "A1", pts: "120,60 260,45 300,150 160,175" },
                { id: "B2", pts: "290,55 430,70 415,180 315,165" },
                { id: "C3", pts: "80,190 235,180 255,330 95,330" },
                { id: "D4", pts: "255,190 400,200 380,340 265,330" },
                { id: "E5", pts: "110,345 265,345 285,455 95,455" },
                { id: "F6", pts: "285,350 420,355 445,450 305,455" },
              ].map((p) => {
                const active = selected.id === p.id;
                return (
                  <g key={p.id} onClick={() => setSelected(PARCELS.find((q) => q.id === p.id)!)} style={{ cursor: "pointer" }}>
                    <polygon
                      points={p.pts}
                      fill={active ? "rgba(245,197,68,0.32)" : "rgba(123,224,139,0.07)"}
                      stroke={active ? "#f5c544" : "#7be08b"}
                      strokeWidth={active ? 2.5 : 1.2}
                      strokeOpacity={active ? 1 : 0.55}
                      strokeDasharray={active ? "none" : "5 6"}
                      style={{ transition: "fill .35s ease, stroke .35s ease" }}
                    />
                  </g>
                );
              })}
              {[
                { id: "A1", x: 195, y: 115 }, { id: "B2", x: 360, y: 118 }, { id: "C3", x: 165, y: 258 },
                { id: "D4", x: 330, y: 265 }, { id: "E5", x: 190, y: 405 }, { id: "F6", x: 365, y: 405 },
              ].map((l) => (
                <text key={l.id} x={l.x} y={l.y} textAnchor="middle" fontSize="15" fontWeight="700"
                  fill={selected.id === l.id ? "#f5c544" : "#a8b8a0"} className="pointer-events-none"
                  fontFamily="'JetBrains Mono', monospace">
                  {l.id}
                </text>
              ))}
              <text x="520" y="46" textAnchor="middle" fill="#f5f0e6" opacity="0.6" fontSize="14" fontWeight="700">N ↑</text>
              <line x1="470" y1="62" x2="540" y2="62" stroke="#f5f0e6" strokeOpacity="0.6" strokeWidth="2" />
              <text x="505" y="78" textAnchor="middle" fill="#f5f0e6" opacity="0.5" fontSize="9" fontFamily="'JetBrains Mono'">1 KM</text>
            </svg>
            <div className="absolute bottom-3 left-4 mono text-[10px] uppercase tracking-widest text-ink/40">
              Delta Verde · 12 zones agro · En direct
            </div>
          </div>

          {/* ── Panneau de données flottant ── */}
          <div className="flex flex-col gap-4 rounded-3xl border border-ink/10 bg-card/95 p-6 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-4 border-b border-ink/10 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-ink">{selected.name}</h3>
                <p className="mono mt-1 text-[10px] uppercase tracking-widest text-ink/45">{selected.ha} ha · {selected.soil} · pH {selected.ph}</p>
              </div>
              <Link to="/analyze" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-gold-400/30 text-accent transition-all hover:scale-110" aria-label="Analyser cette parcelle">
                <ChevronRight size={20} />
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <div className="relative">
                <svg width="120" height="120" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r={R} stroke="#2a2e21" strokeWidth="11" fill="none" />
                  <circle
                    cx="60" cy="60" r={R} stroke="#f5c544" strokeWidth="11" fill="none" strokeLinecap="round"
                    strokeDasharray={C} strokeDashoffset={gaugeOffset}
                    transform="rotate(-90 60 60)" style={{ transition: "stroke-dashoffset .12s linear" }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-3xl font-bold text-ink">{animatedHealth}</span>
                  <span className="mono text-[8px] uppercase tracking-widest text-accent">Santé</span>
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="mono text-[9px] uppercase tracking-widest text-ink/45">Recommandé</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {selected.crop.map((c, i) => (
                    <span key={c} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${i === 0 ? "bg-gold-400 text-[#241a05]" : "border border-leaf/35 text-leaf"}`}>
                      <Sprout size={12} /> {c}
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <Leaf size={15} className="text-leaf" fill="#7be08b" fillOpacity={selected.sustainability / 100} />
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand">
                    <div className="h-full rounded-full bg-leaf transition-all duration-700" style={{ width: `${selected.sustainability}%` }} />
                  </div>
                  <span className="mono text-[10px] text-ink/55">{selected.sustainability}%</span>
                </div>
              </div>
            </div>

            <div className="mt-1 border-t border-ink/10 pt-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="mono text-[9px] uppercase tracking-widest text-ink/45">Rendement &amp; pluie · 6 saisons</p>
                <span className={`mono flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${stats.gain >= 0 ? "bg-leaf/12 text-leaf" : "bg-rose-500/10 text-rose-600"}`}>
                  <TrendingUp size={11} className={stats.gain >= 0 ? "" : "rotate-180"} />
                  {stats.gain >= 0 ? "+" : ""}{stats.gain} pts
                </span>
              </div>

              <div className="mt-2 flex items-center gap-3 text-[9.5px] font-semibold text-ink/50">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-3 rounded-full bg-gold-400" /> Rendement <span className="mono text-ink/35">/100</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-1.5 rounded-sm bg-[#9FBE97]" /> Pluie <span className="mono text-ink/35">mm</span>
                </span>
              </div>

              <svg
                viewBox={`0 0 ${CW} ${CH}`}
                className="mt-1 w-full overflow-visible"
                role="img"
                aria-label={`Rendement et pluie de ${selected.name} sur six saisons`}
                onMouseLeave={() => setHover(null)}
              >
                <defs>
                  <linearGradient id="goldFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f5c544" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#f5c544" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* Grille + axe gauche (indice de rendement) */}
                {[0, 25, 50, 75, 100].map((t) => (
                  <g key={t}>
                    <line x1={PAD.l} x2={PAD.l + IW} y1={yOf(t)} y2={yOf(t)} stroke="rgba(27,24,19,0.12)" strokeWidth={1} strokeDasharray="2 5" />
                    <text x={PAD.l - 5} y={yOf(t) + 3} textAnchor="end" fontSize={8} fill="rgba(27,24,19,0.42)" fontFamily="'JetBrains Mono', monospace">{t}</text>
                  </g>
                ))}

                {/* Axe droit (pluie, mm) */}
                <text x={PAD.l - 4} y={PAD.t - 8} textAnchor="end" fontSize={7.5} fill="rgba(27,24,19,0.35)" fontFamily="'JetBrains Mono', monospace">INDICE</text>
                <text x={PAD.l + IW + 5} y={PAD.t - 8} fontSize={7.5} fill="rgba(76,158,3,0.6)" fontFamily="'JetBrains Mono', monospace">PLUIE MM</text>
                {[0.5, 1].map((f) => (
                  <text key={f} x={PAD.l + IW + 5} y={yOf(f * 100) + 3} fontSize={8} fill="rgba(76,158,3,0.55)" fontFamily="'JetBrains Mono', monospace">
                    {Math.round(f * rainMax)}
                  </text>
                ))}

                {/* Barres de pluie, derrière la courbe */}
                {selected.seasons.map((s, i) => {
                  const h = (s.rain / rainMax) * IH;
                  const bw = Math.min(13, IW / selected.seasons.length / 2.6);
                  return (
                    <rect
                      key={`r-${s.label}`}
                      x={xOf(i, selected.seasons.length) - bw / 2}
                      y={PAD.t + IH - h}
                      width={bw}
                      height={Math.max(2, h)}
                      rx={2}
                      fill="#9FBE97"
                      fillOpacity={hover === null || hover === i ? 0.42 : 0.22}
                      style={{ transition: "fill-opacity .2s ease" }}
                    />
                  );
                })}

                {/* Moyenne de la période */}
                <line
                  x1={PAD.l} x2={PAD.l + IW}
                  y1={yOf(stats.mean)} y2={yOf(stats.mean)}
                  stroke="#c8451b" strokeOpacity={0.35} strokeWidth={1} strokeDasharray="4 4"
                />
                <text x={PAD.l + 2} y={yOf(stats.mean) - 4} textAnchor="start" fontSize={8} fill="rgba(200,69,27,0.7)" fontFamily="'JetBrains Mono', monospace">
                  moy. {stats.mean}
                </text>

                {/* Aire + courbe lissée */}
                <path d={area} fill="url(#goldFill)" />
                <path d={line} fill="none" stroke="#c89211" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />

                {/* Points + zones de survol */}
                {selected.seasons.map((s, i) => {
                  const x = xOf(i, selected.seasons.length);
                  const y = yOf(s.yield);
                  const active = hover === i;
                  return (
                    <g key={`p-${s.label}`} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={-1}>
                      <rect x={x - IW / selected.seasons.length / 2} y={PAD.t} width={IW / selected.seasons.length} height={IH} fill="transparent" />
                      {active && <line x1={x} x2={x} y1={PAD.t} y2={PAD.t + IH} stroke="rgba(27,24,19,0.18)" strokeWidth={1} />}
                      <circle cx={x} cy={y} r={active ? 4.6 : 3} fill={active ? "#f5c544" : "#faf8f2"} stroke="#c89211" strokeWidth={1.8} style={{ transition: "r .15s ease" }} />
                      <text x={x} y={CH - 8} textAnchor="middle" fontSize={8} fontFamily="'JetBrains Mono', monospace" fill={active ? "rgba(27,24,19,0.75)" : "rgba(27,24,19,0.45)"}>
                        {s.label}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Lecture chiffrée : la saison survolée, sinon la dernière */}
              {(() => {
                const i = hover ?? selected.seasons.length - 1;
                const s = selected.seasons[i];
                const prev = selected.seasons[i - 1];
                const dy = prev ? s.yield - prev.yield : null;
                return (
                  <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-ink/[0.04] px-2.5 py-1.5">
                    <span className="mono text-[10px] font-bold uppercase tracking-[0.12em] text-ink/60">Saison {s.label}</span>
                    <span className="mono text-[10px] text-ink/60">
                      rendement <span className="font-bold text-ink">{s.yield}</span>
                      {dy !== null && (
                        <span className={dy >= 0 ? " text-leaf" : " text-rose-600"}> {dy >= 0 ? "+" : ""}{dy}</span>
                      )}
                      {" · "}pluie <span className="font-bold text-ink">{s.rain}</span> mm
                    </span>
                  </div>
                );
              })()}
            </div>

            {/* Lecture analytique de la série */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { k: "Pente", v: `${stats.slope >= 0 ? "+" : ""}${stats.slope.toFixed(1)}`, u: "pts/saison" },
                { k: "Moyenne", v: `${stats.mean}`, u: `écart-type ± ${stats.sd}` },
                { k: "Pluie → rendement", v: `R² ${stats.r2} %`, u: `r ${stats.r.toFixed(2)}` },
              ].map((s) => (
                <div key={s.k} className="rounded-xl border border-ink/10 bg-page/70 px-2.5 py-2">
                  <p className="mono text-[8px] uppercase leading-tight tracking-[0.14em] text-ink/55">{s.k}</p>
                  <p className="font-display mt-0.5 text-[15px] font-bold leading-none text-ink">{s.v}</p>
                  <p className="mono mt-0.5 text-[9px] text-ink/60">{s.u}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
