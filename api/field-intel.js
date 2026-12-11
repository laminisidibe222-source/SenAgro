// /api/field-intel — soil + agro-climate for one point, from keyless public sources.
//
// GET /api/field-intel?lat=14.70&lon=-16.46
//   → { ok, lat, lon, insideSenegal, soil, climate, sources, errors, fetchedAt }
//
// Requires a session: the sources are free and keyless, but every call costs
// 2–6 s upstream, so the endpoint is not an open proxy.
import { requireAuth } from "./_lib/auth.js";
import { fetchFieldIntel } from "./_lib/fieldIntel.js";

const SENEGAL = { lat0: 12.0, lat1: 16.8, lon0: -17.8, lon1: -11.2 };

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Méthode non autorisée." });
  }

  const auth = await requireAuth(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const url = new URL(req.url ?? "/", "http://localhost");
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return res.status(400).json({ error: "lat et lon doivent être des coordonnées valides." });
  }

  // The advice module is written for West African cropping seasons; outside the
  // country the numbers are still real, but the sowing guidance is not.
  const insideSenegal =
    lat >= SENEGAL.lat0 && lat <= SENEGAL.lat1 && lon >= SENEGAL.lon0 && lon <= SENEGAL.lon1;

  try {
    const intel = await fetchFieldIntel(lat, lon);
    return res.status(200).json({ ...intel, insideSenegal });
  } catch (err) {
    console.error("field-intel failed:", err);
    return res.status(502).json({
      error: "Les sources satellite n'ont pas répondu. Réessayez dans un instant.",
    });
  }
}
