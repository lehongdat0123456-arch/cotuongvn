// Royal Xiangqi board scene. Every gameplay marker is derived from the engine state passed to sync().
import * as THREE from '../vendor/three.module.min.js';
import { STAR_MARKERS, findGeneral, getLegalMoves } from '../engine/rules.js';
import { pieceName } from '../engine/notation.js';
import { CAM, KAI, REF, referenceCamera, onY, onZ, canvas, texture, woodCanvas } from './sceneKit.js';

const R = 0.405; // piece radius, in file spacings
const H = 0.3; // piece thickness
const LIFT = H * 1.2;
const MOVE_MS = 220;
const TEXT = { red: '#F5F6F2', black: '#2CE07F' };

const toWorld = (col, row) => new THREE.Vector3(col - 4, 0, (row - 4.5) * CAM.a);

// Silhouettes traced on the reference, in reference pixels.
const OUTER = [[126, 601], [630, 601], [736, 1113], [20, 1113]];
const INNER = [[147, 618], [609, 618], [699, 1079], [57, 1079]];
const APRON = [[27, 1122], [730, 1122], [724, 1181], [690, 1181], [668, 1171], [640, 1166], [560, 1165],
  [378, 1167], [196, 1165], [116, 1166], [90, 1171], [70, 1181], [34, 1181]];
const CORNER_FRONT = [[20, 1113], [33, 1036], [44, 1043], [50, 1053], [47, 1062], [55, 1076], [59, 1089], [72, 1092], [79, 1099], [89, 1097], [103, 1113]];
const CORNER_BACK = [[126, 601], [151, 600], [146, 611], [133, 621], [120, 644]];

/** Samples the reference crop by projecting each fragment into the reference camera. */
function projectedMaterial(map, refViewProjection, params) {
  const material = new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.62, ...params });
  material.color.setScalar(0.42);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRef = { value: refViewProjection };
    shader.vertexShader = `varying vec3 vRefWorld;\n${shader.vertexShader}`.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvRefWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
    const sample = `vec4 rc = uRef * vec4(vRefWorld, 1.0);
      vec2 nd = rc.xy / rc.w * 0.5 + 0.5;
      vec2 refUv = vec2(nd.x, 1.0 - ((1.0 - nd.y) * ${REF.h.toFixed(1)} - 590.0) / 600.0);`;
    shader.fragmentShader = `uniform mat4 uRef;\nvarying vec3 vRefWorld;\n${shader.fragmentShader}`
      .replace('#include <map_fragment>', `${sample}\ndiffuseColor *= texture2D(map, refUv);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= texture2D(emissiveMap, refUv).rgb;');
  };
  return material;
}

/** Extrudes an outline given as [x, z] pairs; the top face sits at y = top. */
function slab(points, top, depth, material, hole) {
  const path = (pts, Type) => {
    const p = new Type();
    pts.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z)));
    return p;
  };
  const shape = path(points, THREE.Shape);
  if (hole) shape.holes.push(path(hole, THREE.Path));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = top;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function pieceTopMaterial(side, type) {
  const char = pieceName(side, type);
  const glyph = (g, fill, dy) => {
    g.font = `500 188px ${KAI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 6;
    g.strokeStyle = fill;
    g.fillStyle = fill;
    g.strokeText(char, 128, 138 + dy);
    g.fillText(char, 128, 138 + dy);
  };
  const disc = canvas(256, 256, (g) => {
    g.drawImage(woodCanvas(256, 256, '#2c100c', '#120504', '#4a1f15', 130), 0, 0);
    const shade = g.createRadialGradient(100, 80, 20, 128, 128, 132);
    shade.addColorStop(0, 'rgba(120,60,40,0.22)');
    shade.addColorStop(1, 'rgba(0,0,0,0.42)');
    g.fillStyle = shade;
    g.fillRect(0, 0, 256, 256);
    glyph(g, '#070202', -4); // upper wall of the engraving
    glyph(g, TEXT[side], 0);
  });
  const glow = canvas(256, 256, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 256);
    glyph(g, TEXT[side], 0);
  });
  const bump = canvas(256, 256, (g) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 256, 256);
    g.filter = 'blur(2px)';
    glyph(g, '#000', 0);
  });
  return new THREE.MeshPhysicalMaterial({
    map: texture(disc),
    emissive: 0xffffff,
    emissiveMap: texture(glow),
    emissiveIntensity: 0.55,
    bumpMap: texture(bump, false),
    bumpScale: 2.5,
    roughness: 0.4,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
    envMapIntensity: 0.3,
  });
}

