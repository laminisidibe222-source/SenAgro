import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  MapPin,
  Loader2,
  Check,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Navigation,
} from 'lucide-react';
import {
  REGIONS,
  SOIL_LABEL,
  SOIL_NOTE,
  estimateSoil,
  measurePhoto,
  regionFor,
  type Place,
  type Region,
  type SoilFeatures,
  type SoilId,
  type SoilReading,
} from '../lib/soilPhoto';

/**
 * "Photo + position → sol, puis culture."
 *
 * The card does three things and says each of them plainly:
 *   1. it measures the photo (colour, contrast, surface),
 *   2. it blends that with the regional prior of where you are,
 *   3. it hands a soil and a moisture estimate to the rest of the form —
 *      which the farmer can correct, because a photo is not a soil test.
 */
export default function SoilPhotoCard({
  onApply,
  currentSoil,
}: {
  onApply: (v: { soil: SoilId; moisture: number; region: string | null }) => void;
  currentSoil: SoilId;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [features, setFeatures] = useState<SoilFeatures | null>(null);
  const [region, setRegion] = useState<Region | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [regionId, setRegionId] = useState('');
  const [reading, setReading] = useState<SoilReading | null>(null);
  const [busy, setBusy] = useState(false);
  const [geo, setGeo] = useState<'idle' | 'asking' | 'ok' | 'denied' | 'unavailable'>('idle');
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const pickRegion = (id: string) => {
    setRegionId(id);
    const r = REGIONS.find((x) => x.id === id) ?? null;
    setRegion(r);
    // a region picked by hand is trusted as is — no distance to compute
    setPlace(r ? { region: r, km: 0, inside: true, reliable: true } : null);
    setReading(features ? estimateSoil(features, r) : null);
    setApplied(false);
  };

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setGeo('unavailable');
      return;
    }
    setGeo('asking');
    // never keep the previous plot on screen while we ask for a new one
    setPlace(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = regionFor(pos.coords.latitude, pos.coords.longitude);
        // outside Senegal, or too far from the centroid: keep the photo only
        const usable = p.reliable ? p.region : null;
        setPlace(p);
        setRegion(usable);
        setRegionId(usable ? p.region.id : '');
        setGeo('ok');
        setReading(features ? estimateSoil(features, usable) : null);
        setApplied(false);
      },
      () => {
        setGeo('denied');
        setRegion(null);
        setRegionId('');
        setReading(features ? estimateSoil(features, null) : null);
      },
      { timeout: 9000, maximumAge: 10_000, enableHighAccuracy: true }
    );
  };

  const handleFile = async (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Choisissez une photo (JPEG, PNG ou HEIC exporté).');
      return;
    }
    if (file.size < 512) {
      setError('Ce fichier est vide ou incomplet — reprenez la photo.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('Photo trop lourde (12 Mo maximum).');
      return;
    }
    setError('');
    setApplied(false);
    setBusy(true);
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(file);
    });
    try {
      const f = await measurePhoto(file);
      setFeatures(f);
      setReading(estimateSoil(f, region));
    } catch {
      setError('Cette photo n’a pas pu être lue. Essayez une autre image.');
      setReading(null);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setPreview(null);
    setFeatures(null);
    setReading(null);
    setApplied(false);
    setError('');
    if (inputRef.current) inputRef.current.value = '';
  };

  const apply = () => {
    if (!reading) return;
    onApply({
      soil: reading.soil,
      moisture: reading.moisture,
      region: place?.reliable ? place.region.name : null,
    });
    setApplied(true);
  };

  const top = reading?.probabilities[0];
  const others = reading?.probabilities.slice(1, 3) ?? [];

  return (
    <section className="mt-6 overflow-hidden rounded-2xl bg-card ring-1 ring-ink/[0.07]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/[0.07] px-5 py-4">
        <div>
          <p className="mono flex items-center gap-2 text-[10px] uppercase tracking-widest text-accent">
            <Sparkles size={13} /> Lire le sol — photo + position
          </p>
          <p className="mt-1 text-[12.5px] text-ink-soft">
            Une photo de la parcelle et votre position suffisent pour estimer le type de sol et l’humidité.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={locate} className="btn-ghost !px-3.5 !py-2 !text-[11.5px]" disabled={geo === 'asking'}>
            {geo === 'asking' ? <Loader2 size={14} className="animate-spin" /> : <Navigation size={14} />}
            {geo === 'ok' ? 'Position trouvée' : geo === 'asking' ? 'Localisation…' : 'Ma position'}
          </button>
          <select
            value={regionId}
            onChange={(e) => pickRegion(e.target.value)}
            className="rounded-full border border-ink/10 bg-white px-3 py-2 text-[11.5px] text-ink outline-none focus:border-gold-400"
            aria-label="Région"
          >
            <option value="">Région…</option>
            {REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-5 p-5 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        {/* photo */}
        <div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`soil-drop ${dragging ? 'is-dragging' : ''} ${preview ? 'has-photo' : ''}`}
            aria-label="Ajouter une photo de la parcelle"
          >
            {preview ? (
              <img src={preview} alt="Aperçu de la parcelle" />
            ) : (
              <span className="soil-drop-empty">
                <Camera size={22} />
                <b>Photographier le sol</b>
                <small>ou déposer une image · JPEG, PNG</small>
              </span>
            )}
            {busy && (
              <span className="soil-drop-busy">
                <Loader2 size={18} className="animate-spin" /> Lecture des pixels…
              </span>
            )}
          </button>

          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />

          <div className="mt-2 flex items-center justify-between gap-2">
            <p data-testid="place-line" className="mono text-[9px] uppercase tracking-widest text-ink/40">
              {place
                ? place.reliable
                  ? <>Position · {place.region.name}{place.km > 5 ? ` · ${place.km.toLocaleString('fr-FR')} km du centre` : ' · centre régional'}</>
                  : <>Position · hors Sénégal ({place.km.toLocaleString('fr-FR')} km) — prior régional ignoré</>
                : 'Position non renseignée'}
            </p>
            {(preview || reading) && (
              <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-[11px] text-ink/50 hover:text-accent">
                <RotateCcw size={12} /> Effacer
              </button>
            )}
          </div>

          {geo === 'denied' && (
            <p className="mt-2 text-[11px] text-ink/50">
              Position refusée — choisissez la région à la main, le résultat reste valable.
            </p>
          )}
          {error && (
            <p className="mt-2 flex items-start gap-1.5 text-[11.5px] text-red-600">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}

          {features && (
            <div className="mt-3 flex items-center gap-1.5" aria-hidden="true">
              {features.swatches.map((c, i) => (
                <span key={`${c}-${i}`} className="h-6 flex-1 rounded-md ring-1 ring-black/10" style={{ background: c }} />
              ))}
            </div>
          )}
        </div>

        {/* reading */}
        <div>
          {!reading ? (
            <div className="flex h-full flex-col justify-center gap-2 text-[12.5px] text-ink-soft">
              <p>
                <b className="text-ink">Ce que la photo donne :</b> la clarté, la saturation, la teinte et la
                rugosité de la surface.
              </p>
              <p>
                <b className="text-ink">Ce qu’elle ne donne pas :</b> le pH. SenAgro ne l’invente pas — il reste
                celui que vous saisissez plus bas.
              </p>
              <p className="text-ink/50">La position ajoute ce que le sol d’une région a l’habitude d’être.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="mono text-[9.5px] uppercase tracking-widest text-ink/45">Sol estimé</p>
                  <h3 className="font-display text-2xl font-bold text-ink">{SOIL_LABEL[reading.soil]}</h3>
                </div>
                <div className="text-right">
                  <p className="font-display text-2xl font-bold text-accent">{Math.round(top?.p ?? reading.confidence)} %</p>
                  <p className="mono text-[9px] uppercase tracking-widest text-ink/45">confiance</p>
                </div>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.08]">
                <i
                  className="block h-full rounded-full"
                  style={{ width: `${top?.p ?? 0}%`, background: 'linear-gradient(90deg,#f5c544,#c98a12)' }}
                />
              </div>

              <p className="mt-3 text-[12.5px] text-ink-soft">{SOIL_NOTE[reading.soil]}</p>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-ink/10 bg-ink/[0.02] px-3 py-2">
                  <p className="mono text-[9px] uppercase tracking-widest text-ink/45">Humidité estimée</p>
                  <b className="text-[15px] text-ink">{reading.moisture} %</b>
                </div>
                <div className="rounded-xl border border-ink/10 bg-ink/[0.02] px-3 py-2">
                  <p className="mono text-[9px] uppercase tracking-widest text-ink/45">Surface</p>
                  <b className="text-[13px] text-ink">
                    {reading.features.texture > 0.55
                      ? 'grossière'
                      : reading.features.texture > 0.3
                        ? 'grumeleuse'
                        : 'lisse'}
                  </b>
                </div>
              </div>

              {others.length > 0 && (
                <p className="mt-3 text-[11.5px] text-ink/55">
                  Autres lectures plausibles :{' '}
                  {others.map((o, i) => (
                    <span key={o.soil}>
                      {i > 0 ? ' · ' : ''}
                      {SOIL_LABEL[o.soil]} {Math.round(o.p)} %
                    </span>
                  ))}
                </p>
              )}

              <ul className="mt-3 space-y-1.5">
                {reading.notes.slice(0, 3).map((n) => (
                  <li key={n} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-ink-soft">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-gold-400" />
                    {n}
                  </li>
                ))}
              </ul>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" onClick={apply} className="btn-gold !px-4 !py-2.5 !text-[12.5px]" disabled={applied}>
                  {applied ? <Check size={15} /> : <MapPin size={15} />}
                  {applied ? 'Appliqué au formulaire' : 'Utiliser ce sol'}
                </button>
                {applied && (
                  <span className="mono text-[9.5px] uppercase tracking-widest text-leaf">
                    sol {SOIL_LABEL[currentSoil].toLowerCase()} · humidité reprise
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
