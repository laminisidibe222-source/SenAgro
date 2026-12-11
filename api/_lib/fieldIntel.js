// ─── Field intel: soil + climate + satellite, for one point on the map ───────
//
// Three keyless public sources, all fetched server-side so the browser never
// talks to them directly and no API key is needed:
//
//   1. ISRIC SoilGrids 2.0 — global soil properties at 250 m, built from
//      ~230 000 soil profiles plus satellite covariates. Clay / sand / silt /
//      organic carbon / pH / CEC / bulk density at two depths.
//   2. Open-Meteo — ERA5 reanalysis + forecast: rain over the last 90 days,
//      7-day forecast, reference evapotranspiration, soil moisture at 0–7 cm.
//   3. Esri World Imagery — satellite/aerial tiles for the visual view. The
//      client builds the tile URLs; nothing is proxied here.
//
// Everything returned is measured or modelled by someone else. This module
// never guesses a number: a missing value stays null and the UI says so.

const SOILGRIDS = "https://rest.isric.org/soilgrids/v2.0/properties/query";
const OPEN_METEO = "https://api.open-meteo.com/v1/forecast";

const SOIL_PROPERTIES = ["clay", "sand", "silt", "soc", "phh2o", "cec", "bdod"];
const DEPTHS = ["0-5cm", "5-15cm"];

/** SoilGrids unit factors → the unit a farmer reads. */
const SOIL_UNITS = {
  clay: { div: 10, unit: "%" },
  sand: { div: 10, unit: "%" },
  silt: { div: 10, unit: "%" },
  soc: { div: 100, unit: "%" }, // dg/kg → %
  phh2o: { div: 10, unit: "pH" },
  cec: { div: 10, unit: "cmol(+)/kg" },
  bdod: { div: 100, unit: "g/cm³" },
};

const TIMEOUT = 25_000;