export function createBoardScene({ atlas, environment }) {
  const scene = new THREE.Scene();
  scene.environment = environment;
  const camera3d = referenceCamera();
  const refViewProjection = new THREE.Matrix4().multiplyMatrices(camera3d.projectionMatrix, camera3d.matrixWorldInverse);

  scene.add(new THREE.HemisphereLight('#ffe9cf', '#2a140c', 0.9));
  const key = new THREE.DirectionalLight('#ffe2bb', 1.7);
  key.position.set(-5, 12, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
  key.shadow.radius = 4;
  key.shadow.bias = -0.0005;
  const rim = new THREE.DirectionalLight('#ffc98a', 1.2);
  rim.position.set(4, 5, -10);
  scene.add(key, rim);

  // ---- board body ----
  const xz = (p) => [p.x, p.z];
  const outer = OUTER.map(([u, v]) => xz(onY(u, v)));
  const inner = INNER.map(([u, v]) => xz(onY(u, v)));
  const zFront = outer[3][1];
  const slabBottom = onZ(378, 1124, zFront).y;
  const zApron = zFront - 0.12;
  const tableY = onZ(378, 1181, zApron).y;

  const map = texture(atlas);
  const lacquer = projectedMaterial(map, refViewProjection, { roughness: 0.42, metalness: 0.08, envMapIntensity: 0.35 });
  const brass = projectedMaterial(map, refViewProjection, { roughness: 0.32, metalness: 0.65, envMapIntensity: 0.9 });
  brass.emissiveIntensity = 0.55;

  scene.add(slab(outer, -0.012, -slabBottom - 0.012, lacquer));
  scene.add(slab(outer, 0.035, 0.047, lacquer, inner)); // raised dragon-inlay frame

  const apronShape = new THREE.Shape();
  APRON.map(([u, v]) => onZ(u, v, zApron)).forEach((p, i) => (i ? apronShape.lineTo(p.x, p.y) : apronShape.moveTo(p.x, p.y)));
  const apronDepth = zApron - outer[0][1] - 0.15;
  const apron = new THREE.Mesh(new THREE.ExtrudeGeometry(apronShape, { depth: apronDepth, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.05, bevelSegments: 2 }), lacquer);
  apron.position.z = zApron - apronDepth - 0.05;
  apron.castShadow = true;
  scene.add(apron);

  for (const outline of [CORNER_FRONT, CORNER_BACK]) {
    for (const mirror of [false, true]) {
      const pts = outline.map(([u, v]) => xz(onY(mirror ? 2 * CAM.cx - u : u, v, 0.08)));
      scene.add(slab(mirror ? pts.reverse() : pts, 0.08, 0.075, brass));
    }
  }

  const table = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.ShadowMaterial({ opacity: 0.45 }));
  table.rotation.x = -Math.PI / 2;
  table.position.y = tableY;
  table.receiveShadow = true;
  scene.add(table);

  // ---- playing field ----
  const fieldMap = texture(woodCanvas(1024, 1024, '#46120f', '#220506', '#6e1c18', 800));
  const sheen = fieldMap.image.getContext('2d');
  for (const [x, y, r, alpha] of [[250, 620, 330, 0.16], [760, 260, 300, 0.09], [520, 900, 420, 0.08]]) {
    const light = sheen.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, `rgba(235,120,80,${alpha})`);
    light.addColorStop(1, 'rgba(235,120,80,0)');
    sheen.fillStyle = light;
    sheen.fillRect(0, 0, 1024, 1024);
  }
  fieldMap.repeat.set(0.115, 0.105);
  fieldMap.offset.set(0.5, 0.5);
  const fieldMaterial = new THREE.MeshPhysicalMaterial({ map: fieldMap, color: '#c4a8ac', roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.25, envMapIntensity: 0.45 });
  scene.add(slab(inner, 0.004, 0.012, fieldMaterial));

  const gold = new THREE.MeshStandardMaterial({ color: '#CFA856', roughness: 0.35, metalness: 0.65, emissive: '#8a6c34', emissiveIntensity: 0.6, envMapIntensity: 0.9 });
  const line = (x1, z1, x2, z2, width = 0.026, material = gold, y = 0.008) => {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(length + width, 0.01, width), material);
    m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    m.receiveShadow = true;
    scene.add(m);
  };
  const seg = (c1, r1, c2, r2, w) => {
    const a = toWorld(c1, r1);
    const b = toWorld(c2, r2);
    line(a.x, a.z, b.x, b.z, w);
  };
  for (let r = 0; r < 10; r++) seg(0, r, 8, r);
  for (let c = 0; c < 9; c++) {
    if (c === 0 || c === 8) seg(c, 0, c, 9);
    else { seg(c, 0, c, 4); seg(c, 5, c, 9); }
  }
  for (const r of [0, 7]) { seg(3, r, 5, r + 2, 0.02); seg(5, r, 3, r + 2, 0.02); }
  const bx = 4.17;
  const bz = 4.5 * CAM.a + 0.17;
  line(-bx, -bz, bx, -bz, 0.04);
  line(-bx, bz, bx, bz, 0.04);
  line(-bx, -bz, -bx, bz, 0.04);
  line(bx, -bz, bx, bz, 0.04);
  for (const { col, row } of STAR_MARKERS) {
    const p = toWorld(col, row);
    for (const sx of [-1, 1]) {
      if (p.x + sx * 0.2 < -4.01 || p.x + sx * 0.2 > 4.01) continue;
      for (const sz of [-1, 1]) {
        line(p.x + sx * 0.09, p.z + sz * 0.09, p.x + sx * 0.25, p.z + sz * 0.09, 0.018);
        line(p.x + sx * 0.09, p.z + sz * 0.09, p.x + sx * 0.09, p.z + sz * 0.25, 0.018);
      }
    }
  }
  // folding groove across the river
  const groove = new THREE.MeshStandardMaterial({ color: '#120302', roughness: 0.6 });
  const [gl, gr] = [onY(85, 818.5).x, onY(2 * CAM.cx - 85, 818.5).x];
  line(gl, 0, gr, 0, 0.04, groove, 0.038);
  line(gl, 0.035, gr, 0.035, 0.012, new THREE.MeshStandardMaterial({ color: '#7a3a28', roughness: 0.3 }), 0.038);

  for (const [word, u] of [['楚河', 260], ['漢界', 497]]) {
    const art = canvas(512, 256, (g) => {
      g.font = `500 190px ${KAI}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#d3a466';
      g.strokeStyle = '#d3a466';
      g.lineWidth = 4;
      g.strokeText(word, 256, 140);
      g.fillText(word, 256, 140);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.82), new THREE.MeshBasicMaterial({ map: texture(art), transparent: true }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(onY(u, 820).x, 0.05, onY(u, 820).z);
    scene.add(m);
  }

  // ---- pieces ----
  const profile = [[0, 0], [R - 0.05, 0], [R - 0.012, 0.02], [R, 0.06], [R, H - 0.075], [R - 0.018, H - 0.03], [R - 0.055, H]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const bodyGeo = new THREE.LatheGeometry(profile, 48);
  const topGeo = new THREE.CircleGeometry(R - 0.055, 48);
  topGeo.rotateX(-Math.PI / 2);
  const bodyMaterial = new THREE.MeshPhysicalMaterial({ color: '#35130d', roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.18, envMapIntensity: 0.8 });
  const rimGeo = new THREE.TorusGeometry(R - 0.035, 0.012, 8, 64);
  const rimMaterial = new THREE.MeshStandardMaterial({ color: '#7d4734', roughness: 0.25, metalness: 0.35, envMapIntensity: 1 });
  const topMaterials = new Map();
  const softShadow = texture(canvas(128, 128, (g) => {
    const s = g.createRadialGradient(64, 64, 26, 64, 64, 64);
    s.addColorStop(0, 'rgba(0,0,0,0.7)');
    s.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, 128, 128);
  }), false);

  // Soft mirror image of a disc on the lacquer, falling toward the viewer.
  const reflection = texture(canvas(128, 128, (g) => {
    g.filter = 'blur(5px)';
    const body = g.createLinearGradient(0, 40, 0, 124);
    body.addColorStop(0, 'rgba(10,0,0,0.85)');
    body.addColorStop(1, 'rgba(10,0,0,0)');
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(64, 66, 47, 50, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(190,90,60,0.35)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(64, 60, 46, 0.25 * Math.PI, 0.75 * Math.PI);
    g.stroke();
  }));
  const reflectionMaterial = new THREE.MeshBasicMaterial({ map: reflection, transparent: true, depthWrite: false });
  const reflectionGeo = new THREE.PlaneGeometry(1, 1.15);
  reflectionGeo.rotateX(-Math.PI / 2);
  reflectionGeo.translate(0, 0.018, 0.36);

  const pieces = new Map();
  function makePiece(p) {
    const group = new THREE.Group();
    const id = `${p.side}-${p.type}`;
    if (!topMaterials.has(id)) topMaterials.set(id, pieceTopMaterial(p.side, p.type));
    const body = new THREE.Mesh(bodyGeo, bodyMaterial);
    body.castShadow = true;
    body.receiveShadow = true;
    const top = new THREE.Mesh(topGeo, topMaterials.get(id));
    top.position.y = H;
    top.receiveShadow = true;
    const rimRing = new THREE.Mesh(rimGeo, rimMaterial);
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = H - 0.018;
    group.add(body, top, rimRing);
    const mirror = new THREE.Mesh(reflectionGeo, reflectionMaterial);
    mirror.raycast = () => {};
    group.add(mirror);
    group.userData.mirror = mirror;
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: softShadow, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    group.userData.shadow = shadow;
    scene.add(group, shadow);
    return group;
  }

  // ---- state markers ----
  const markers = new THREE.Group();
  scene.add(markers);
  const flat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  const mats = {
    selected: flat('#F7C948'), selectedGlow: flat('#F7C948', 0.3), legal: flat('#56D4FF'), legalFill: flat('#56D4FF', 0.2),
    capture: flat('#FF5A36'), check: flat('#FF2E4C'), last: flat('#CFA856', 0.85),
  };
  const ring = (at, r1, r2, material, kind, y = 0.06) => {
    const m = new THREE.Mesh(new THREE.RingGeometry(r1, r2, 48), material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(at.x, y, at.z);
    m.userData.kind = kind;
    m.renderOrder = 2;
    markers.add(m);
  };
  const bar = (at, dx, dz, w, d, material, kind, y = 0.06) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(at.x + dx, y, at.z + dz);
    m.userData.kind = kind;
    m.renderOrder = 2;
    markers.add(m);
  };
  const captureCross = (at) => {
    const top = H + 0.03;
    for (const s of [-1, 1]) {
      bar(at, s * 0.5, 0, 0.19, 0.085, mats.capture, 'capture', top);
      bar(at, s * 0.585, 0, 0.055, 0.25, mats.capture, 'capture', top);
      bar(at, 0, s * 0.49, 0.085, 0.19, mats.capture, 'capture', top);
      bar(at, 0, s * 0.575, 0.25, 0.055, mats.capture, 'capture', top);
    }
  };

  function drawMarkers(game) {
    markers.children.forEach((m) => m.geometry.dispose());
    markers.clear();
    if (game.lastMove) {
      for (const cell of [game.lastMove.from, game.lastMove.to]) {
        const at = toWorld(cell.col, cell.row);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          bar(at, sx * 0.4, sz * 0.45, 0.16, 0.035, mats.last, 'last');
          bar(at, sx * 0.465, sz * 0.38, 0.035, 0.16, mats.last, 'last');
        }
      }
    }
    if (game.lastCapture) captureCross(toWorld(game.lastCapture.col, game.lastCapture.row));
    if (game.status === 'check' || game.status === 'checkmate') {
      const g = findGeneral(game.board, game.turn);
      if (g) {
        const at = toWorld(g.col, g.row);
        ring(at, 0.45, 0.5, mats.check, 'check');
        ring(at, 0.57, 0.62, mats.check, 'check');
      }
    }
    if (game.selected && !game.isOver()) {
      const at = toWorld(game.selected.col, game.selected.row);
      ring(at, 0.44, 0.52, mats.selected, 'selected');
      ring(at, 0.52, 0.6, mats.selectedGlow, 'selected');
      const piece = game.board[game.selected.row][game.selected.col];
      for (const m of getLegalMoves(game.board, piece)) {
        const to = toWorld(m.col, m.row);
        if (m.capture) captureCross(to);
        else {
          ring(to, 0.25, 0.31, mats.legal, 'legal');
          ring(to, 0.1, 0.25, mats.legalFill, 'legal');
          ring(to, 0, 0.1, mats.legal, 'legal');
        }
      }
    }
  }

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let first = true;
  function sync(game) {
    const now = performance.now();
    const seen = new Set();
    game.board.forEach((row, r) => row.forEach((p, c) => {
      if (!p) return;
      const id = p.id || `${p.side}-${p.type}-${c}-${r}`;
      seen.add(id);
      let mesh = pieces.get(id);
      const to = toWorld(c, r);
      if (game.selected?.col === c && game.selected?.row === r) to.y = LIFT;
      if (!mesh) {
        mesh = makePiece(p);
        mesh.position.copy(to);
        pieces.set(id, mesh);
      }
      const goal = mesh.userData.tween?.to || mesh.position;
      if (!goal.equals(to)) {
        const travels = Math.hypot(goal.x - to.x, goal.z - to.z) > 0.01;
        mesh.userData.tween = { from: mesh.position.clone(), to, t0: now, ms: reduced || first ? 0 : travels ? MOVE_MS : 130, arc: travels ? 0.8 : 0 };
      }
    }));
    for (const [id, mesh] of pieces) {
      if (!seen.has(id)) mesh.userData.removeAt ??= now + (first || reduced ? 0 : MOVE_MS);
      else delete mesh.userData.removeAt;
    }
    drawMarkers(game);
    first = false;
  }

  /** Advances animations; returns true while something is still moving. */
  function step(now) {
    let busy = false;
    for (const [id, mesh] of pieces) {
      const { tween, shadow, removeAt, mirror } = mesh.userData;
      if (removeAt !== undefined) {
        if (now >= removeAt) {
          scene.remove(mesh, shadow);
          shadow.geometry.dispose();
          shadow.material.dispose();
          pieces.delete(id);
          continue;
        }
        busy = true;
      }
      if (tween) {
        const t = tween.ms ? Math.min(1, (now - tween.t0) / tween.ms) : 1;
        mesh.position.lerpVectors(tween.from, tween.to, t);
        mesh.position.y += tween.arc * 4 * t * (1 - t);
        if (t >= 1) delete mesh.userData.tween;
        else busy = true;
      }
      const height = mesh.position.y;
      mirror.visible = height < 0.05;
      shadow.position.set(mesh.position.x + 0.05 + height * 0.25, 0.045, mesh.position.z + 0.07);
      shadow.scale.setScalar(1 + height * 0.8);
      shadow.material.opacity = 1 / (1 + height);
    }
    return busy;
  }

  // ---- cameras and picking ----
  const pxPerUnit = 662 / (outer[2][0] - outer[3][0]);
  // Top-down: the board's far edge starts below the Crown Prince's hands and the panel.
  const zBack = outer[0][1];
  const top2d = 606;
  const camera2d = new THREE.OrthographicCamera(-REF.w / 2 / pxPerUnit, REF.w / 2 / pxPerUnit, top2d / pxPerUnit, -(REF.h - top2d) / pxPerUnit, 1, 60);
  camera2d.position.set(0, 25, zBack);
  camera2d.up.set(0, 0, -1);
  camera2d.lookAt(0, 0, zBack);
  camera2d.updateMatrixWorld();

  let camera = camera3d;
  const raycaster = new THREE.Raycaster();
  const boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  function pick(clientX, clientY, rect) {
    if (!rect?.width || !rect.height) return null;
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2);
    if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) return null;
    scene.updateMatrixWorld();
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects([...pieces.values()], true)[0];
    let point;
    if (hit) point = hit.object.parent.position;
    else point = raycaster.ray.intersectPlane(boardPlane, new THREE.Vector3());
    if (!point) return null;
    const col = Math.round(point.x + 4);
    const row = Math.round(point.z / CAM.a + 4.5);
    return col >= 0 && col < 9 && row >= 0 && row < 10 ? { col, row } : null;
  }

  /** Normalised screen position of an intersection, at piece height. */
  function project(col, row, y = H) {
    const p = toWorld(col, row).setY(y).project(camera);
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
  }

  return {
    scene,
    get camera() { return camera; },
    setView(view) {
      camera = view === '2d' ? camera2d : camera3d;
      apron.visible = table.visible = view !== '2d'; // base and its cast shadow are unseen from above
    },
    sync,
    step,
    pick,
    project,
    markerKinds: () => markers.children.map((m) => m.userData.kind),
  };
}
