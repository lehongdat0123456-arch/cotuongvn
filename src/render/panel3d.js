// Free-standing wooden score panel: its own scene and fixed camera, so the 3D/2D switch never moves it.
import * as THREE from '../vendor/three.module.min.js';
import { CAM, KAI, referenceCamera, canvas, texture, woodCanvas } from './sceneKit.js';

const W = 196; // panel units
const H = 496;
// Panel corners on the reference: top-left, top-right, bottom-right, bottom-left.
const QUAD = [[23, 95], [218.5, 93], [238.5, 579], [58, 599]];
const DEPTH = 15;
const SCALE = 4;

/** Homography taking panel units to reference pixels. */
const toRef = (() => {
  const src = [[0, 0], [W, 0], [W, H], [0, H]];
  const m = src.flatMap(([x, y], i) => {
    const [u, v] = QUAD[i];
    return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]];
  });
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const k = m[r][c] / m[c][c];
      for (let j = c; j < 9; j++) m[r][j] -= k * m[c][j];
    }
  }
  const h = m.map((row, i) => row[8] / row[i]);
  return (x, y) => {
    const d = h[6] * x + h[7] * y + 1;
    return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d];
  };
})();

const at = (u, v, depth) => new THREE.Vector3(((u - CAM.cx) / CAM.f) * depth, (-(v - CAM.cy) / CAM.f) * depth, -depth);

/** Touch targets in panel units: [x, y, width, height]. */
export const PANEL_ZONES = {
  history: [16, 164, 164, 230],
  view3d: [28, 394, 70, 48],
  view2d: [98, 394, 70, 48],
  undo: [10, 443, 48, 72],
  draw: [58, 443, 44, 72],
  resign: [102, 443, 44, 72],
  settings: [146, 443, 44, 72],
};

export function zoneBox(name) {
  const [x, y, w, h] = PANEL_ZONES[name];
  const pts = [toRef(x, y), toRef(x + w, y), toRef(x + w, y + h), toRef(x, y + h)];
  const us = pts.map((p) => p[0]);
  const vs = pts.map((p) => p[1]);
  return { left: Math.min(...us), top: Math.min(...vs), width: Math.max(...us) - Math.min(...us), height: Math.max(...vs) - Math.min(...vs) };
}

function box(g, x, y, w, h, r, fill, stroke, lw = 1) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}

function text(g, value, x, y, size, color = '#e6cf9a', max, weight = 500) {
  g.font = `${weight} ${size}px ${KAI}`;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(value, x, y, max);
}

function gear(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const k = i % 4 < 2 ? r : r * 0.74;
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.closePath();
  g.moveTo(x + r * 0.32, y);
  g.arc(x, y, r * 0.32, 0, Math.PI * 2, true);
  g.fill('evenodd');
}

/** Paints the live face from real game data. */
function paintFace(g, wood, s) {
  g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  g.drawImage(wood, 0, 0, W, H);
  box(g, 16, 14, W - 32, H - 28, 2, null, 'rgba(190,154,92,0.45)', 0.8);

  const goldFill = g.createLinearGradient(0, 30, 0, 82);
  goldFill.addColorStop(0, '#fff0bd');
  goldFill.addColorStop(0.5, '#e2c37c');
  goldFill.addColorStop(1, '#a8823f');
  g.shadowColor = '#000';
  g.shadowOffsetY = 6;
  text(g, '御弈', 87, 59, 48, goldFill, 100);
  g.shadowColor = 'transparent';
  g.shadowOffsetY = 0;
  box(g, 144, 52, 17, 30, 7, '#2a1a0c', '#c2a061', 1.4);
  text(g, '御', 152.5, 61, 10);
  text(g, '寶', 152.5, 73, 10);

  // players, clocks, turn
  box(g, 18, 101, 160, 47, 6, 'rgba(48,36,24,0.55)', '#8d7248');
  box(g, 21, 104, 154, 41, 4, null, 'rgba(141,114,72,0.45)', 0.6);
  const player = (x, tx, char, name, time, active, fill, ink) => {
    g.beginPath();
    g.arc(x, 122, 12, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = '#c2a061';
    g.lineWidth = active ? 2.2 : 0.8;
    g.stroke();
    text(g, char, x, 123, 15, ink);
    text(g, name, tx, 115, 13, '#efe3c4', 32);
    text(g, time, tx, 131, 11.5, '#cdbb92', 32);
    if (active) text(g, '▲', x, 140, 8, '#f3dca2');
  };
  player(35, 62, '帥', s.redName, s.redTime, s.turn === 'red' && !s.over, '#f1efe6', '#2a100b');
  player(161, 134, '將', s.blackName, s.blackTime, s.turn === 'black' && !s.over, '#123522', '#2CE07F');
  box(g, 80, 114, 37, 18, 6, '#3d2f1c', '#c2a061');
  text(g, s.pill, 98.5, 123.5, 9.5, '#f3e3b4', 34);

  // move history
  box(g, 18, 166, 160, 238, 7, 'rgba(10,8,6,0.5)', '#8d7248');
  box(g, 21, 169, 154, 25, 4, '#3a2c1c', '#8d7248', 0.7);
  text(g, s.historyTitle, 98, 182, 17, '#eed9a4', 140);
  if (!s.rows.length) text(g, s.noMoves, 98, 222, 12, '#a8966f', 140);
  s.rows.forEach(([n, red, black], i) => {
    const y = 198 + i * 20.3;
    box(g, 24, y, 148, 17.5, 2, i % 2 ? 'rgba(66,50,31,0.5)' : 'rgba(84,64,40,0.55)');
    text(g, String(n), 32, y + 9, 8, '#8f7d59');
    text(g, red, 70, y + 9.5, 13, '#f1ead6', 60);
    if (black) text(g, black, 136, y + 9.5, 13, '#d9c79c', 60);
  });

  // view toggle
  box(g, 50, 415, 96, 20, 10, '#1b140d', '#8d7248');
  const on3d = s.view === '3d';
  box(g, on3d ? 52 : 99, 417, 45, 16, 8, '#6a5130', '#e0c586', 0.8);
  text(g, '3D', 74, 425.5, 12, on3d ? '#fff3d0' : '#8f7d59', 40, 700);
  text(g, '2D', 122, 425.5, 12, on3d ? '#8f7d59' : '#fff3d0', 40, 700);

  // actions
  [[15, 41, s.undo], [60, 40, s.draw], [104, 40, s.resign], [148, 33, null]].forEach(([x, w, label]) => {
    const fill = g.createLinearGradient(0, 446, 0, 475);
    fill.addColorStop(0, '#5a4428');
    fill.addColorStop(1, '#2e2114');
    box(g, x, 447, w, 28, 4, fill, '#b99a5e');
    if (label) text(g, label, x + w / 2, 461.5, 13, '#f0dca8', w - 4);
    else gear(g, x + w / 2, 461, 8.5, '#f0dca8');
  });
}

function gridMesh(x0, y0, x1, y1, depth, material) {
  const geo = new THREE.PlaneGeometry(1, 1, 8, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const s = pos.getX(i) + 0.5;
    const t = 0.5 - pos.getY(i);
    const p = at(...toRef(x0 + (x1 - x0) * s, y0 + (y1 - y0) * t), depth);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  return new THREE.Mesh(geo, material);
}

function extrude(points, depth, thickness, material, bevel) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => {
    const p = at(...toRef(x, y), depth);
    if (i) shape.lineTo(p.x, p.y);
    else shape.moveTo(p.x, p.y);
  });
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.z = -depth - thickness - bevel;
  return mesh;
}