async function getJson(url, label) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT),
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status}`);
  return res.json();
}

/* ── soil ──────────────────────────────────────────────────────────────── */

function parseSoil(payload) {
  const out = {};
  for (const layer of payload?.properties?.layers ?? []) {
    const conv = SOIL_UNITS[layer.name];
    if (!conv) continue;
    const byDepth = {};
    for (const d of layer.depths ?? []) {
      const raw = d?.values?.mean;
      if (typeof raw !== "number") continue;
      const v = raw / conv.div;
      byDepth[d.label] = Math.round(v * 100) / 100;
    }
    out[layer.name] = { unit: conv.unit, byDepth };
  }
  return out;
}

/** USDA texture class from sand/silt/clay percentages (simplified 12-class). */
export function usdaTexture(sand, silt, clay) {
  if (clay === null || sand === null || silt === null) return null;
  const t = sand + silt + clay;
  if (!(t > 0)) return null;
  // normalise to 100 in case the model returns slightly off totals
  const s = (sand / t) * 100;
  const si = (silt / t) * 100;
  const c = (clay / t) * 100;

  if (c >= 40) return "Argile";
  if (c >= 35) return s >= 45 ? "Argile sableuse" : "Argile limoneuse";
  if (c >= 27) return s >= 20 && s < 45 ? "Argile limoneuse" : "Limon argileux";
  if (c >= 20) {
    if (si >= 40) return "Limon argileux";
    if (s >= 45) return "Limon argilo-sableux";
    return "Limon";
  }
  if (c >= 12) {
    if (si >= 50) return "Limon";
    if (s >= 43) return "Limon sableux";
    return "Limon";
  }
  if (si >= 50) return "Limon";
  if (s >= 85) return "Sable";
  if (s >= 70) return "Sable limoneux";
  return "Limon sableux";
}

/**
 * The texture class of the app is a coarse bucket; the honest mapping keeps
 * the share of each bucket so the photo reading can be blended with it.
 */
export function textureShares(clay, sand, silt) {
  if (clay === null || sand === null || silt === null) return null;
  const t = clay + sand + silt;
  if (!(t > 0)) return null;
  const c = (clay / t) * 100;
  const s = (sand / t) * 100;
  const si = (silt / t) * 100;

  // how well each app bucket fits this measured texture
  const scores = {
    clay: clamp01((c - 20) / 25), // heavy when clay is high
    sandy: clamp01((s - 45) / 30), // light when sand is high
    silt: clamp01((si - 30) / 25), // alluvium when silt is high
    loam: 1 - Math.abs(c - 20) / 45 - Math.abs(si - 40) / 60,
  };
  const total = Object.values(scores).reduce((a, v) => a + Math.max(0.02, v), 0);
  const shares = {};
  for (const [k, v] of Object.entries(scores)) {
    shares[k] = Math.round((Math.max(0.02, v) / total) * 1000) / 1000;
  }
  return shares;
}

/* ── climate ───────────────────────────────────────────────────────────── */

const sum = (arr) => arr.reduce((a, v) => (typeof v === "number" ? a + v : a), 0);

function parseClimate(payload) {
  const daily = payload?.daily ?? {};
  const times = daily.time ?? [];
  const rain = daily.precipitation_sum ?? [];
  const et0 = daily.et0_fao_evapotranspiration ?? [];
  const tmax = daily.temperature_2m_max ?? [];
  const tmin = daily.temperature_2m_min ?? [];

  // Open-Meteo returns past_days + forecast_days in one array; the last 7 are
  // the forecast, everything before it is history.
  const forecastDays = 7;
  const split = Math.max(0, times.length - forecastDays);
  const histRain = rain.slice(0, split);
  const fcRain = rain.slice(split);
  const histEt0 = et0.slice(0, split);

  const last7 = histRain.slice(-7);
  const last30 = histRain.slice(-30);
  const last90 = histRain;

  const w30 = sum(last30);
  const w90 = sum(last90);
  const e30 = sum(histEt0.slice(-30));

  // longest run of days under 1 mm at the end of the record = current dry spell
  let dry = 0;
  for (let i = histRain.length - 1; i >= 0; i--) {
    if ((histRain[i] ?? 0) < 1) dry++;
    else break;
  }

  const hourly = payload?.hourly ?? {};
  const hTimes = hourly.time ?? [];
  const sm0 = hourly.soil_moisture_0_to_7cm ?? [];
  const sm1 = hourly.soil_moisture_7_to_28cm ?? [];
  const st0 = hourly.soil_temperature_0cm ?? [];

  const lastIdx = hTimes.length - 1;
  const moisturePct = typeof sm0[lastIdx] === "number" ? Math.round(sm0[lastIdx] * 1000) / 10 : null;
  const deepMoisturePct = typeof sm1[lastIdx] === "number" ? Math.round(sm1[lastIdx] * 1000) / 10 : null;

  return {
    rain90: round1(w90),
    rain30: round1(w30),
    rain7: round1(sum(last7)),
    forecast7: round1(sum(fcRain)),
    et0_30: round1(e30),
    // water balance over 30 days: what fell minus what the sky took back
    balance30: round1(w30 - e30),
    drySpell: dry,
    moisturePct,
    deepMoisturePct,
    soilTempC: typeof st0[lastIdx] === "number" ? round1(st0[lastIdx]) : null,
    tmaxC: typeof tmax[lastIdx - 7] === "number" ? round1(tmax[lastIdx - 7]) : null,
    tminC: typeof tmin[lastIdx - 7] === "number" ? round1(tmin[lastIdx - 7]) : null,
    start: times[0] ?? null,
    end: times[times.length - 1] ?? null,
    forecastFrom: times[split] ?? null,
  };
}

/**
 * Plain-language reading of the numbers above. Each line quotes the figure it
 * comes from; nothing is asserted beyond what the data supports.
 */
function climateAdvice(c) {
  const lines = [];
  if (c.moisturePct === null) {
    lines.push("Humidité du sol indisponible pour ce point — fiez-vous au test de sol.");
  } else if (c.moisturePct < 15) {
    lines.push(`Sol très sec (${c.moisturePct} %) : irrigation nécessaire avant tout semis.`);
  } else if (c.moisturePct < 25) {
    lines.push(`Sol sec (${c.moisturePct} %) : semez seulement si ${c.forecast7 ?? 0} mm de pluie arrivent.`);
  } else if (c.moisturePct <= 40) {
    lines.push(`Humidité correcte (${c.moisturePct} %) : fenêtre de semis ouverte.`);
  } else {
    lines.push(`Sol humide (${c.moisturePct} %) : attention à l'engorgement et aux champignons.`);
  }

  if (c.drySpell >= 10) lines.push(`${c.drySpell} jours consécutifs sous 1 mm — sécheresse installée.`);
  else if (c.drySpell >= 5) lines.push(`${c.drySpell} jours sans pluie utile : arroser en fin de journée.`);

  if (c.forecast7 >= 20) lines.push(`Prévision : ${c.forecast7} mm sur 7 jours, le sol va se recharger.`);
  else if (c.forecast7 > 0) lines.push(`Prévision : ${c.forecast7} mm sur 7 jours, insuffisant seul pour semer.`);
  else lines.push("Prévision : aucune pluie sur 7 jours, prévoyez l'irrigation.");

  if (c.balance30 < -40) lines.push(`Déficit hydrique de ${Math.abs(Math.round(c.balance30))} mm sur 30 jours (pluie − évapotranspiration).`);
  else if (c.balance30 > 40) lines.push(`Excédent de ${Math.round(c.balance30)} mm sur 30 jours : drainage à surveiller.`);

  return lines;
}

const round1 = (v) => (typeof v === "number" ? Math.round(v * 10) / 10 : null);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/* ── assembly ──────────────────────────────────────────────────────────── */

/** The soil query for one point. */
function soilUrlFor(lat, lon) {
  return (
    `${SOILGRIDS}?lon=${lon}&lat=${lat}` +
    SOIL_PROPERTIES.map((p) => `&property=${p}`).join("") +
    DEPTHS.map((d) => `&depth=${d}`).join("") +
    "&value=mean"
  );
}

/** True when the reading carries no usable texture at all. */
function soilIsEmpty(parsed) {
  if (!parsed) return true;
  const v = (k) => parsed?.[k]?.byDepth?.["0-5cm"] ?? null;
  return v("clay") === null && v("sand") === null && v("silt") === null;
}

