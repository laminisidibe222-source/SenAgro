/**
 * Reading a parcel from its coordinates.
 *
 * The farmer gives two things: a position and a surface. Everything technical —
 * soil texture, pH, organic carbon, rain, dry spell, soil moisture — comes from
 * this module, which asks our own `/api/field-intel` (SoilGrids 2.0 + Open-Meteo
 * ERA5). The browser never talks to those upstream services directly.
 *
 * Nothing here is invented. A value the sources do not publish stays `null`, and
 * every caller must render it as "données indisponibles" instead of a fake number.
 */
import { apiFetch } from "./api";
import type { SoilId } from "./soilPhoto";

export interface FieldIntelSoil {
  depth: string;
  texture: string | null;
  clayPct: number | null;
  sandPct: number | null;
  siltPct: number | null;
  clayDeepPct: number | null;
  phh2o: number | null;
  organicCarbonPct: number | null;
  cec: number | null;
  bulkDensity: number | null;
  shares: Record<SoilId, number> | null;
}

export interface FieldIntelClimate {
  rain90: number | null;
  rain30: number | null;
  rain7: number | null;
  forecast7: number | null;
  et0_30: number | null;
  balance30: number | null;
  drySpell: number | null;
  moisturePct: number | null;
  deepMoisturePct: number | null;
  soilTempC: number | null;
  tmaxC: number | null;
  tminC: number | null;
  start: string | null;
  end: string | null;
  forecastFrom: string | null;
  advice: string[];
}

export interface FieldIntelSource {
  name: string;
  what: string;
  resolution: string;
  url: string;
  available: boolean;
  /** why a source answered a different point than the one requested */
  note?: string;
}

export interface FieldIntel {
  ok: boolean;
  lat: number;
  lon: number;
  insideSenegal?: boolean;
  /** how far from the requested point the soil figure came from, in metres */
  sampleOffsetM?: number | null;
  soil: FieldIntelSoil | null;
  climate: FieldIntelClimate | null;
  sources: FieldIntelSource[];
  errors: string[];
  fetchedAt: string;
  cached?: boolean;
}

/* ── cache ─────────────────────────────────────────────────────────────────
 * SoilGrids answers in 2–6 s and is occasionally flaky. The same rounded point
 * (≈ 220 m) is reused for 6 h, so moving around a field costs one request.
 * ------------------------------------------------------------------------ */

const CACHE_KEY = "senagro.fieldintel.v1";
const CACHE_TTL = 6 * 60 * 60 * 1000;
const CACHE_MAX = 60;

type CacheEntry = { at: number; data: FieldIntel };

function readCache(key: string): FieldIntel | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const all = JSON.parse(raw) as Record<string, CacheEntry>;
    const hit = all[key];
    if (!hit || Date.now() - hit.at > CACHE_TTL) return null;
    return { ...hit.data, cached: true };
  } catch {
    return null;
  }
}

function writeCache(key: string, data: FieldIntel) {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, CacheEntry>) : {};
    all[key] = { at: Date.now(), data: { ...data, cached: false } };
    const keys = Object.keys(all);
    if (keys.length > CACHE_MAX) {
      keys
        .sort((a, b) => all[a].at - all[b].at)
        .slice(0, keys.length - CACHE_MAX)
        .forEach((k) => delete all[k]);
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch {
    /* mode privé : on réessaiera simplement */
  }
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** The soil + climate reading for one point, cached for 6 h. */
export async function getFieldIntel(
  lat: number,
  lon: number
): Promise<{ data: FieldIntel | null; error: string | null; cached: boolean }> {
  const key = `${round3(lat)},${round3(lon)}`;
  const cached = readCache(key);
  if (cached) return { data: cached, error: null, cached: true };

  const { data, error } = await apiFetch(
    `/api/field-intel?lat=${round3(lat)}&lon=${round3(lon)}`,
    { method: "GET", timeoutMs: 32_000 }
  );
  if (error) return { data: null, error: error.message, cached: false };

  writeCache(key, data as FieldIntel);
  return { data: data as FieldIntel, error: null, cached: false };
}

/**
 * The four app buckets are coarse. The one with the largest measured share wins;
 * a tie or missing texture returns null so the caller can ask instead of guess.
 */
export function soilIdFromShares(shares: Record<SoilId, number> | null): SoilId | null {
  if (!shares) return null;
  const entries = (Object.entries(shares) as [SoilId, number][]).sort((a, b) => b[1] - a[1]);
  if (entries.length < 2) return entries[0]?.[0] ?? null;
  const [top, second] = entries;
  if (top[1] - second[1] < 0.05) return null; // too close to call
  return top[0];
}

/** App bucket labels, in the order the form displays them. */
export const SOIL_ORDER: SoilId[] = ["sandy", "loam", "clay", "silt"];

/* ── satellite tiles ─────────────────────────────────────────────────────── */

export interface TileSet {
  tiles: { url: string; left: number; top: number }[];
  /** pixel position of the point inside the whole grid */
  px: number;
  py: number;
  /** grid width/height in pixels */
  width: number;
  zoom: number;
}

/**
 * A 3 × 3 block of Esri World Imagery tiles around the point (keyless, no proxied
 * request). The point's exact pixel position is returned so the card can centre
 * a crosshair on the field itself rather than on the tile corner.
 */
export function satelliteTiles(lat: number, lon: number, zoom = 16): TileSet {
  const n = 2 ** zoom;
  const x = ((lon + 180) / 360) * n;
  const rad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;

  const cx = Math.floor(x);
  const cy = Math.floor(y);
  const half = 1; // 3 × 3

  const tiles: TileSet["tiles"] = [];
  for (let dy = -half; dy <= half; dy++) {
    for (let dx = -half; dx <= half; dx++) {
      const tx = cx + dx;
      const ty = cy + dy;
      tiles.push({
        url:
          `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/` +
          `${zoom}/${ty}/${tx}`,
        left: (dx + half) * 256,
        top: (dy + half) * 256,
      });
    }
  }

  return {
    tiles,
    px: (x - (cx - half)) * 256,
    py: (y - (cy - half)) * 256,
    width: (2 * half + 1) * 256,
    zoom,
  };
}

/** Format a nullable number with a unit, or the honest fallback. */
export function fmt(v: number | null | undefined, unit = "", digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return `${v.toLocaleString("fr-FR", { maximumFractionDigits: digits })}${unit}`;
}
