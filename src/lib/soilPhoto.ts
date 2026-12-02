/**
 * Reading a soil from a photograph.
 *
 * This is an honest heuristic, not a laboratory test. From the pixels we measure
 * what a farmer's eye actually uses: how light the soil is, how saturated it is,
 * its hue (oxides of iron go red, sand goes pale, alluvium goes grey), and how
 * coarse the surface looks (high-frequency contrast between clods).
 *
 * The photograph is combined with a regional prior, then the app says one thing:
 * "sableux, 71 % de confiance — à confirmer par un test de sol." It never claims
 * more than the pixels can support, and it never invents a pH.
 */

export type SoilId = 'loam' | 'clay' | 'sandy' | 'silt';

export const SOIL_LABEL: Record<SoilId, string> = {
  loam: 'Limon profond',
  clay: 'Argile / Latérite',
  sandy: 'Sableux',
  silt: 'Limon alluvial',
};

export const SOIL_NOTE: Record<SoilId, string> = {
  loam: 'Équilibré, drainé, riche en matière organique.',
  clay: 'Lourd, fertile, retient l’eau — attention à l’engorgement.',
  sandy: 'Léger, sec, pauvre — arroser souvent, peu à la fois.',
  silt: 'Dépôt fluvial, très fertile, croûte en surface après la pluie.',
};

export interface SoilFeatures {
  lightness: number; // 0…1
  saturation: number; // 0…1
  hue: number; // degrees
  texture: number; // 0…1, high = coarse / clods
  dark: number; // share of very dark pixels (organic matter)
  pale: number; // share of very pale, unsaturated pixels (sand)
  red: number; // share of red-orange pixels (iron oxides)
  grey: number; // share of neutral grey pixels (alluvium)
  warm: number; // share of warm yellow-beige pixels (sand, dry silt)
  swatches: string[]; // five real colours from the photo
  sharpness: number; // 0…1, low = blurred / flat photo
}

export interface Region {
  id: string;
  name: string;
  lat: number;
  lon: number;
  soils: Record<SoilId, number>;
}

// Prior per region of Senegal: what the ground usually is there.
export const REGIONS: Region[] = [
  { id: 'dakar', name: 'Dakar', lat: 14.7167, lon: -17.4677, soils: { sandy: 0.55, clay: 0.12, loam: 0.21, silt: 0.12 } },
  { id: 'thies', name: 'Thiès', lat: 14.7886, lon: -16.9246, soils: { sandy: 0.44, clay: 0.14, loam: 0.28, silt: 0.14 } },
  { id: 'diourbel', name: 'Diourbel', lat: 14.6555, lon: -16.2314, soils: { sandy: 0.52, clay: 0.12, loam: 0.24, silt: 0.12 } },
  { id: 'fatick', name: 'Fatick', lat: 14.3392, lon: -16.4111, soils: { sandy: 0.34, clay: 0.16, loam: 0.32, silt: 0.18 } },
  { id: 'kaolack', name: 'Kaolack', lat: 14.1652, lon: -16.0758, soils: { sandy: 0.30, clay: 0.18, loam: 0.34, silt: 0.18 } },
  { id: 'kaffrine', name: 'Kaffrine', lat: 14.1059, lon: -15.5503, soils: { sandy: 0.38, clay: 0.16, loam: 0.30, silt: 0.16 } },
  { id: 'louga', name: 'Louga', lat: 15.6144, lon: -16.2264, soils: { sandy: 0.62, clay: 0.08, loam: 0.20, silt: 0.10 } },
  { id: 'saint-louis', name: 'Saint-Louis', lat: 16.0179, lon: -16.4896, soils: { sandy: 0.34, clay: 0.22, loam: 0.16, silt: 0.28 } },
  { id: 'matam', name: 'Matam', lat: 15.6559, lon: -13.2554, soils: { sandy: 0.40, clay: 0.18, loam: 0.18, silt: 0.24 } },
  { id: 'tambacounda', name: 'Tambacounda', lat: 13.7708, lon: -13.6673, soils: { sandy: 0.32, clay: 0.26, loam: 0.26, silt: 0.16 } },
  { id: 'kedougou', name: 'Kédougou', lat: 12.5579, lon: -12.1807, soils: { sandy: 0.24, clay: 0.30, loam: 0.30, silt: 0.16 } },
  { id: 'kolda', name: 'Kolda', lat: 12.8983, lon: -14.9412, soils: { sandy: 0.22, clay: 0.34, loam: 0.30, silt: 0.14 } },
  { id: 'sedhiou', name: 'Sédhiou', lat: 12.7081, lon: -15.5569, soils: { sandy: 0.24, clay: 0.28, loam: 0.26, silt: 0.22 } },
  { id: 'ziguinchor', name: 'Ziguinchor', lat: 12.5681, lon: -16.2733, soils: { sandy: 0.20, clay: 0.30, loam: 0.26, silt: 0.24 } },
];