/**
 * SoilGrids 2.0 is a 250 m raster with genuine holes: at some coordinates the
 * service answers 200 with every property null, even on farmland. When that
 * happens we sample a small ring around the requested point and keep the first
 * reading that actually carries a texture. This is still SoilGrids' own model
 * at the same resolution — we report `sampleOffsetM` so the UI can be honest
 * that the figure comes from up to ~1 km away.
 */
const RING_OFFSETS_DEG = [0.008, 0.016];

async function fetchSoilWithFallback(lat, lon) {
  const first = await getJson(soilUrlFor(lat, lon), "SoilGrids");
  let parsed = parseSoil(first);
  if (!soilIsEmpty(parsed)) return { parsed, sampleOffsetM: 0 };

  for (const d of RING_OFFSETS_DEG) {
    const ring = [
      [lat + d, lon],
      [lat - d, lon],
      [lat, lon + d],
      [lat, lon - d],
      [lat + d, lon + d],
      [lat - d, lon - d],
    ];
    for (const [la, lo] of ring) {
      try {
        const payload = await getJson(soilUrlFor(la, lo), "SoilGrids");
        parsed = parseSoil(payload);
        if (!soilIsEmpty(parsed)) {
          // ~111 km per degree of latitude at this scale
          return { parsed, sampleOffsetM: Math.round(d * 111000) };
        }
      } catch {
        /* a hole is not an outage — try the next point */
      }
    }
  }

  return { parsed: null, sampleOffsetM: null };
}

export async function fetchFieldIntel(lat, lon) {
  const meteoUrl =
    `${OPEN_METEO}?latitude=${lat}&longitude=${lon}` +
    "&daily=precipitation_sum,et0_fao_evapotranspiration,temperature_2m_max,temperature_2m_min" +
    "&hourly=soil_moisture_0_to_7cm,soil_moisture_7_to_28cm,soil_temperature_0cm" +
    "&past_days=90&forecast_days=7&timezone=auto";

  const [soilRes, meteoRes] = await Promise.allSettled([
    fetchSoilWithFallback(lat, lon),
    getJson(meteoUrl, "Open-Meteo"),
  ]);

  const soil = soilRes.status === "fulfilled" ? soilRes.value.parsed : null;
  const sampleOffsetM = soilRes.status === "fulfilled" ? soilRes.value.sampleOffsetM : null;
  const climate = meteoRes.status === "fulfilled" ? parseClimate(meteoRes.value) : null;

  const top = soil?.clay?.byDepth?.["0-5cm"] ?? null;
  const sand = soil?.sand?.byDepth?.["0-5cm"] ?? null;
  const silt = soil?.silt?.byDepth?.["0-5cm"] ?? null;
  const clay5 = soil?.clay?.byDepth?.["5-15cm"] ?? null;

  const ph = soil?.phh2o?.byDepth?.["0-5cm"] ?? null;
  const soc = soil?.soc?.byDepth?.["0-5cm"] ?? null;
  const cec = soil?.cec?.byDepth?.["0-5cm"] ?? null;
  const bdod = soil?.bdod?.byDepth?.["0-5cm"] ?? null;

  const errors = [];
  if (soilRes.status === "rejected") errors.push(String(soilRes.reason?.message ?? soilRes.reason));
  if (meteoRes.status === "rejected") errors.push(String(meteoRes.reason?.message ?? meteoRes.reason));

  return {
    ok: Boolean(soil || climate),
    lat: round5(lat),
    lon: round5(lon),
    // how far from the requested point the soil figure came from, in metres
    sampleOffsetM,
    soil: soil
      ? {
          depth: "0–5 cm (et 5–15 cm)",
          texture: usdaTexture(sand, silt, top),
          clayPct: top,
          sandPct: sand,
          siltPct: silt,
          clayDeepPct: clay5,
          phh2o: ph,
          organicCarbonPct: soc,
          cec,
          bulkDensity: bdod,
          shares: textureShares(top, sand, silt),
          raw: soil,
        }
      : null,
    climate: climate
      ? { ...climate, advice: climateAdvice(climate) }
      : null,
    sources: [
      {
        name: "ISRIC SoilGrids 2.0",
        what: "texture, carbone organique, pH, CEC",
        resolution: "250 m",
        url: "https://soilgrids.org",
        available: Boolean(soil),
        note: sampleOffsetM
          ? `lecture prise à ~${sampleOffsetM} m du point (trou dans la maille SoilGrids)`
          : undefined,
      },
      {
        name: "Open-Meteo (ERA5)",
        what: "pluie 90 j, prévision 7 j, humidité du sol",
        resolution: "~9 km",
        url: "https://open-meteo.com",
        available: Boolean(climate),
      },
      {
        name: "Esri World Imagery",
        what: "imagerie satellite de la parcelle",
        resolution: "0,3–1 m selon la zone",
        url: "https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9",
        available: true,
      },
    ],
    errors,
    fetchedAt: new Date().toISOString(),
  };
}

const round5 = (v) => Math.round(v * 100000) / 100000;
