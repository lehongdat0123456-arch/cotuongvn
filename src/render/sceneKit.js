// Reference-camera math and small texture helpers shared by the board and panel scenes.
import * as THREE from '../vendor/three.module.min.js';

export const REF = { w: 756, h: 1344 };
// Least-squares fit of the reference photograph's board grid (rms 0.57 px).
export const CAM = { f: 1083.1, pitch: (53.51 * Math.PI) / 180, dist: 18.47, cx: 378.6, cy: 818.3, a: 0.936 };
export const KAI = '"XQKai", "Kaiti TC", "BiauKai", serif';

const S = Math.sin(CAM.pitch);
const C = Math.cos(CAM.pitch);
const ORIGIN = new THREE.Vector3(0, CAM.dist * S, CAM.dist * C);

export function referenceCamera() {
  const camera = new THREE.PerspectiveCamera();
  camera.position.copy(ORIGIN);
  camera.rotation.x = -CAM.pitch;
  const near = 1;
  const k = near / CAM.f;
  camera.projectionMatrix.makePerspective(-CAM.cx * k, (REF.w - CAM.cx) * k, CAM.cy * k, -(REF.h - CAM.cy) * k, near, 100);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld();
  return camera;
}

function ray(u, v) {
  const x = (u - CAM.cx) / CAM.f;
  const y = -(v - CAM.cy) / CAM.f;
  return new THREE.Vector3(x, y * C - S, -y * S - C);
}

/** World point seen at reference pixel (u, v) on the horizontal plane y. */
export function onY(u, v, y = 0) {
  const d = ray(u, v);
  return ORIGIN.clone().addScaledVector(d, (y - ORIGIN.y) / d.y);
}

/** World point seen at reference pixel (u, v) on the vertical plane z. */
export function onZ(u, v, z) {
  const d = ray(u, v);
  return ORIGIN.clone().addScaledVector(d, (z - ORIGIN.z) / d.z);
}

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Asset failed to load'));
    img.src = url;
  });
}

export function canvas(w, h, draw) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d'), w, h);
  return el;
}

/** Blur by resampling: canvas `filter` is not available in iOS Safari. */
export function soften(source, factor) {
  let current = source;
  const sizes = [];
  for (let f = 2; f < factor; f *= 2) sizes.push(f);
  sizes.push(factor);
  for (let i = sizes.length - 2; i >= 0; i--) sizes.push(sizes[i]);
  sizes.push(1);
  for (const f of sizes) {
    const input = current;
    current = canvas(Math.max(1, Math.round(source.width / f)), Math.max(1, Math.round(source.height / f)), (g, w, h) => {
      g.imageSmoothingQuality = 'high';
      g.drawImage(input, 0, 0, w, h);
    });
  }
  return current;
}

export function texture(source, color = true) {
  const t = new THREE.CanvasTexture(source);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Deterministic wood grain. */
export function woodCanvas(w, h, base, dark, light, streaks = 420) {
  return canvas(w, h, (g) => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < streaks; i++) {
      const y = rnd() * h;
      g.strokeStyle = rnd() > 0.45 ? dark : light;
      g.globalAlpha = 0.1 + rnd() * 0.22;
      g.lineWidth = 0.5 + rnd() * 3.5;
      g.beginPath();
      g.moveTo(-10, y);
      g.bezierCurveTo(w * 0.3, y + (rnd() - 0.5) * 26, w * 0.65, y + (rnd() - 0.5) * 26, w + 10, y + (rnd() - 0.5) * 18);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}

/** Warm palace-light environment so lacquer and brass have something to reflect. */
export function palaceEnvironment(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a100b');
  const lamp = (color, x, y, z, w, h) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  lamp('#ffcf8a', -7, 4, -6, 3, 4);
  lamp('#ffcf8a', 7, 4, -6, 3, 4);
  lamp('#8a6a4a', 0, 10, 0, 9, 9);
  lamp('#574236', 0, 2, 10, 14, 5);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0.04).texture;
  pmrem.dispose();
  return env;
}