/** Nearest region by straight-line distance — enough for a 14-region country. */
export function nearestRegion(lat: number, lon: number): Region {
  const d = (r: Region) => {
    const dx = (r.lon - lon) * Math.cos((lat * Math.PI) / 180);
    const dy = r.lat - lat;
    return Math.hypot(dx, dy);
  };
  return [...REGIONS].sort((a, b) => d(a) - d(b))[0];
}

/** Senegal bounding box — outside it, the regional prior would be a lie. */
const SENEGAL = { lat0: 12.0, lat1: 16.8, lon0: -17.8, lon1: -11.2 };

/** Great-circle distance in km (haversine). */
export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLon = ((bLon - aLon) * Math.PI) / 180;
  const la1 = (aLat * Math.PI) / 180;
  const la2 = (bLat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface Place {
  region: Region;
  km: number; // distance to the region centroid
  inside: boolean; // inside Senegal
  reliable: boolean; // close enough for the prior to mean something
}

/**
 * Where the phone is, turned into a region we can actually use.
 * Beyond 120 km from the centroid, or outside the country, the prior is dropped
 * and the photo carries the whole reading — the UI says so instead of guessing.
 */
export function regionFor(lat: number, lon: number): Place {
  const region = nearestRegion(lat, lon);
  const km = Math.round(distanceKm(lat, lon, region.lat, region.lon));
  const inside = lat >= SENEGAL.lat0 && lat <= SENEGAL.lat1 && lon >= SENEGAL.lon0 && lon <= SENEGAL.lon1;
  return { region, km, inside, reliable: inside && km <= 120 };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function rgbToHsl(r: number, g: number, b: number) {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === rr) h = ((gg - bb) / d) % 6;
    else if (max === gg) h = (bb - rr) / d + 2;
    else h = (rr - gg) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s, l };
}

const hex = (n: number) => n.toString(16).padStart(2, '0');

/**
 * Downsamples the photo to 160 × 160 and measures it. Kept off the main thread
 * cost: one file read, one canvas draw, one pass over 25 600 pixels.
 */
