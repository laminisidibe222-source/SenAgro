/**
 * The whole product in one glance: a photo of the plot on the left, the reading
 * that comes out of it on the right, and a hand-drawn arrow between the two.
 *
 * Everything shown here is what the app actually returns from
 * `src/lib/soilPhoto.ts` → `estimateSoil()` — no invented percentages.
 */
export default function SoilReadMock() {
  return (
    <div className="srm" aria-label="Exemple : photo de la parcelle, lecture du sol, culture conseillée">
      {/* ── photo card ─────────────────────────────────────── */}
      <figure className="srm-photo">
        <div className="srm-photo-inner">
          <img
            src="/scenes/soil-closeup.jpg"
            alt="Gros plan d’un sol sableux sec, avec mottes et brins de paille"
            width="880"
            height="880"
            loading="lazy"
            decoding="async"
          />
          {/* scan brackets */}
          <svg className="srm-scan" viewBox="0 0 100 100" aria-hidden="true">
            <path d="M4 18V6h14M82 6h14v12M96 82v12H82M18 94H4V82" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span className="srm-live"><i /> Lecture en cours</span>
          <figcaption className="srm-cap">
            <span>Parcelle · Kaolack</span>
            <span>1 photo</span>
          </figcaption>
        </div>
      </figure>

      {/* hand-drawn arrow, the same trick Cal AI uses between its two screens */}
      <svg className="srm-arrow" viewBox="0 0 120 80" aria-hidden="true">
        <path d="M6 10c34 4 58 22 66 52" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="1 0" />
        <path d="M60 52l14 12 12-16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      {/* ── result card ────────────────────────────────────── */}
      <div className="srm-result">
        <div className="srm-result-inner">
          <p className="srm-eyebrow">Lecture du sol</p>

          <div className="srm-soil">
            <div>
              <span className="srm-label">Sol estimé</span>
              <b className="srm-value">Sableux</b>
            </div>
            <div className="srm-pct">
              <b>71 %</b>
              <span>confiance</span>
            </div>
          </div>
          <div className="srm-bar" aria-hidden="true"><i style={{ width: '71%' }} /></div>

          <div className="srm-grid">
            <div><span className="srm-label">Humidité</span><b>38 %</b></div>
            <div><span className="srm-label">Surface</span><b>grossière</b></div>
          </div>

          <div className="srm-crop">
            <span className="srm-label">Culture conseillée</span>
            <div className="srm-crop-row">
              <b>Arachide</b>
              <span className="srm-score">81<span>/100</span></span>
            </div>
            <p>Sable léger · pH 5,3–6,8 · semis juin</p>
          </div>

          <p className="srm-foot">Estimation · à confirmer par un test de sol</p>
        </div>
      </div>

      {/* floating annotations tied to the real numbers */}
      <span className="srm-chip srm-chip--2">Texture · grossière</span>
      <span className="srm-chip srm-chip--3">Arachide · 81/100</span>
    </div>
  );
}