export function createPanelScene({ environment }) {
  const scene = new THREE.Scene();
  scene.environment = environment;
  const camera = referenceCamera();
  const root = new THREE.Group();
  root.position.copy(camera.position);
  root.quaternion.copy(camera.quaternion);
  scene.add(root, new THREE.HemisphereLight('#ffe9cf', '#20100a', 1.3));
  const key = new THREE.DirectionalLight('#ffe0b0', 1.6);
  key.position.set(-4, 20, 16);
  scene.add(key);

  // contact shadow cast onto the table
  const shade = canvas(256, 64, (g) => {
    g.filter = 'blur(9px)';
    g.fillStyle = 'rgba(0,0,0,0.75)';
    g.fillRect(24, 20, 208, 22);
  });
  root.add(gridMesh(34, H - 26, W + 30, H + 22, DEPTH + 0.4, new THREE.MeshBasicMaterial({ map: texture(shade), transparent: true, depthWrite: false })));

  const frameWood = new THREE.MeshPhysicalMaterial({
    map: texture(woodCanvas(256, 256, '#2c130d', '#100503', '#46211a', 160)), roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.25, envMapIntensity: 0.7,
  });
  frameWood.map.wrapS = frameWood.map.wrapT = THREE.RepeatWrapping;
  frameWood.map.repeat.set(0.35, 0.35);
  root.add(extrude([[0, 0], [W, 0], [W, H], [0, H]], DEPTH, 0.22, frameWood, 0.05));

  const wood = woodCanvas(H, W, '#211c17', '#0c0907', '#3c3024', 260);
  const rotated = canvas(W * SCALE, H * SCALE, (g) => {
    g.translate(W * SCALE, 0);
    g.rotate(Math.PI / 2);
    g.drawImage(wood, 0, 0, H * SCALE, W * SCALE);
  });
  const face = canvas(W * SCALE, H * SCALE, () => {});
  const faceTexture = texture(face);
  // Only the dark inset (14..182 x 12..484) is shown; the rest of the body is bare frame.
  const faceMesh = gridMesh(14, 12, W - 14, H - 12, DEPTH - 0.012, new THREE.MeshBasicMaterial({ map: faceTexture }));
  const uv = faceMesh.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (14 + uv.getX(i) * (W - 28)) / W, 1 - (12 + (1 - uv.getY(i)) * (H - 24)) / H);
  }
  root.add(faceMesh);

  const brass = new THREE.MeshStandardMaterial({ color: '#9c8354', metalness: 0.75, roughness: 0.42, emissive: '#1c1405', envMapIntensity: 0.9 });
  const corner = [[0, 0], [34, 0], [32, 7], [24, 8], [21, 14], [14, 14], [13, 22], [8, 25], [7, 33], [0, 36]];
  for (const flipX of [false, true]) {
    for (const flipY of [false, true]) {
      const pts = corner.map(([x, y]) => [flipX ? W - x : x, flipY ? H - y : y]);
      root.add(extrude(flipX !== flipY ? pts.reverse() : pts, DEPTH - 0.06, 0.035, brass, 0.018));
    }
  }

  let lastState = '';
  return {
    scene,
    camera,
    /** Returns true when the face was repainted. */
    update(state) {
      const next = JSON.stringify(state);
      if (next === lastState) return false;
      lastState = next;
      paintFace(face.getContext('2d'), rotated, state);
      faceTexture.needsUpdate = true;
      return true;
    },
  };
}
