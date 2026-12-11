import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Sprout,
  ArrowLeft,
  ArrowRight,
  ArrowLeft as ChevronLeft,
  CheckCircle2,
  Coins,
  MapPin,
  Target,
  Lock,
  Camera,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Satellite,
  ChevronDown,
  Check,
} from "lucide-react";
import AppShell from "../components/dash/AppShell";
import FieldIntelCard from "../components/FieldIntelCard";
import { recommend, type RecommendationResult } from "../lib/recommend";
import { useAuth } from "../context/AuthContext";
import { apiFetch, getPlanInfo, type PlanInfo } from "../lib/api";
import { SOIL_LABEL, estimateSoil, measurePhoto, type SoilId, type SoilReading } from "../lib/soilPhoto";
import { fmt, type FieldIntel } from "../lib/fieldIntel";

type Step = 1 | 2 | 3;

const GOALS = [
  { id: "max_yield", label: "Rendement maximal", icon: Target },
  { id: "cash", label: "Meilleur prix / ha", icon: Coins },
  { id: "sustainability", label: "Santé du sol d'abord", icon: Sprout },
];

const STEPS: { n: Step; label: string }[] = [
  { n: 1, label: "Photo" },
  { n: 2, label: "Position" },
  { n: 3, label: "Recommandation" },
];

/* ── The three-step ribbon ─────────────────────────────────────────────── */

