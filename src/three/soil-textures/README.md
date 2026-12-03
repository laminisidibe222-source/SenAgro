# Textures de la carotte de sol (non embarquées)

Ces scans CC0 de Poly Haven servaient au hero « carotte de sol », remplacé par la
photo de ferme réactive (`src/three/FarmReactive.tsx`). Ils ne sont plus dans
`public/` pour ne pas faire télécharger 1,4 Mo inutiles sur mobile.

`SoilSample.tsx` les attend à `/tex/...` : pour le réutiliser, remettez ce dossier
dans `public/tex/` et réimportez le composant.

| Asset | Rôle | Licence |
| --- | --- | --- |
| `brown_mud_leaves_01` | horizon organique, surface | CC0 |
| `dry_mud_field_001` | sous-sol argileux | CC0 |
| `gravelly_sand` | horizon profond, cailloux | CC0 |
