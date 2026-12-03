import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Photo de ferme intégrée avec réaction 3D : la photo est posée sur une grille
 * dense, et une carte de profondeur (déduite de la luminance — le sol sombre est
 * proche, le ciel clair est loin) soulève la géométrie. Quand la souris ou le
 * doigt bouge, la caméra pivote : les premiers plans glissent plus vite que
 * l'horizon. Une carte de normales issue de cette profondeur donne le relief.
 *
 * Ce n'est pas une image découpée en calques : c'est une seule photo plaquée
 * sur une surface déformée, donc pas de halo ni de bord découpé.
 */
export default function FarmReactive({ src = "/scenes/hero-farm.jpg" }: { src?: string }) {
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
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, el.clientWidth / el.clientHeight, 0.1, 20);
    camera.position.set(0, 0, 3.1);

    const group = new THREE.Group();
    scene.add(group);

    scene.add(new THREE.AmbientLight(0xffffff, 1.05));
    const key = new THREE.DirectionalLight(0xfff2dc, 1.25);
    key.position.set(-2.4, 3.2, 4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.45);
    fill.position.set(2.6, -1.4, 3);
    scene.add(fill);

    let plane: THREE.Mesh | null = null;
    let geo: THREE.PlaneGeometry | null = null;
    let mat: THREE.MeshStandardMaterial | null = null;
    let tex: THREE.Texture | null = null;
    let depthTex: THREE.DataTexture | null = null;
    let normalTex: THREE.DataTexture | null = null;
    let raf = 0;
    let disposed = false;

    const img = new Image();
    img.decoding = "async";
    img.src = src;

    /** Profondeur + normales calculées une fois, en 320 px de large. */
    const buildMaps = () => {
      const W = 320;
      const H = Math.max(2, Math.round((img.height / img.width) * W));
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, W, H);
      const src32 = ctx.getImageData(0, 0, W, H).data;

      let lum = new Float32Array(W * H);
      for (let i = 0; i < W * H; i++) {
        lum[i] = (0.2126 * src32[i * 4] + 0.7152 * src32[i * 4 + 1] + 0.0722 * src32[i * 4 + 2]) / 255;
      }
      // Deux passes de flou 3×3 : la profondeur doit être lisse, sinon la surface vibre.
      for (let pass = 0; pass < 2; pass++) {
        const out = new Float32Array(W * H);
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            let sum = 0;
            let n = 0;
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                const xx = Math.min(W - 1, Math.max(0, x + dx));
                const yy = Math.min(H - 1, Math.max(0, y + dy));
                sum += lum[yy * W + xx];
                n++;
              }
            }
            out[y * W + x] = sum / n;
          }
        }
        lum = out;
      }

      // Sombre = proche (sol, feuillage) ; clair = loin (ciel, horizon brumeux).
      const depth = new Uint8Array(W * H * 4);
      const depthF = new Float32Array(W * H);
      for (let i = 0; i < W * H; i++) {
        const d = Math.min(1, Math.max(0, (1 - lum[i] - 0.18) / 0.72));
        depthF[i] = d;
        const v = Math.round(d * 255);
        depth[i * 4] = depth[i * 4 + 1] = depth[i * 4 + 2] = v;
        depth[i * 4 + 3] = 255;
      }

      // Normales tangentes par Sobel sur la profondeur.
      const nrm = new Uint8Array(W * H * 4);
      const at = (x: number, y: number) => depthF[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
          const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
          const nx = -dx * 2.2;
          const ny = -dy * 2.2;
          const len = Math.hypot(nx, ny, 1);
          const i = (y * W + x) * 4;
          nrm[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
          nrm[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
          nrm[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
          nrm[i + 3] = 255;
        }
      }

      depthTex = new THREE.DataTexture(depth, W, H, THREE.RGBAFormat);
      depthTex.needsUpdate = true;
      normalTex = new THREE.DataTexture(nrm, W, H, THREE.RGBAFormat);
      normalTex.needsUpdate = true;
      normalTex.colorSpace = THREE.NoColorSpace;

      tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      tex.needsUpdate = true;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;

      const aspect = img.width / img.height;
      geo = new THREE.PlaneGeometry(aspect, 1, 200, Math.round(200 / aspect));
      const scale = 0.34;
      mat = new THREE.MeshStandardMaterial({
        map: tex,
        displacementMap: depthTex,
        displacementScale: scale,
        displacementBias: -scale * 0.35,
        normalMap: normalTex,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.94,
        metalness: 0,
      });
      plane = new THREE.Mesh(geo, mat);
      group.add(plane);
      fit();
    };

    /** La photo couvre la zone, quelle que soit sa forme. */
    const fit = () => {
      if (!plane || !geo) return;
      const aspect = img.width / img.height;
      const viewH = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
      const viewW = viewH * (el.clientWidth / el.clientHeight);
      const cover = Math.max(viewW / aspect, viewH / 1);
      plane.scale.set(cover * 1.04, cover * 1.04, 1);
    };

    img.onload = () => {
      if (disposed) return;
      buildMaps();
    };
    img.onerror = () => {
      // Photo absente : on laisse le fond papier, rien d'autre.
    };

    const pointer = { x: 0, y: 0 };
    const onPointer = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };

    const onResize = () => {
      if (!el) return;
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
      fit();
    };
    window.addEventListener("resize", onResize);
    if (!reduced) window.addEventListener("pointermove", onPointer, { passive: true });

    const clock = new THREE.Clock();
    const state = { rx: 0, ry: 0 };
    const render = () => {
      const t = reduced ? 0 : clock.getElapsedTime();
      const targetRy = reduced ? 0 : pointer.x * 0.09;
      const targetRx = reduced ? 0 : -pointer.y * 0.06;
      state.rx += (targetRx - state.rx) * 0.06;
      state.ry += (targetRy - state.ry) * 0.06;

      // Le groupe pivote, la caméra recule à peine : les avant-plans glissent
      // plus vite que l'horizon, comme en se penchant vers une vraie scène.
      group.rotation.x = state.rx;
      group.rotation.y = state.ry;
      group.position.x = reduced ? 0 : -state.ry * 0.22;
      group.position.y = reduced ? 0 : state.rx * 0.18;
      if (!reduced) {
        camera.position.z = 3.1 + Math.sin(t * 0.35) * 0.02;
        group.rotation.z = Math.sin(t * 0.18) * 0.004;
      }
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
      if (!reduced) raf = requestAnimationFrame(render);
    };
    render();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
      geo?.dispose();
      mat?.dispose();
      tex?.dispose();
      depthTex?.dispose();
      normalTex?.dispose();
      renderer.dispose();
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
    };
  }, [src]);

  return <div ref={container} className="absolute inset-0" aria-hidden />;
}