function StepBar({ step }: { step: Step }) {
  return (
    <ol className="mt-5 flex items-stretch gap-1.5" aria-label="Progression de l'analyse">
      {STEPS.map((s) => {
        const done = step > s.n;
        const active = step === s.n;
        return (
          <li key={s.n} className="flex-1">
            <div
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 ${
                active
                  ? "border-gold-400/60 bg-gold-400/10"
                  : done
                    ? "border-leaf/25 bg-leaf/[0.06]"
                    : "border-ink/10 bg-ink/[0.02]"
              }`}
            >
              <span
                className={`mono grid h-5 w-5 shrink-0 place-items-center rounded-full text-[9px] font-bold ${
                  done
                    ? "bg-leaf text-white"
                    : active
                      ? "bg-gold-400 text-[#241a05]"
                      : "bg-ink/10 text-ink/45"
                }`}
              >
                {done ? <Check size={11} /> : s.n}
              </span>
              <span
                className={`truncate text-[10px] font-semibold uppercase tracking-wider ${
                  active ? "text-accent" : done ? "text-leaf" : "text-ink/40"
                }`}
              >
                {s.label}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* ── Step 1 — photo (optional) ─────────────────────────────────────────── */

function PhotoConfirm({
  reading,
  onChange,
}: {
  reading: SoilReading | null;
  onChange: (r: SoilReading | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview]
  );

  const handle = async (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choisissez une photo (JPEG, PNG).");
      return;
    }
    if (file.size < 512) {
      setError("Ce fichier est vide ou incomplet.");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError("Photo trop lourde (12 Mo maximum).");
      return;
    }
    setError("");
    setBusy(true);
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(file);
    });
    try {
      const features = await measurePhoto(file);
      // The photo stands on its own: no regional prior is added here.
      onChange(estimateSoil(features, null));
    } catch {
      setError("Cette photo n’a pas pu être lue. Essayez une autre image.");
      onChange(null);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setPreview(null);
    onChange(null);
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <section className="mt-4 overflow-hidden rounded-2xl bg-card ring-1 ring-ink/[0.07]">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`soil-drop !aspect-auto !h-[160px] ${dragging ? "is-dragging" : ""} ${preview ? "has-photo" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handle(e.dataTransfer.files?.[0]);
        }}
        aria-label="Ajouter une photo de confirmation"
      >
        {preview ? (
          <img src={preview} alt="Aperçu de la parcelle" />
        ) : (
          <span className="soil-drop-empty">
            <Camera size={20} />
            <b>Ajouter une photo (optionnel)</b>
            <small>Elle confirme la texture quand le satellite hésite</small>
          </span>
        )}
        {busy && (
          <span className="soil-drop-busy">
            <Loader2 size={17} className="animate-spin" /> Lecture des pixels…
          </span>
        )}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handle(e.target.files?.[0])}
      />

      {error && (
        <p className="flex items-start gap-1.5 px-4 pt-2 text-[11.5px] text-red-600">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      {reading && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div>
            <p className="mono text-[9px] uppercase tracking-widest text-ink/45">Lecture photo</p>
            <p className="text-[13px] font-semibold text-ink">
              {SOIL_LABEL[reading.soil]}{" "}
              <span className="text-ink/45">· {Math.round(reading.confidence)} % de confiance</span>
            </p>
          </div>
          <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-[11px] text-ink/50 hover:text-accent">
            <RotateCcw size={12} /> Retirer
          </button>
        </div>
      )}
    </section>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

export default function Analyze() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [plan, setPlan] = useState<PlanInfo | null>(null);

  const [step, setStep] = useState<Step>(1);

  const [intel, setIntel] = useState<FieldIntel | null>(null);
  const [satSoil, setSatSoil] = useState<SoilId | null>(null);
  const [texture, setTexture] = useState<string | null>(null);
  const [ph, setPh] = useState<number | null>(null);
  const [moisture, setMoisture] = useState<number | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);

  const [photo, setPhoto] = useState<SoilReading | null>(null);
  const [ha, setHa] = useState("10");
  const [goal, setGoal] = useState("max_yield");
  const [result, setResult] = useState<RecommendationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [quotaError, setQuotaError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    getPlanInfo().then(({ data, error }) => {
      if (alive && !error) setPlan(data);
    });
    return () => {
      alive = false;
    };
  }, [user]);

  // The soil used for the analysis: the measured satellite texture first,
  // then the photo confirmation. There is no default.
  const soil: SoilId | null = satSoil ?? photo?.soil ?? null;
  const soilSource = satSoil ? "satellite" : photo ? "photo" : null;

  const run = () => {
    if (!soil) return;
    setLoading(true);
    setSavedNote(null);
    setQuotaError(null);

    const hectares = Math.max(0.01, parseFloat(ha) || 10);
    const rec = recommend({
      ph,
      moisture,
      soil,
      goal,
      climate: intel?.climate ?? null,
    });

    setTimeout(() => {
      setResult(rec);
      setStep(3);
      setLoading(false);
      try {
        localStorage.setItem(
          "senagro_last",
          JSON.stringify({ rec, ph, moisture, ha: hectares, soil, goal, coords, at: Date.now() })
        );
      } catch {
        /* mode privé */
      }

      if (user) {
        apiFetch("/api/analyses", {
          method: "POST",
          body: {
            parcel_name: `Parcelle ${hectares} ha${coords ? ` · ${coords.lat.toFixed(3)}, ${coords.lon.toFixed(3)}` : ""}`,
            ph,
            moisture,
            hectares,
            soil_type: soil,
            goal,
            recommendation: rec,
            fit_score: rec.score,
          },
        }).then(({ error }) => {
          if (!error) {
            setSavedNote("enregistrée dans votre compte");
            return;
          }
          if (error.status === 402) setQuotaError(error.message);
          else console.warn("Sauvegarde Neon échouée:", error.message);
        });
      }
    }, 650);
  };

  const resetAnalysis = () => {
    setResult(null);
    setSavedNote(null);
    setQuotaError(null);
    setStep(1);
  };

  /* ── Step 1 — photo ─────────────────────────────────────────────────── */
  const stepPhoto = (
    <>
      <section className="mt-4 rounded-2xl bg-card p-5 ring-1 ring-ink/[0.07]">
        <p className="mono flex items-center gap-2 text-[10px] uppercase tracking-widest text-accent">
          <Camera size={13} /> Étape 1 · Une photo de la parcelle
        </p>
        <p className="mt-2 text-[12.5px] leading-relaxed text-ink-soft">
          Prenez le sol en photo, à plat, à l’ombre. Nous lisons la couleur et la texture des pixels pour estimer le
          type de sol. Cette étape est <b className="text-ink">optionnelle</b> : la position suffit pour lire le sol.
        </p>
        <PhotoConfirm reading={photo} onChange={setPhoto} />

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setStep(2)}
            className="btn-gold !px-5 !py-3 !text-[13px]"
          >
            {photo ? "Photo ajoutée — continuer" : "Passer à la position"} <ArrowRight size={16} />
          </button>
          {photo && (
            <p className="mono text-[9px] uppercase tracking-widest text-leaf">
              sol estimé par la photo · {SOIL_LABEL[photo.soil]}
            </p>
          )}
        </div>
      </section>
    </>
  );

  /* ── Step 2 — location + parcel ─────────────────────────────────────── */
  const stepLocation = (
    <>
      <FieldIntelCard
        onApply={({ soil: s, ph: p, moisture: m, lat, lon, texture: t, intel: i }) => {
          setSatSoil(s);
          setPh(p);
          setMoisture(m);
          setTexture(t);
          setIntel(i);
          setCoords({ lat, lon });
        }}
      />

      <section className="mt-4 rounded-2xl bg-card p-5 ring-1 ring-ink/[0.07]">
        <p className="mono flex items-center gap-2 text-[10px] uppercase tracking-widest text-accent">
          <MapPin size={13} /> Étape 2 · Votre parcelle
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
          <label>
            <span className="mono text-[9px] uppercase tracking-widest text-ink/45">Surface (hectares)</span>
            <input
              type="number"
              min="0.01"
              step="0.1"
              value={ha}
              onChange={(e) => setHa(e.target.value)}
              className="mono mt-1 w-full rounded-xl border border-ink/10 bg-ink/[0.03] px-3 py-2.5 text-xl font-semibold text-ink outline-none focus:border-gold-400"
            />
          </label>

          <div>
            <span className="mono text-[9px] uppercase tracking-widest text-ink/45">Objectif</span>
            <div className="mt-1 flex gap-2">
              {GOALS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGoal(g.id)}
                  className={`flex-1 rounded-2xl border p-3 text-center transition-all ${
                    goal === g.id ? "border-gold-400/60 bg-gold-400/10" : "border-ink/10"
                  }`}
                >
                  <g.icon size={16} className="mx-auto text-accent" />
                  <div className="mt-1 text-[10px] font-semibold leading-tight text-ink/80">{g.label}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-card2 p-4 ring-1 ring-ink/[0.06]">
            <p className="mono text-[9px] uppercase tracking-widest text-accent">Ce que nous avons lu</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Readout label="Sol" value={soil ? SOIL_LABEL[soil] : "—"} sub={texture ?? (soilSource === "photo" ? "photo" : "non mesuré")} ok={Boolean(soil)} />
              <Readout label="pH" value={ph !== null ? ph.toFixed(1) : "—"} sub="SoilGrids" ok={ph !== null} />
              <Readout label="Humidité" value={fmt(moisture, " %", 0)} sub="0–7 cm" ok={moisture !== null} />
              <Readout label="Pluie 90 j" value={fmt(intel?.climate?.rain90, " mm", 0)} sub="ERA5" ok={intel?.climate?.rain90 != null} />
            </div>

            {!soil && (
              <p className="mt-3 flex items-start gap-2 rounded-xl border border-gold-400/40 bg-gold-400/10 p-3 text-[11.5px] leading-relaxed text-accent">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                Le satellite n’a pas pu trancher la texture ici. Ajoutez une photo pour la confirmer — nous ne
                choisissons jamais un type de sol par défaut.
              </p>
            )}
          </div>

          <div className="flex flex-col justify-center gap-3">
            <button
              type="button"
              onClick={run}
              disabled={!soil || loading}
              className="btn-gold w-full justify-center !bg-gold-400 !bg-none !py-3.5 !text-[13.5px] hover:!translate-y-0 hover:!scale-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                "Analyse en cours…"
              ) : (
                <>
                  <Sprout size={20} /> {soil ? "Lancer l'analyse" : "Position requise"} <ArrowRight size={18} />
                </>
              )}
            </button>
            <p className="mono text-center text-[9px] uppercase tracking-widest text-ink/35">
              {soil ? `Sol de la parcelle · ${soilSource === "photo" ? "photo" : "satellite"}` : "Rien n’est inventé : sans lecture, pas d’analyse"}
            </p>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="btn-ghost mx-auto !px-4 !py-2 !text-[11px]"
            >
              <ChevronLeft size={13} /> Retour à la photo
            </button>
          </div>
        </div>

        {soil && (
          <p className="mono mt-4 flex items-start gap-2 text-[10px] leading-relaxed text-ink/40">
            <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-leaf" />
            Analyse construite uniquement sur ce qui a été mesuré : {texture ?? "texture"} (SoilGrids 2.0, 250 m)
            {ph !== null ? `, pH ${ph.toFixed(1)}` : ""}
            {moisture !== null ? `, humidité ${Math.round(moisture)} %` : ""}
            {intel?.climate?.rain90 != null ? `, ${Math.round(intel.climate.rain90)} mm de pluie sur 90 jours` : ""}.
          </p>
        )}
      </section>
    </>
  );

  /* ── Step 3 — result ────────────────────────────────────────────────── */
  const stepResult = result && (
    <div className="mt-6 overflow-hidden rounded-2xl bg-card ring-1 ring-gold-400/30">
      <div className="border-b border-ink/10 bg-gradient-to-r from-gold-400/15 via-gold-400/5 to-transparent p-6">
        <p className="mono text-[10px] uppercase tracking-[0.3em] text-accent">Recommandation SenAgro</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-6">
          <h2 className="font-display text-5xl font-bold text-ink">{result.crop}</h2>
          <div className="text-right">
            <div className="font-display text-4xl font-bold text-accent">
              {result.score}
              <span className="text-lg text-ink/50">/100</span>
            </div>
            <p className="mono text-[9px] uppercase tracking-widest text-ink/45">Score d'adéquation</p>
          </div>
        </div>
        <p className="mt-3 max-w-2xl text-sm text-ink/70">{result.reason}</p>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mono flex items-center gap-1 rounded-full border border-ink/10 bg-white px-2.5 py-1 text-[9px] uppercase tracking-widest text-ink/55">
            <Satellite size={10} /> {soilSource === "photo" ? "lecture photo" : "lecture satellite"}
          </span>
          <span className="mono rounded-full border border-ink/10 bg-white px-2.5 py-1 text-[9px] uppercase tracking-widest text-ink/55">
            sol · {SOIL_LABEL[soil!]}
          </span>
          {ph !== null && (
            <span className="mono rounded-full border border-ink/10 bg-white px-2.5 py-1 text-[9px] uppercase tracking-widest text-ink/55">
              pH {ph.toFixed(1)}
            </span>
          )}
          {moisture !== null && (
            <span className="mono rounded-full border border-ink/10 bg-white px-2.5 py-1 text-[9px] uppercase tracking-widest text-ink/55">
              humidité {Math.round(moisture)} %
            </span>
          )}
          <span className="mono rounded-full border border-ink/10 bg-white px-2.5 py-1 text-[9px] uppercase tracking-widest text-ink/55">
            {ha} ha
          </span>
        </div>

        {savedNote && (
          <p className="mono mt-2 text-[9px] uppercase tracking-widest text-leaf">✓ {savedNote}</p>
        )}
        {quotaError && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-gold-400/30 bg-gold-400/10 p-3 text-xs text-accent">
            <Lock size={14} className="shrink-0 text-accent" />
            <span className="flex-1">{quotaError}</span>
            <Link
              to="/pricing"
              className="mono shrink-0 rounded-full bg-gold-400 px-3 py-1.5 text-[9px] font-bold uppercase tracking-widest text-[#241a05]"
            >
              Voir les forfaits
            </Link>
          </div>
        )}
      </div>

      <div className="p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mono text-[10px] uppercase tracking-widest text-ink/45">Plan de culture sur 12 semaines</p>
            <ol className="mt-3 space-y-2.5">
              {result.plan.map((stepText, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-ink/80">
                  <span className="mono mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-gold-400/40 text-[10px] font-bold text-accent">
                    {i + 1}
                  </span>
                  {stepText}
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-2xl bg-card2 p-4">
            <p className="mono text-[9px] uppercase tracking-widest text-accent">Autres cultures plausibles</p>
            <ul className="mt-3 space-y-2">
              {result.breakdown.slice(1, 4).map((b) => (
                <li key={b.crop} className="flex items-center gap-2 text-[12px] text-ink/75">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold-400" />
                  <span className="flex-1">{b.crop}</span>
                  <b className="text-ink">{b.total}</b>
                </li>
              ))}
            </ul>

            <p className="mono mt-4 text-[9px] uppercase tracking-widest text-accent">Signaux utilisés</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                { on: result.signals.soil, label: "sol mesuré" },
                { on: result.signals.ph, label: "pH mesuré" },
                { on: result.signals.moisture, label: "humidité mesurée" },
                { on: result.signals.climate, label: "climat 90 j" },
              ].map((s) => (
                <span
                  key={s.label}
                  className={`mono rounded-full px-2 py-0.5 text-[8.5px] uppercase tracking-widest ${
                    s.on ? "bg-leaf/10 text-leaf" : "bg-ink/5 text-ink/40 line-through"
                  }`}
                >
                  {s.label}
                </span>
              ))}
            </div>

            {!result.signals.ph && !result.signals.moisture && (
              <p className="mt-3 text-[11px] leading-relaxed text-ink/50">
                pH et humidité indisponibles pour ce point : le classement s’appuie sur la texture mesurée et le
                climat. Un test de sol reste la seule mesure fiable.
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <button onClick={() => setStep(2)} className="btn-ghost !px-5 !py-2.5 text-sm">
            <ChevronLeft size={15} /> Modifier la parcelle
          </button>
          <button onClick={resetAnalysis} className="btn-ghost !px-5 !py-2.5 text-sm">
            <ChevronDown size={15} /> Nouvelle analyse
          </button>
          <button onClick={() => navigate("/pricing")} className="btn-gold !px-5 !py-2.5 text-sm">
            Débloquer le plan de saison complet <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <AppShell
      plan={plan}
      email={user?.email ?? ""}
      name={user?.name}
      onSignOut={() => {
        signOut();
        navigate("/");
      }}
    >
      <main className="pb-10">
        <Link to="/dashboard" className="inline-flex items-center gap-2 text-[12px] text-ink/50 hover:text-accent">
          <ArrowLeft size={15} /> Retour au tableau de bord
        </Link>

        <h1 className="font-display mt-4 text-[26px] font-bold text-ink sm:text-[30px]">
          Analyse de <span className="text-gradient-gold">terrain</span>
        </h1>
        <p className="mt-2 max-w-xl text-[13px] text-ink-soft">
          Trois étapes : une photo (optionnelle), votre position, et la recommandation. SenAgro lit le sol, la pluie
          et le climat du lieu — sans vous demander le type de sol ni la climatologie.
        </p>

        <StepBar step={step} />

        {step === 1 && stepPhoto}
        {step === 2 && stepLocation}
        {step === 3 && stepResult}
      </main>
    </AppShell>
  );
}

function Readout({
  label,
  value,
  sub,
  ok,
}: {
  label: string;
  value: string;
  sub?: string;
  ok: boolean;
}) {
  return (
    <div className={`rounded-xl border px-3 py-2 ${ok ? "border-ink/10 bg-white" : "border-dashed border-ink/15 bg-white/50"}`}>
      <p className="mono text-[9px] uppercase tracking-widest text-ink/45">{label}</p>
      <b className={`block text-[14px] ${ok ? "text-ink" : "text-ink/35"}`}>{value}</b>
      {sub && <p className="mono text-[8px] uppercase tracking-widest text-ink/35">{sub}</p>}
    </div>
  );
}
