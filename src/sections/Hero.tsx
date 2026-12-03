import { useEffect, useState } from "react";
import { ArrowRight, Play } from "lucide-react";
import { Link } from "react-router-dom";
import SoilSample from "../three/SoilSample";

export default function Hero() {
  const [ph, setPh] = useState(6.2);
  const [moisture, setMoisture] = useState(41);


  useEffect(() => {

    const id = setInterval(() => {
      setPh(() => +(6.1 + Math.random() * 0.25).toFixed(1));
      setMoisture(() => Math.round(37 + Math.random() * 9));
    }, 1800);
    return () => clearInterval(id);
  }, []);

  return (
    <section className="relative min-h-[100svh] overflow-hidden">
      {/* Legibility gradients */}
      <div className="pointer-events-none absolute inset-0 z-[1] bg-[radial-gradient(ellipse_at_62%_45%,transparent_46%,rgba(250,248,242,0.55)_100%)] hidden sm:block" />
      <div className="pointer-events-none absolute inset-y-0 left-0 z-[1] hidden w-full bg-gradient-to-r from-page via-page/85 to-transparent sm:block sm:w-[66%]" />

      <div className="relative z-[2] mx-auto flex max-w-7xl flex-col justify-center px-5 pb-2 pt-28 sm:min-h-[100svh] sm:px-8 sm:pb-16">
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <p className="inline-flex w-fit items-center gap-2 rounded-full border border-gold-400/30 bg-gold-400/10 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-accent">
            <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-gold-400" />
            Intelligence agricole
          </p>
          {/* real figures only — no invented social proof */}
          <p className="inline-flex w-fit items-center gap-2 rounded-full border border-ink/10 bg-white px-3.5 py-1.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink/60">
            <span className="text-accent">20</span> cultures · <span className="text-accent">14</span> régions · lecture locale
          </p>
        </div>

        <h1 className="font-display text-[clamp(2.5rem,6.4vw,4.35rem)] font-bold leading-[0.96] tracking-tight">
          <span className="block text-ink">Arrêtez de deviner.</span>
          <span className="text-gradient-gold block">Commencez à croître.</span>
        </h1>

        <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/75">
          SenAgro analyse <span className="text-ink">votre sol et votre eau</span> pour vous dire
          exactement quoi planter — et où le planter.
        </p>

        <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
          <Link to="/analyze" className="btn-gold justify-center">
            Analysez mon terrain <ArrowRight size={18} />
          </Link>
          <a href="#photo" className="btn-ghost justify-center">
            <Play size={16} className="text-accent" /> Voir comment on lit le sol
          </a>
        </div>

        <p className="mono mt-6 text-[10px] uppercase tracking-[0.25em] text-ink/60">
          20 cultures · pH, humidité, sol, objectif · chaque score est expliqué
        </p>
      </div>

      {/* Illustration 3D : bande sous le texte sur mobile, moitié droite dès 640 px */}
      <div className="relative z-0 mx-auto h-[40svh] w-full max-w-7xl px-3 pb-6 sm:absolute sm:inset-y-0 sm:left-[49%] sm:right-0 sm:mx-0 sm:h-auto sm:w-auto sm:max-w-none sm:p-0">
        <SoilSample />
      </div>

      {/* Floating live recommendation card */}
      <div className="absolute bottom-8 right-4 z-10 hidden sm:block">
        <div className="glass animate-float-slow w-72 rounded-2xl p-4">
          <div className="flex items-center justify-between border-b border-ink/10 pb-2">
            <span className="mono text-[10px] uppercase tracking-widest text-accent">Exemple de lecture</span>
            <span className="mono h-2 w-2 rounded-full bg-leaf animate-pulse-soft" />
          </div>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-ink/55">pH du sol</span><span className="mono text-ink">{ph.toFixed(1)}</span></div>
            <div className="flex justify-between"><span className="text-ink/55">Humidité</span><span className="mono text-ink">{moisture}%</span></div>
            <div className="flex justify-between"><span className="text-ink/55">Matière organique</span><span className="mono text-ink">3,1 %</span></div>
          </div>
          <div className="mt-3 rounded-xl border border-gold-400/25 bg-gold-400/10 px-3 py-2">
            <div className="mono text-[9px] uppercase tracking-widest text-accent">Culture optimale</div>
            <div className="font-display text-lg font-bold text-ink">Soja <span className="text-accent">→</span></div>
          </div>
          <p className="mono mt-2 text-[8px] uppercase tracking-widest text-ink/40">Illustration · vos chiffres dès la 1re analyse</p>
        </div>
      </div>
    </section>
  );
}
