import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Carotte de sol — un bloc de terre cylindrique irrégulier, photographique,
 * avec trois horizons texturés (terre organique, argile sèche, sable graveleux),
 * cailloux, racines apparentes et un jeune plant. Lumière rasante, ombre portée,
 * rotation très lente. Aucune donnée affichée : c'est une illustration.
 */
export default function SoilSample() {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(33, el.clientWidth / el.clientHeight, 0.1, 60);
    camera.position.set(0.1, 1.75, 8.6);

    const loader = new THREE.TextureLoader();
    const load = (url: string, srgb: boolean) => {
      const t = loader.load(url);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return t;
    };

    const dup = (t: THREE.Texture, rx: number, ry: number) => {
      const c = t.clone();
      c.needsUpdate = true;
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(rx, ry);
      return c;
    };

    const soil = {
      diff: load("/tex/brown_mud_leaves_01_diff.jpg", true),
      nor: load("/tex/brown_mud_leaves_01_nor_gl.jpg", false),
      rough: load("/tex/brown_mud_leaves_01_rough.jpg", false),
    };
    const clay = {
      diff: load("/tex/dry_mud_field_001_diff.jpg", true),
      nor: load("/tex/dry_mud_field_001_nor_gl.jpg", false),
      rough: load("/tex/dry_mud_field_001_rough.jpg", false),
    };
    const sand = {
      diff: load("/tex/gravelly_sand_diff.jpg", true),
      nor: load("/tex/gravelly_sand_nor_gl.jpg", false),
      rough: load("/tex/gravelly_sand_rough.jpg", false),
    };

    // ── Value noise, used only to break the perfect cylinder ──
    const hash = (x: number, y: number, z: number) => {
      const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const vnoise = (x: number, y: number, z: number) => {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      const xf = x - xi, yf = y - yi, zf = z - zi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
      const c = (dx: number, dy: number, dz: number) => hash(xi + dx, yi + dy, zi + dz);
      return lerp(
        lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
        lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v),
        w,
      );
    };

    const core = new THREE.Group();
    scene.add(core);

    const R = 1.18;
    const H = { top: 0.62, mid: 0.92, low: 1.02 };
    const total = H.top + H.mid + H.low;

    /** Rayon irrégulier mais continu d'un horizon à l'autre. */
    const radiusAt = (theta: number, y: number) => {
      const n =
        vnoise(Math.cos(theta) * 1.7 + 4.1, y * 1.35, Math.sin(theta) * 1.7) * 0.055 +
        vnoise(Math.cos(theta) * 5.3, y * 3.1 + 2.2, Math.sin(theta) * 5.3) * 0.022;
      return R * (1 + n);
    };

    const strata: { h: number; tex: typeof sand; color: number; rough: number }[] = [
      { h: H.low, tex: sand, color: 0xb9a377, rough: 0.98 },
      { h: H.mid, tex: clay, color: 0xa0744a, rough: 0.95 },
      { h: H.top, tex: soil, color: 0x4a3a28, rough: 0.94 },
    ];

    let yCursor = -total / 2;
    const made: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    for (const s of strata) {
      const y0 = yCursor;
      const y1 = yCursor + s.h;
      yCursor = y1;
      const geo = new THREE.CylinderGeometry(1, 1, s.h, 140, 10, true);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const theta = Math.atan2(vz, vx);
        const worldY = (vy + (y0 + y1) / 2) / 1;
        const r = radiusAt(theta, worldY);
        const wobble = (vnoise(vx * 9, vy * 9 + 7, vz * 9) - 0.5) * 0.02;
        pos.setXYZ(i, Math.cos(theta) * (r + wobble), vy, Math.sin(theta) * (r + wobble));
      }
      geo.computeVertexNormals();
      // Même échelle de texel dans les deux axes : la terre ne s'étire plus.
      const circ = 2 * Math.PI * R;
      const repX = 5;
      const repY = Math.max(0.35, s.h / (circ / repX));
      const mat = new THREE.MeshStandardMaterial({
        map: dup(s.tex.diff, repX, repY),
        normalMap: dup(s.tex.nor, repX, repY),
        roughnessMap: dup(s.tex.rough, repX, repY),
        color: s.color,
        roughness: s.rough,
        metalness: 0,
      });
      mat.normalScale.set(1.1, 1.1);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = (y0 + y1) / 2;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      core.add(mesh);
      made.push(geo);
      mats.push(mat);

      // Plateau supérieur : disque légèrement bombé, même terre.
      if (s.tex === soil) {
        const cap = new THREE.CircleGeometry(R * 1.02, 140, 0, Math.PI * 2);
        const cp = cap.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < cp.count; i++) {
          const vx = cp.getX(i), vy = cp.getY(i);
          const theta = Math.atan2(vy, vx);
          const d = Math.hypot(vx, vy) / R;
          const r = radiusAt(theta, y1);
          const dome = -0.03 * (1 - d * d) + (vnoise(vx * 6, 3, vy * 6) - 0.5) * 0.012;
          cp.setXYZ(i, Math.cos(theta) * r * d, dome, -Math.sin(theta) * r * d);
        }
        cap.computeVertexNormals();
        const capMat = new THREE.MeshStandardMaterial({
          map: dup(soil.diff, 1.6, 1.6),
          normalMap: dup(soil.nor, 1.6, 1.6),
          roughnessMap: dup(soil.rough, 1.6, 1.6),
          color: 0x6d5c44,
          roughness: 0.96,
          metalness: 0,
        });
        capMat.normalScale.set(1.15, 1.15);
        const capMesh = new THREE.Mesh(cap, capMat);
        capMesh.rotation.x = -Math.PI / 2;
        capMesh.position.y = y1;
        capMesh.castShadow = true;
        capMesh.receiveShadow = true;
        core.add(capMesh);
        made.push(cap);
        mats.push(capMat);
      }
    }

    // ── Liserés sombres aux limites d'horizons ──
    const seamMat = new THREE.MeshStandardMaterial({ color: 0x241a0f, roughness: 0.95 });
    for (const h of [H.low, H.low + H.mid]) {
      const ringGeo = new THREE.TorusGeometry(R * 1.0, 0.017, 6, 120);
      const ring = new THREE.Mesh(ringGeo, seamMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -total / 2 + h;
      ring.castShadow = false;
      core.add(ring);
      made.push(ringGeo);
    }
    mats.push(seamMat);

    // ── Résidus de surface : pailles et petits débris ──
    const litterMat = new THREE.MeshStandardMaterial({ color: 0xc2a86f, roughness: 0.9, side: THREE.DoubleSide });
    const litterGeo = new THREE.PlaneGeometry(1, 0.18);
    for (let i = 0; i < 44; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 0.1 + Math.random() * R * 0.8;
      const m = new THREE.Mesh(litterGeo, litterMat);
      const s = 0.05 + Math.random() * 0.09;
      m.scale.set(s, s, s);
      m.position.set(Math.cos(a) * dist, total / 2 + 0.008 + Math.random() * 0.004, Math.sin(a) * dist);
      m.rotation.set(-Math.PI / 2 + (Math.random() - 0.5) * 0.5, Math.random() * Math.PI, Math.random() * 0.4);
      m.castShadow = true;
      core.add(m);
    }

    // ── Cailloux posés sur la terre ──
    const pebbleGeo = new THREE.DodecahedronGeometry(1, 0);
    const pebbleMat = new THREE.MeshStandardMaterial({
      map: dup(sand.diff, 2, 2),
      normalMap: dup(sand.nor, 2, 2),
      color: 0xb7ab96,
      roughness: 0.9,
      metalness: 0,
    });
    const pebbles = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 0.18 + Math.random() * (R * 0.72);
      const s = 0.026 + Math.random() * 0.05;
      const m = new THREE.Mesh(pebbleGeo, pebbleMat);
      m.scale.set(s, s * (0.6 + Math.random() * 0.5), s * (0.8 + Math.random() * 0.4));
      m.position.set(Math.cos(a) * dist, total / 2 + 0.005, Math.sin(a) * dist);
      m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      m.castShadow = true;
      pebbles.add(m);
    }
    core.add(pebbles);

    // ── Mottes et graviers tombés au pied de la carotte ──
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = R * (0.95 + Math.random() * 0.5);
      const s = 0.03 + Math.random() * 0.05;
      const m = new THREE.Mesh(pebbleGeo, pebbleMat);
      m.scale.set(s, s * 0.75, s);
      m.position.set(Math.cos(a) * dist, -total / 2 + s * 0.35, Math.sin(a) * dist);
      m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      m.castShadow = true;
      m.receiveShadow = true;
      core.add(m);
    }

    // ── Racines affleurantes ──
    const rootMat = new THREE.MeshStandardMaterial({ color: 0xd9c6a4, roughness: 0.85 });
    for (let i = 0; i < 3; i++) {
      const a = -0.7 + i * 1.1 + Math.random() * 0.4;
      const pts = [
        new THREE.Vector3(Math.cos(a) * 0.22, total / 2 + 0.01, Math.sin(a) * 0.22),
        new THREE.Vector3(Math.cos(a + 0.2) * 0.36, total / 2 - 0.1, Math.sin(a + 0.2) * 0.36),
        new THREE.Vector3(Math.cos(a + 0.35) * 0.5, total / 2 - 0.26, Math.sin(a + 0.35) * 0.5),
        new THREE.Vector3(Math.cos(a + 0.5) * 0.62, total / 2 - 0.44, Math.sin(a + 0.5) * 0.62),
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      const g = new THREE.TubeGeometry(curve, 22, 0.009, 5, false);
      const m = new THREE.Mesh(g, rootMat);
      m.castShadow = true;
      core.add(m);
      made.push(g);
    }

    // ── Jeune plant : tiges courbes, feuilles fines ──
    const plant = new THREE.Group();
    plant.position.y = total / 2;
    core.add(plant);

    // Petit monticule de terre au pied du plant : il « sort » du sol.
    const moundGeo = new THREE.SphereGeometry(0.19, 20, 14);
    const moundMat = new THREE.MeshStandardMaterial({
      map: dup(soil.diff, 1.2, 1.2),
      normalMap: dup(soil.nor, 1.2, 1.2),
      color: 0x5d4a33,
      roughness: 0.96,
    });
    const mound = new THREE.Mesh(moundGeo, moundMat);
    mound.scale.set(1, 0.32, 1);
    mound.position.y = -0.02;
    mound.receiveShadow = true;
    mound.castShadow = true;
    plant.add(mound);
    made.push(moundGeo);
    mats.push(moundMat);

    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x4f8f3a,
      roughness: 0.62,
      metalness: 0,
      side: THREE.DoubleSide,
    });

    const blade = (height: number, lean: number, rot: number, tint: number) => {
      const segs = 10;
      const w = 0.028;
      const pos: number[] = [];
      const idx: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const y = height * t;
        const bend = lean * t * t;
        const halfW = (w * (1 - t * 0.92)) / 2;
        pos.push(-halfW, y, bend, halfW, y, bend * 1.04);
        normals.push(0, 0.25, 1, 0, 0.25, 1);
        uvs.push(0, t, 1, t);
        if (i < segs) {
          const k = i * 2;
          idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: tint, roughness: 0.6, side: THREE.DoubleSide }));
      const mat = m.material as THREE.MeshStandardMaterial;
      m.rotation.y = rot;
      m.castShadow = true;
      plant.add(m);
      made.push(g);
      mats.push(mat);
      return m;
    };

    const greens = [0x4f8f3a, 0x5a9a3f, 0x467f33, 0x63a548, 0x538f39];
    for (let i = 0; i < 11; i++) {
      blade(0.34 + Math.random() * 0.3, 0.1 + Math.random() * 0.2, (i / 11) * Math.PI * 2 + Math.random() * 0.4, greens[i % greens.length]);
    }
    // deux feuilles plus larges
    for (let i = 0; i < 2; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), bladeMat.clone());
      leaf.scale.set(1, 0.16, 0.55);
      leaf.position.set(i ? 0.1 : -0.09, 0.16 + i * 0.06, i ? 0.02 : -0.03);
      leaf.rotation.set(0.2, i ? 0.7 : -0.8, i ? 0.25 : -0.2);
      leaf.castShadow = true;
      plant.add(leaf);
    }

    // ── Sol de contact (ombre portée) ──
    const shadowPlane = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 64),
      new THREE.ShadowMaterial({ color: 0x1b1813, opacity: 0.26 }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -total / 2 - 0.001;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    // Ombre douce de contact, pour que la base ne « flotte » pas.
    const aoCanvas = document.createElement("canvas");
    aoCanvas.width = aoCanvas.height = 256;
    const actx = aoCanvas.getContext("2d")!;
    const grad = actx.createRadialGradient(128, 128, 8, 128, 128, 126);
    grad.addColorStop(0, "rgba(35,27,17,0.55)");
    grad.addColorStop(0.55, "rgba(35,27,17,0.26)");
    grad.addColorStop(1, "rgba(35,27,17,0)");
    actx.fillStyle = grad;
    actx.fillRect(0, 0, 256, 256);
    const aoTex = new THREE.CanvasTexture(aoCanvas);
    aoTex.colorSpace = THREE.SRGBColorSpace;
    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(R * 3.1, R * 3.1),
      new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false }),
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = -total / 2 + 0.002;
    scene.add(ao);

    // ── Lumière : soleil rasant + ciel + contre-jour ──
    scene.add(new THREE.HemisphereLight(0xe8eef0, 0x6a5638, 0.85));
    const sun = new THREE.DirectionalLight(0xfff1d8, 2.35);
    sun.position.set(-3.2, 7.6, 4.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 16;
    sun.shadow.camera.left = -2.6;
    sun.shadow.camera.right = 2.6;
    sun.shadow.camera.top = 2.6;
    sun.shadow.camera.bottom = -2.6;
    sun.shadow.bias = -0.0006;
    sun.shadow.radius = 2.2;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0xcfe0ff, 0.55);
    rim.position.set(3.8, 2.2, -2.6);
    scene.add(rim);

    // ── Cadrage ──
    core.position.y = -0.28;
    core.rotation.y = -0.42;

    // Sur grand écran la carotte s'écarte du texte, sur mobile elle reste au centre.
    const place = () => {
      if (!el) return;
      core.position.x = 0;
    };

    const onResize = () => {
      if (!el) return;
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
      place();
    };
    place();

    const pointer = { x: 0, y: 0 };
    const onPointer = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };

    let raf = 0;
    let t = 0;
    const start = performance.now();

    const render = (now: number) => {
      t = (now - start) / 1000;
      core.rotation.y = -0.42 + t * 0.075 + pointer.x * 0.16;
      core.rotation.x = pointer.y * 0.03;
      camera.position.x += (0.2 + pointer.x * 0.3 - camera.position.x) * 0.05;
      camera.position.y += (1.85 - pointer.y * 0.22 - camera.position.y) * 0.05;
      camera.lookAt(0, 0.12, 0);
      renderer.render(scene, camera);
      if (!reduced) raf = requestAnimationFrame(render);
    };

    render(start);
    // Première image seulement si l'utilisateur a réduit les animations.
    if (!reduced) {
      window.addEventListener("pointermove", onPointer, { passive: true });
    }
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("resize", onResize);
      made.forEach((g) => g.dispose());
      ao.geometry.dispose();
      (ao.material as THREE.Material).dispose();
      aoTex.dispose();
      pebbleGeo.dispose();
      pebbleMat.dispose();
      mats.forEach((m) => m.dispose());
      Object.values(soil).forEach((t2) => t2.dispose());
      Object.values(clay).forEach((t2) => t2.dispose());
      Object.values(sand).forEach((t2) => t2.dispose());
      renderer.dispose();
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={container} className="absolute inset-0" aria-hidden />;
}
