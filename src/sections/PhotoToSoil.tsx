import { Link } from 'react-router-dom';
import { ArrowRight, Camera, MapPin, Sprout, Check } from 'lucide-react';
import SoilReadMock from '../components/SoilReadMock';

const POINTS = [
  {
    icon: Camera,
    title: 'La photo mesure la surface',
    text: 'Clarté, saturation, teinte, rugosité : ce que l’œil lit sur une butte de terre, l’app le chiffre en une passe.',
  },
  {
    icon: MapPin,
    title: 'La position ajoute le contexte',
    text: 'Le sol d’une région a une histoire. La position pèse 35 % du score, la photo 65 %.',
  },
  {
    icon: Sprout,
    title: 'La culture suit, expliquée',
    text: 'pH, humidité, texture et objectif donnent un score sur 100 — avec le raisonnement, pas juste un nom.',
  },
];

export default function PhotoToSoil() {
  return (
    <section id="photo" className="relative overflow-hidden bg-page py-20 sm:py-24 lg:py-28">
      <div className="mx-auto w-full max-w-[1140px] px-4 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-[1.02fr_1fr] lg:gap-14">
          {/* text */}
          <div>
            <p className="mono flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-accent">
              <Camera size={13} /> Photo → sol → culture
            </p>
            <h2 className="font-display mt-4 text-[clamp(1.85rem,5.2vw,3rem)] font-bold leading-[1.02] tracking-tight text-ink">
              Une photo.
              <br />
              Un sol. <span className="text-gradient-gold">La bonne culture.</span>
            </h2>
            <p className="mt-4 max-w-[46ch] text-[14px] leading-relaxed text-ink-soft">
              Vous n’avez pas de laboratoire sous la main — vous avez un téléphone. Photographiez la parcelle,
              partagez votre position, et SenAgro lit la texture avant de proposer quoi semer.
            </p>

            <ul className="mt-7 space-y-4">
              {POINTS.map((p) => (
                <li key={p.title} className="flex gap-3">
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-ink/10 bg-white text-accent">
                    <p.icon size={16} />
                  </span>
                  <div>
                    <b className="text-[13.5px] text-ink">{p.title}</b>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-soft">{p.text}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to="/analyze" className="btn-gold !px-5 !py-3 !text-[13px]">
                Lire mon sol depuis une photo <ArrowRight size={16} />
              </Link>
              <span className="mono inline-flex items-center gap-1.5 text-[9px] uppercase tracking-[0.16em] text-ink/45">
                <Check size={12} className="text-leaf" /> Sans matériel · 2 minutes
              </span>
            </div>

            <p className="mono mt-4 max-w-[44ch] text-[9px] uppercase leading-relaxed tracking-[0.12em] text-ink/40">
              Photo traitée sur votre téléphone · pH non déduit d’une image.
            </p>
          </div>

          {/* the mock */}
          <SoilReadMock />
        </div>
      </div>
    </section>
  );
}
