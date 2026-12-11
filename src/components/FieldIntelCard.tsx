import { useRef, useState } from 'react';
import {
  Navigation,
  Loader2,
  Satellite,
  Droplets,
  Thermometer,
  AlertTriangle,
  Check,
  RefreshCw,
  MapPin,
  CloudRain,
  Sun,
  Sprout,
} from 'lucide-react';
import {
  getFieldIntel,
  satelliteTiles,
  soilIdFromShares,
  fmt,
  type FieldIntel,
} from '../lib/fieldIntel';
import { SOIL_LABEL, REGIONS, type SoilId } from '../lib/soilPhoto';

/**
 * "Ma position → ma parcelle." The farmer taps one button. SenAgro reads the
 * soil (SoilGrids 2.0) and the agro-climate (Open-Meteo / ERA5) for exactly that
 * point and shows the plot on real satellite imagery. Nothing is asked that the
 * sources can answer, and a missing figure is written as "—", never invented.
 */
export default function FieldIntelCard({
  onApply,
}: {
  onApply: (v: {
    /** null when the measured texture is too ambiguous to pick a bucket */
    soil: SoilId | null;
    ph: number | null;
    moisture: number | null;
    region: string | null;
    lat: number;
    lon: number;
    texture: string | null;
    /** the raw reading, so the page can show rain / dry spell / sources */
    intel: FieldIntel;
  }) => void;
}) {
  const [phase, setPhase] = useState<'idle' | 'asking' | 'loading' | 'ready' | 'error'>('idle');
  const [intel, setIntel] = useState<FieldIntel | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [regionId, setRegionId] = useState('');
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(false);
  const reqId = useRef(0);

  const applyIntel = (data: FieldIntel, lat: number, lon: number) => {
    // Never default the soil type: if the measured texture cannot pick a
    // bucket, the caller receives null and must ask for a photo or a test.
    const soil = soilIdFromShares(data.soil?.shares ?? null);
    onApply({
      soil,
      ph: data.soil?.phh2o ?? null,
      moisture: data.climate?.moisturePct ?? null,
      region: null,
      lat,
      lon,
      texture: data.soil?.texture ?? null,
      intel: data,
    });
    setApplied(true);
  };

  const settle = (data: FieldIntel | null, message: string | null, lat: number, lon: number, id: number) => {
    if (id !== reqId.current) return;
    if (!data) {
      setPhase('error');
      setError(message ?? "La lecture satellite n'a pas abouti. Réessayez.");
      return;
    }
    setIntel(data);
    setCoords({ lat, lon });
    setPhase('ready');
    setApplied(false);
    applyIntel(data, lat, lon);
  };

  const load = (lat: number, lon: number) => {
    const id = ++reqId.current;
    setPhase('loading');
    setError('');
    getFieldIntel(lat, lon).then(({ data, error: err }) => {
      settle(data, err, lat, lon, id);
    });
  };

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setPhase('error');
      setError("Votre navigateur ne partage pas la position. Choisissez votre ville ci-dessous.");
      return;
    }
    setPhase('asking');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setCoords({ lat: latitude, lon: longitude });
        load(latitude, longitude);
      },
      (err) => {
        setPhase('error');
        setError(
          err.code === err.PERMISSION_DENIED
            ? 'Position refusée. Choisissez votre ville ci-dessous — la lecture sera faite au centre du département.'
            : "La position n'a pas pu être obtenue. Réessayez ou choisissez votre ville."
        );
      },
      { timeout: 12000, maximumAge: 30_000, enableHighAccuracy: true }
    );
  };

  const pickRegion = (id: string) => {
    setRegionId(id);
    const r = REGIONS.find((x) => x.id === id);
    if (!r) return;
    setCoords({ lat: r.lat, lon: r.lon });
    load(r.lat, r.lon);
  };

  const reapply = () => {
    if (intel && coords) {
      applyIntel(intel, coords.lat, coords.lon);
    }
  };

  /* If the user leaves the tab and comes back, the last result stays visible —
   * nothing restarts on its own, and the cached read is instant (6 h). */

  const tiles = coords ? satelliteTiles(coords.lat, coords.lon) : null;
  const soil = intel?.soil ?? null;
  const climate = intel?.climate ?? null;
  const shares = soil?.shares ?? null;
  const soilId = shares ? soilIdFromShares(shares) : null;

  return (
    <section className="mt-6 overflow-hidden rounded-2xl bg-card ring-1 ring-ink/[0.07]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/[0.07] px-5 py-4">
        <div>
          <p className="mono flex items-center gap-2 text-[10px] uppercase tracking-widest text-accent">
            <Satellite size={13} /> Lecture satellite de la parcelle
          </p>
          <p className="mt-1 text-[12.5px] text-ink-soft">
            Activez votre position : SenAgro lit le sol et le climat du lieu, sans rien vous demander de technique.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={locate}
            disabled={phase === 'asking' || phase === 'loading'}
            className="btn-gold !bg-gold-400 !bg-none !px-3.5 !py-2 !text-[11.5px] !text-[#241a05] disabled:opacity-60"
          >
            {phase === 'asking' || phase === 'loading' ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Navigation size={14} />
            )}
            {phase === 'asking' ? 'Localisation…' : phase === 'loading' ? 'Lecture en cours…' : 'Activer ma position'}
          </button>
          <select
            value={regionId}
            onChange={(e) => pickRegion(e.target.value)}
            className="rounded-full border border-ink/10 bg-white px-3 py-2 text-[11.5px] text-ink outline-none focus:border-gold-400"
            aria-label="Choisir une ville"
          >
            <option value="">ou choisir ma ville…</option>
            {REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-5 p-5 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        {/* Satellite view */}
        <div>
          <div className="relative h-[220px] overflow-hidden rounded-2xl bg-ink/10 ring-1 ring-black/10">
            {tiles ? (
              <>
                <div
                  className="absolute"
                  style={{
                    width: tiles.width,
                    height: tiles.width,
                    left: `calc(50% - ${tiles.px}px)`,
                    top: `calc(50% - ${tiles.py}px)`,
                  }}
                >
                  {tiles.tiles.map((t) => (
                    <img
                      key={t.url}
                      src={t.url}
                      alt=""
                      loading="lazy"
                      width={256}
                      height={256}
                      className="absolute select-none"
                      style={{ left: t.left, top: t.top }}
                      draggable={false}
                    />
                  ))}
                </div>
                <span
                  className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
                  aria-hidden="true"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-gold-400/90 shadow-[0_0_0_3px_rgba(245,197,68,0.35)]">
                    <MapPin size={14} className="text-[#241a05]" />
                  </span>
                </span>
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                <Satellite size={26} className="text-ink/25" />
                <p className="text-[12px] text-ink/45">
                  La vue satellite s’affiche ici dès que la position est connue.
                </p>
              </div>
            )}
            <span className="mono absolute bottom-1.5 right-2 z-10 rounded bg-black/45 px-1.5 py-0.5 text-[8px] uppercase tracking-widest text-white/80">
              Esri World Imagery
            </span>
            {phase === 'loading' && (
              <span className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-white/70 backdrop-blur-[1px]">
                <Loader2 size={20} className="animate-spin text-accent" />
                <span className="mono text-[9px] uppercase tracking-widest text-ink/60">
                  Sol · climat · humidité
                </span>
              </span>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="mono text-[9px] uppercase tracking-widest text-ink/40">
              {coords
                ? `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`
                : 'Position non renseignée'}
            </p>
            {intel?.cached && (
              <span className="mono rounded-full bg-leaf/10 px-2 py-0.5 text-[8px] uppercase tracking-widest text-leaf">
                lecture en cache
              </span>
            )}
          </div>

          {phase === 'error' && error && (
            <p className="mt-2 flex items-start gap-1.5 text-[11.5px] text-red-600">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}
        </div>

        {/* Reading */}
        <div>
          {!intel ? (
            <div className="flex h-full flex-col justify-center gap-2 text-[12.5px] text-ink-soft">
              <p>
                <b className="text-ink">Ce que vous n’avez pas à savoir :</b> le type de sol, le pH, la pluviométrie, la
                sécheresse en cours.
              </p>
              <p>
                <b className="text-ink">Ce que SenAgro lit pour vous :</b> la texture du sol à 250 m (ISRIC SoilGrids),
                la pluie des 90 derniers jours et l’humidité du sol (Open-Meteo / ERA5).
              </p>
              <p className="text-ink/50">
                Il faut une position. Une ville suffit — le centre du département est utilisé.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="mono text-[9.5px] uppercase tracking-widest text-ink/45">Sol détecté</p>
                  <h3 className="font-display text-2xl font-bold leading-tight text-ink">
                    {soil?.texture ?? 'Données indisponibles'}
                  </h3>
                  <p className="mt-0.5 text-[11.5px] text-ink/55">
                    {soilId
                      ? `Bucket SenAgro : ${SOIL_LABEL[soilId].toLowerCase()}`
                      : 'Texture trop proche de plusieurs types pour trancher.'}
                  </p>
                  {intel?.sampleOffsetM ? (
                    <p className="mono mt-1 inline-flex items-center gap-1 rounded-full bg-gold-400/15 px-2 py-0.5 text-[8.5px] uppercase tracking-widest text-accent">
                      <Satellite size={9} /> lecture à ~{intel.sampleOffsetM} m du point (trou SoilGrids)
                    </p>
                  ) : null}
                </div>
                {climate?.moisturePct != null && (
                  <div className="text-right">
                    <p className="font-display text-2xl font-bold text-accent">{Math.round(climate.moisturePct)} %</p>
                    <p className="mono text-[9px] uppercase tracking-widest text-ink/45">humidité 0–7 cm</p>
                  </div>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                {[
                  { label: 'Sable', v: soil?.sandPct, unit: ' %' },
                  { label: 'Limon', v: soil?.siltPct, unit: ' %' },
                  { label: 'Argile', v: soil?.clayPct, unit: ' %' },
                ].map((b) => (
                  <div key={b.label} className="rounded-xl border border-ink/10 bg-ink/[0.02] px-3 py-2">
                    <p className="mono text-[9px] uppercase tracking-widest text-ink/45">{b.label}</p>
                    <b className="text-[14px] text-ink">{fmt(b.v, b.unit, 1)}</b>
                  </div>
                ))}
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-ink/10 bg-ink/[0.02] px-3 py-2">
                  <p className="mono flex items-center gap-1 text-[9px] uppercase tracking-widest text-ink/45">
                    <Thermometer size={10} /> pH du sol
                  </p>
                  <b className="text-[14px] text-ink">{fmt(soil?.phh2o, '', 1)}</b>
                </div>
                <div className="rounded-xl border border-ink/10 bg-ink/[0.02] px-3 py-2">
                  <p className="mono flex items-center gap-1 text-[9px] uppercase tracking-widest text-ink/45">
                    <Sprout size={10} /> Carbone organique
                  </p>
                  <b className="text-[14px] text-ink">{fmt(soil?.organicCarbonPct, ' %', 2)}</b>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-ink/10 bg-white px-3 py-2">
                  <p className="mono flex items-center gap-1 text-[9px] uppercase tracking-widest text-ink/45">
                    <CloudRain size={10} /> Pluie 90 j
                  </p>
                  <b className="text-[13.5px] text-ink">{fmt(climate?.rain90, ' mm', 0)}</b>
                </div>
                <div className="rounded-xl border border-ink/10 bg-white px-3 py-2">
                  <p className="mono flex items-center gap-1 text-[9px] uppercase tracking-widest text-ink/45">
                    <Sun size={10} /> Prévision 7 j
                  </p>
                  <b className="text-[13.5px] text-ink">{fmt(climate?.forecast7, ' mm', 0)}</b>
                </div>
                <div className="rounded-xl border border-ink/10 bg-white px-3 py-2">
                  <p className="mono flex items-center gap-1 text-[9px] uppercase tracking-widest text-ink/45">
                    <Droplets size={10} /> Jours secs
                  </p>
                  <b className="text-[13.5px] text-ink">{fmt(climate?.drySpell, '', 0)}</b>
                </div>
              </div>

              {shares && (
                <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full" aria-hidden="true">
                  {(['sandy', 'loam', 'clay', 'silt'] as SoilId[]).map((k, i) => (
                    <i
                      key={k}
                      className="block h-full"
                      style={{
                        width: `${Math.round((shares[k] ?? 0) * 100)}%`,
                        background: ['#F5C544', '#C9A227', '#8A5A2B', '#7FA37A'][i],
                      }}
                    />
                  ))}
                </div>
              )}

              {climate?.advice?.length ? (
                <ul className="mt-3 space-y-1.5">
                  {climate.advice.slice(0, 3).map((n) => (
                    <li key={n} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-ink-soft">
                      <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-gold-400" />
                      {n}
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={reapply}
                  disabled={applied}
                  className="btn-gold !px-4 !py-2.5 !text-[12.5px]"
                >
                  {applied ? <Check size={15} /> : <Check size={15} />}
                  {applied ? 'Sol et climat appliqués' : 'Utiliser cette lecture'}
                </button>
                <button
                  type="button"
                  onClick={locate}
                  className="btn-ghost !px-3 !py-2 !text-[11.5px]"
                  aria-label="Relire la parcelle"
                >
                  <RefreshCw size={13} /> Relire
                </button>
              </div>

              <p className="mono mt-3 text-[8.5px] leading-relaxed text-ink/35">
                Sources : ISRIC SoilGrids 2.0 (250 m) · Open-Meteo ERA5 (~9 km) · Esri World Imagery. Une valeur absente
                reste « — » ; aucun chiffre n’est inventé.
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