export async function measurePhoto(file: File): Promise<SoilFeatures> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      const timer = setTimeout(() => reject(new Error('Décodage trop long')), 8000);
      i.onload = () => {
        clearTimeout(timer);
        resolve(i);
      };
      i.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Image illisible'));
      };
      i.src = url;
    });

    const S = 160;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas indisponible');

    // centre-crop so the soil fills the frame even in a portrait photo
    const side = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S);
    const { data } = ctx.getImageData(0, 0, S, S);

    let sL = 0;
    let sS = 0;
    let hx = 0;
    let hy = 0;
    let dark = 0;
    let pale = 0;
    let red = 0;
    let grey = 0;
    let warm = 0;
    let n = 0;
    const lum = new Float32Array(S * S);
    const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();

    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const { h, s, l } = rgbToHsl(r, g, b);
        sL += l;
        sS += s;
        hx += Math.cos((h * Math.PI) / 180);
        hy += Math.sin((h * Math.PI) / 180);
        if (l < 0.26) dark++;
        if (l > 0.7 && s < 0.16) pale++;
        if (h >= 4 && h <= 40 && s > 0.16) red++;
        if (s < 0.1) grey++;
        if (h >= 25 && h <= 68 && s >= 0.1 && s < 0.45 && l > 0.42) warm++;
        lum[y * S + x] = l;
        // 4×4 colour buckets → the five swatches shown in the UI
        const key = `${Math.round(r / 48)}-${Math.round(g / 48)}-${Math.round(b / 48)}`;
        const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
        bucket.n++;
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
        buckets.set(key, bucket);
        n++;
      }
    }

    // coarse texture: mean absolute neighbour difference (clods, gravel, straw)
    let diff = 0;
    let pairs = 0;
    for (let y = 0; y < S - 1; y++) {
      for (let x = 0; x < S - 1; x++) {
        const v = lum[y * S + x];
        diff += Math.abs(v - lum[y * S + x + 1]) + Math.abs(v - lum[(y + 1) * S + x]);
        pairs += 2;
      }
    }

    const swatches = [...buckets.values()]
      .sort((a, b) => b.n - a.n)
      .slice(0, 5)
      .map(({ n: count, r, g, b }) => `#${hex(Math.round(r / count))}${hex(Math.round(g / count))}${hex(Math.round(b / count))}`);

    const texture = clamp01((diff / pairs) * 8.5);
    return {
      lightness: sL / n,
      saturation: sS / n,
      hue: ((Math.atan2(hy / n, hx / n) * 180) / Math.PI + 360) % 360,
      texture,
      dark: dark / n,
      pale: pale / n,
      red: red / n,
      grey: grey / n,
      warm: warm / n,
      swatches,
      sharpness: clamp01(0.35 + texture * 0.9 + Math.abs(0.5 - sL / n) * 0.4),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface SoilReading {
  soil: SoilId;
  confidence: number; // 0…100
  probabilities: { soil: SoilId; p: number }[];
  moisture: number; // % — an estimate, labelled as such
  features: SoilFeatures;
  region: Region | null;
  source: 'photo' | 'region';
  notes: string[];
}

const SOIL_IDS: SoilId[] = ['loam', 'clay', 'sandy', 'silt'];

/**
 * Photo signals → four raw scores, then a softmax so the shares add up to 100 %.
 * A regional prior is blended in at 35 % when a region is known.
 */
export function estimateSoil(features: SoilFeatures, region: Region | null): SoilReading {
  const { lightness: L, saturation: S, texture: T, dark, pale, red, grey, warm } = features;

  const raw: Record<SoilId, number> = {
    // sand: pale, warm (yellow-beige), unsaturated, often dry on top
    sandy:
      1.1 * pale +
      1.05 * clamp01((L - 0.5) / 0.3) +
      0.6 * clamp01(1 - T) +
      0.9 * clamp01((0.32 - S) / 0.2) +
      0.9 * warm,
    // laterite / clay: red-orange oxides, saturated, heavy contrast
    clay: 1.7 * red + 0.9 * clamp01(S / 0.45) + 0.5 * clamp01(T) + 0.35 * clamp01((0.42 - L) / 0.2),
    // silt / alluvium: neutral grey, mid-light, smooth and dense (never warm)
    silt:
      1.35 * grey * clamp01(1 - warm * 2.2) +
      0.55 * clamp01(1 - Math.abs(L - 0.5) / 0.3) +
      0.45 * clamp01(1 - T) +
      0.3 * clamp01(1 - S / 0.3),
    // loam: dark organic matter, crumbly surface, mid saturation
    loam: 1.35 * dark + 0.75 * T + 0.6 * clamp01((0.3 - Math.abs(S - 0.28)) / 0.3) + 0.35 * clamp01((0.5 - L) / 0.25),
  };

  // impossible cases: a photo with nothing but sky or a wall
  const informative = clamp01(0.35 + T + Math.abs(0.5 - L));

  let probs = SOIL_IDS.map((id) => ({ id, v: Math.max(0.02, raw[id]) }));
  if (region) {
    probs = probs.map((p) => ({ ...p, v: p.v * 0.65 + region.soils[p.id] * 2.2 * 0.35 }));
  }
  const exp = (v: number) => Math.exp(v * 1.55);
  const sum = probs.reduce((a, p) => a + exp(p.v), 0);
  const probabilities = probs
    .map((p) => ({ soil: p.id, p: (exp(p.v) / sum) * 100 }))
    .sort((a, b) => b.p - a.p);

  const top = probabilities[0];
  const second = probabilities[1];
  // confidence = margin between first and second, tempered by how informative the photo is
  const margin = (top.p - second.p) / 100;
  const confidence = Math.round(Math.min(88, Math.max(38, 42 + margin * 95 * informative)));

  const moisture = Math.round(Math.min(72, Math.max(14, 18 + (1 - L) * 46 + S * 22)));

  const notes: string[] = [];
  if (features.pale > 0.3 || features.warm > 0.42) notes.push('Surface claire et beige : signature d’un sol sableux.');
  if (features.red > 0.28) notes.push('Teinte rouge-orangé marquée : oxydes de fer, typique des sols latéritiques.');
  if (features.grey > 0.35) notes.push('Teinte neutre et grise : dépôt alluvial ou sol lessivé.');
  if (features.dark > 0.24) notes.push('Part sombre importante : matière organique présente en surface.');
  if (features.texture > 0.55) notes.push('Surface grossière et contrastée : agrégats ou cailloux, sol travaillé.');
  if (features.texture < 0.16) notes.push('Surface lisse et uniforme : sol fin, peut-être tassé ou croûté.');
  if (notes.length === 0) notes.push('Photo peu contrastée : les indices restent faibles, la confiance est plafonnée.');
  notes.push('Estimation visuelle — un test de sol (pH, matière organique) reste la seule mesure fiable.');

  return {
    soil: top.soil,
    confidence,
    probabilities,
    moisture,
    features,
    region,
    source: region ? 'photo' : 'photo',
    notes,
  };
}

export { SOIL_IDS };
