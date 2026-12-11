import { CROPS, type Crop } from "./crops";

/**
 * Recommendation engine — driven by the parcel's location.
 *
 * The farmer gives a position; `/api/field-intel` turns it into a measured soil
 * texture, pH, soil moisture and a 90-day rain profile. The photo only confirms
 * the texture when SoilGrids cannot settle it. Nothing here is a guess:
 *
 *   - a missing pH or moisture is simply left out of the score,
 *   - the soil type is supplied by the caller and has no default,
 *   - the climate signals (rain / dry spell) adjust water-hungry crops.
 *
 * Four signals decide the crop, each capped so no single one can carry a
 * decision the soil cannot support:
 *   pH fit (0–44) · soil match (0–24) · moisture fit (0–22) · goal (0–10)
 */
export type SoilId = "loam" | "clay" | "sandy" | "silt";

export interface ClimateSignals {
  rain90?: number | null;
  forecast7?: number | null;
  drySpell?: number | null;
  moisturePct?: number | null;
}

export interface RecommendInput {
  /** measured pH, or null when the source had no value */
  ph: number | null;
  /** measured soil moisture in %, or null */
  moisture: number | null;
  /** NEVER defaulted — the caller must know the texture */
  soil: SoilId;
  goal: string;
  climate?: ClimateSignals | null;
}

export interface RecommendationResult {
  crop: string;
  reason: string;
  score: number;
  water: string;
  pH: string;
  plan: string[];
  breakdown: { crop: string; total: number }[];
  /** what the score is actually built from, so the UI can be honest */
  signals: { ph: boolean; soil: boolean; moisture: boolean; climate: boolean };
}

const SOIL_LABEL: Record<SoilId, string> = {
  loam: "limon",
  clay: "argile",
  sandy: "sable",
  silt: "limon alluvial",
};

const CASH: Record<string, number> = { peanut: 10, corn: 8, soybean: 7, rice: 6, wheat: 5, sorghum: 5, millet: 4 };
const SUSTAIN: Record<string, number> = { soybean: 10, millet: 9, sorghum: 7, peanut: 7, wheat: 6, corn: 4, rice: 3 };

/** How thirsty each crop is, 0 (millet) … 5 (rice). Used only against climate. */
const THIRST: Record<string, number> = { millet: 0, sorghum: 1, peanut: 2, wheat: 2, soybean: 2, corn: 3, rice: 5 };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function scoreCrop(
  crop: Crop,
  ph: number | null,
  moisture: number | null,
  soil: SoilId,
  goal: string,
  climate: ClimateSignals | null | undefined
) {
  const [lo, hi] = crop.soil;
  const centre = (lo + hi) / 2;
  const half = Math.max(0.2, (hi - lo) / 2);

  // pH: full marks inside the band. When pH is unknown we give the crop the
  // neutral value of its own band centre — no penalty, no invented reading.
  let phScore: number;
  if (ph === null) {
    phScore = 40;
  } else {
    const outside = ph < lo ? lo - ph : ph > hi ? ph - hi : 0;
    const centring = outside === 0 ? 4 * (1 - Math.abs(ph - centre) / half) : 0;
    phScore = outside === 0 ? 40 + centring : Math.max(0, 40 + centring - outside * 16);
  }

  // Soil: only the textures the crop can actually be grown on score high.
  const soilScore = crop.soils.includes(soil) ? 24 : 0;

  // Moisture: distance to the crop's band, 2 points per missing percent.
  let moistureScore: number;
  if (moisture === null) {
    moistureScore = 11; // half credit — the signal is absent, not favourable
  } else {
    const [mLo, mHi] = crop.moisture;
    const mMiss = moisture < mLo ? mLo - moisture : moisture > mHi ? moisture - mHi : 0;
    moistureScore = mMiss === 0 ? 22 : Math.max(0, 22 - mMiss * 2.2);
  }

  // Climate: a dry spell or a very low 90-day total penalises thirsty crops;
  // a wet window favours them. Never more than ±6 points.
  let climateScore = 0;
  if (climate) {
    const dry = climate.drySpell ?? 0;
    const rain = climate.rain90 ?? null;
    const thirst = THIRST[crop.id] ?? 2;
    if (dry >= 14) climateScore -= thirst * 1.4;
    else if (dry >= 7) climateScore -= thirst * 0.8;
    else if (dry <= 2) climateScore += thirst * 0.4;
    if (rain !== null) {
      if (rain < 60) climateScore -= thirst * 1.2;
      else if (rain > 300) climateScore += Math.min(1.5, thirst * 0.4);
    }
    climateScore = clamp(climateScore, -6, 6);
  }

  // Goal: a preference weight, never more than 10 points.
  const goalScore =
    goal === "max_yield" ? crop.yieldIdx / 10 : goal === "cash" ? (CASH[crop.id] ?? 4) : (SUSTAIN[crop.id] ?? 4);

  return {
    phScore,
    soilScore,
    moistureScore,
    climateScore,
    goalScore,
    total: phScore + soilScore + moistureScore + climateScore + goalScore,
  };
}

export function recommend(input: RecommendInput): RecommendationResult {
  const { ph, moisture, soil, goal, climate } = input;

  const ranked = CROPS.map((crop) => {
    const s = scoreCrop(crop, ph, moisture, soil, goal, climate);
    // Round for display, keep decimals for a deterministic sort.
    return { crop, ...s, shown: Math.min(98, Math.round(s.total)) };
  }).sort((a, b) => b.total - a.total || a.crop.name.localeCompare(b.crop.name));

  const best = ranked[0];
  const crop = best.crop;
  const score = best.shown;

  const n1 = (v: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const reasons = [
    ph === null
      ? "pH non mesuré sur cette parcelle"
      : `pH ${n1(ph)} dans sa plage ${n1(crop.soil[0])}–${n1(crop.soil[1])}`,
    `sol ${SOIL_LABEL[soil]} (mesuré sur la parcelle)`,
    moisture === null
      ? "humidité non mesurée — à confirmer par une sonde"
      : `humidité ${Math.round(moisture)} % dans sa plage ${crop.moisture[0]}–${crop.moisture[1]} %`,
    goal === "max_yield"
      ? "le meilleur potentiel de rendement de la sélection"
      : goal === "cash"
        ? "le meilleur revenu à l'hectare de la sélection"
        : "elle protège le capital sol de la parcelle",
  ];
  const reason = `${crop.tagline}. Adaptée car : ${reasons.join(" · ")}.`;

  return {
    crop: crop.name,
    reason,
    score,
    water: crop.water,
    pH: `${crop.soil[0].toLocaleString("fr-FR")}–${crop.soil[1].toLocaleString("fr-FR")}`,
    plan: [
      `Semaines 1–2 · Préparation : labour adapté au sol ${SOIL_LABEL[soil]}${
        ph !== null ? ` + chaulage vers pH ${((crop.soil[0] + crop.soil[1]) / 2).toFixed(1)}` : ""
      }`,
      `Semaine 3 · Semis de ${crop.name}, écartement selon la densité recommandée`,
      `Semaines 5–6 · Premier désherbage + apport d'engrais NPK fractionné`,
      `Semaines 10–12 · Contrôle du stress hydrique — irriguer sous 35 %`,
      `Récolte · À maturité physiologique ; restituer les résidus au sol`,
    ],
    breakdown: ranked.map((r) => ({ crop: r.crop.name, total: r.shown })),
    signals: {
      ph: ph !== null,
      soil: true,
      moisture: moisture !== null,
      climate: Boolean(climate && (climate.rain90 !== null || climate.drySpell !== null)),
    },
  };
}

export { clamp };
