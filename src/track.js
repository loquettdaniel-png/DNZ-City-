// Pista: asfalto, zebras, caixas de brita, guard-rail, pneus, placas, arquibancadas com torcida, boxes, árvores e morros.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex, noise, grassTex, gravelTex, concreteTex, facade, rnd } from './textures.js';
import { treeGeos, MG, paint, prep } from './models.js';

export const HW = 7; // meia largura da pista (14 m)
const PI = Math.PI;

function asphalt() {
  return canvasTex(512, 512, (g, w, h) => {
    noise(g, w, h, '#45474b', ['#36383b', '#505257', '#5c5e63', '#3d3f42', '#2f3033'], 60000, 1.4);
    for (let i = 0; i < 26; i++) { const x = Math.random() * w, y = Math.random() * h, r = rnd(20, 90); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, Math.random() < 0.6 ? 'rgba(25,25,28,0.18)' : 'rgba(110,110,112,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.strokeStyle = 'rgba(20,20,22,0.5)'; for (let i = 0; i < 3; i++) { g.lineWidth = rnd(0.6, 1.4); g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += rnd(-14, 14); y += rnd(-14, 14); g.lineTo(x, y); } g.stroke(); }
  }, { repeat: true });
}
const curbTex = () => canvasTex(64, 128, (g, w, h) => { g.fillStyle = '#d42a1f'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#f1f1ee'; g.fillRect(0, h / 2, w, h / 2); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, 6, h); noise(g, 0, 0, null, ['rgba(0,0,0,0.25)', 'rgba(255,255,255,0.2)'], 600, 1.2); }, { repeat: true });
const checkerTex = () => canvasTex(128, 32, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f2f2f2'; g.fillRect(x * 8, y * 8, 8, 8); } }, { repeat: true });
const fenceTex = () => canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(200,205,210,0.9)'; g.lineWidth = 2; for (let i = -64; i < 128; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } }, { repeat: true });
const SPONS = [['TURBOMAX', '#d71920', '#fff'], ['VELOX', '#111', '#ffd400'], ['PNEUS FORTE', '#0a3d91', '#fff'], ['NITRO+', '#ff6a00', '#111'], ['ÓLEO ÁGUIA', '#0b6b3a', '#fff'], ['DNZ RACING', '#fff', '#c0141a'], ['RÁDIO 98', '#6a1b9a', '#fff'], ['SOL BEBIDAS', '#ffd400', '#0a3d91']];
const adsTex = () => canvasTex(1024, 512, (g) => { SPONS.forEach(([t, bg, fg], i) => { const x = (i % 2) * 512, y = ((i / 2) | 0) * 128; g.fillStyle = bg; g.fillRect(x, y, 512, 128); g.fillStyle = fg; g.font = 'italic 900 74px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + 256, y + 68); g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(x, y + 120, 512, 8); }); });

// cria uma faixa (ribbon) ao longo da pista entre dois afastamentos laterais
function ribbon(S, i0, i1, offA, offB, yA, yB, vScale, uMode = 0) {
  const pos = [], uv = [], idx = []; const N = S.N; let k = 0;
  for (let ii = i0; ii <= i1; ii++) {
    const i = ((ii % N) + N) % N; const x = S.x[i], z = S.z[i], nx = S.nx[i], nz = S.nz[i];
    const a = typeof offA === 'function' ? offA(i) : offA, b = typeof offB === 'function' ? offB(i) : offB;
    pos.push(x + nx * a, yA, z + nz * a, x + nx * b, yB, z + nz * b);
    const v = (ii * S.ds) / vScale; if (uMode) uv.push(0, v, 1, v); else uv.push(a / vScale, v, b / vScale, v);
    if (k > 0) { const p = (k - 1) * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); } k++;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // garante que a face fique virada para cima / para dentro
  const n = g.attributes.normal; if (Math.abs(yA - yB) < 0.2 && n.count && n.getY(0) < 0) { g.setIndex(idx.map((v, j) => idx[j - (j % 3) + [0, 2, 1][j % 3]])); g.computeVertexNormals(); }
  return g;
}
// trechos contínuos onde a condição vale
function runs(N, test, grow = 0) {
  const on = new Uint8Array(N); for (let i = 0; i < N; i++) if (test(i)) for (let d = -grow; d <= grow; d++) on[(i + d + N) % N] = 1;
  const out = []; let start = -1; for (let i = 0; i < N; i++) { if (on[i] && start < 0) start = i; if (!on[i] && start >= 0) { out.push([start, i - 1]); start = -1; } }
  if (start >= 0) { if (out.length && out[0][0] === 0) out[0] = [start, out[0][1] + N]; else out.push([start, N - 1]); }
  if (out.length === 0 && on[0]) out.push([0, N]);
  return out;
}

// instâncias divididas em pedaços do mapa (assim só desenha o que a câmera e a sombra veem)
function chunked(geo, mat, root, cellSize = 160, shadow = true) {
  const cells = new Map();
  return { add(m, col) { const x = m.elements[12], z = m.elements[14]; const k = Math.floor(x / cellSize) + ',' + Math.floor(z / cellSize); if (!cells.has(k)) cells.set(k, []); cells.get(k).push([m.clone(), col ? col.clone() : null]); },
    done() { for (const list of cells.values()) { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([m, c], i) => { im.setMatrixAt(i, m); if (c) im.setColorAt(i, c); }); im.castShadow = shadow; im.receiveShadow = false; im.computeBoundingSphere(); root.add(im); } },
    get count() { let n = 0; for (const l of cells.values()) n += l.length; return n; } };
}

export function buildTrack(P, scene, quality = 1) {
  const root = new THREE.Group(); scene.add(root);
  const curve = new THREE.CatmullRomCurve3(P.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  const L0 = curve.getLength(), N = Math.round(L0 / 2), raw = curve.getSpacedPoints(N).slice(0, N);
  // a largada fica perto do 2º ponto (meio da reta)
  let st = 0, bd = 1e9; raw.forEach((p, i) => { const d = p.distanceTo(new THREE.Vector3(P.pts[1][0], 0, P.pts[1][1])); if (d < bd) { bd = d; st = i; } });
  const pts = raw.slice(st).concat(raw.slice(0, st));
  const S = { N, ds: L0 / N, L: L0, x: new Float32Array(N), z: new Float32Array(N), tx: new Float32Array(N), tz: new Float32Array(N), nx: new Float32Array(N), nz: new Float32Array(N), k: new Float32Array(N), wl: new Float32Array(N), wr: new Float32Array(N), vmax: new Float32Array(N), yaw: new Float32Array(N) };
  for (let i = 0; i < N; i++) { S.x[i] = pts[i].x; S.z[i] = pts[i].z; }
  for (let i = 0; i < N; i++) { const a = (i - 1 + N) % N, b = (i + 1) % N; let tx = S.x[b] - S.x[a], tz = S.z[b] - S.z[a]; const l = Math.hypot(tx, tz); tx /= l; tz /= l; S.tx[i] = tx; S.tz[i] = tz; S.nx[i] = tz; S.nz[i] = -tx; S.yaw[i] = Math.atan2(tx, tz); }
  const kr = new Float32Array(N); for (let i = 0; i < N; i++) { const a = (i - 4 + N) % N, b = (i + 4) % N; let d = S.yaw[b] - S.yaw[a]; while (d > PI) d -= 2 * PI; while (d < -PI) d += 2 * PI; kr[i] = d / (8 * S.ds); }
  for (let i = 0; i < N; i++) { let s = 0; for (let d = -6; d <= 6; d++) s += kr[(i + d + N) % N]; S.k[i] = s / 13; }
  // muros: mais longe na parte de fora das curvas fortes
  const outW = new Float32Array(N); for (let i = 0; i < N; i++) { let m = 0; for (let d = -20; d <= 20; d++) m = Math.max(m, Math.abs(S.k[(i + d + N) % N])); outW[i] = Math.min(1, Math.max(0, (m - 1 / 260) * 120)); }
  for (let i = 0; i < N; i++) { const out = outW[i]; const left = S.k[i] < 0; S.wl[i] = HW + 9 + (left ? out * 10 : 0); S.wr[i] = HW + 9 + (!left ? out * 10 : 0); }
  for (let pass = 0; pass < 3; pass++) for (const W of [S.wl, S.wr]) { const c = W.slice(); for (let i = 0; i < N; i++) { let s = 0; for (let d = -6; d <= 6; d++) s += c[(i + d + N) % N]; W[i] = s / 13; } }
  for (let i = 0; i < 40; i++) { const j = (N - 25 + i) % N; S.wl[j] = Math.max(S.wl[j], HW + 9); } // reta dos boxes

  // grade espacial para medir distância até a pista
  const cell = 25, grid = new Map(); for (let i = 0; i < N; i++) { const key = Math.floor(S.x[i] / cell) + ',' + Math.floor(S.z[i] / cell); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(i); }
  S.distTo = (x, z, rr = 3) => { const cx = Math.floor(x / cell), cz = Math.floor(z / cell); let best = 1e9, bi = 0; for (let a = -rr; a <= rr; a++) for (let b = -rr; b <= rr; b++) { const l = grid.get((cx + a) + ',' + (cz + b)); if (l) for (const i of l) { const d = (S.x[i] - x) ** 2 + (S.z[i] - z) ** 2; if (d < best) { best = d; bi = i; } } } return [Math.sqrt(best), bi]; };
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9; for (let i = 0; i < N; i++) { minX = Math.min(minX, S.x[i]); maxX = Math.max(maxX, S.x[i]); minZ = Math.min(minZ, S.z[i]); maxZ = Math.max(maxZ, S.z[i]); }
  S.box = { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };

  /* ---------- chão ---------- */
  const gT = grassTex(); gT.repeat.set(5000 / 9, 5000 / 9);
  const gGeo = new THREE.PlaneGeometry(5000, 5000, 100, 100).rotateX(-PI / 2).translate(S.box.cx, 0, S.box.cz); const gc = []; const gp = gGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i); const n = 0.86 + 0.1 * Math.sin(x * 0.011 + Math.sin(z * 0.007) * 2) + 0.06 * Math.sin(z * 0.023 + x * 0.004); gc.push(n * 0.98, n, n * 0.9); }
  gGeo.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
  const ground = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ map: gT, vertexColors: true, roughness: 1 })); ground.receiveShadow = true; root.add(ground);
  // grama aparada perto da pista (listras)
  const mown = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#6a9a44'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#5d8c3b'; g.fillRect(0, h / 2, w, h / 2); }, { repeat: true });
  const mM = new THREE.MeshStandardMaterial({ map: gT, color: 0xe4f0d2, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const mownM = new THREE.MeshStandardMaterial({ map: mown, roughness: 1, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const side of [1, -1]) { const g = ribbon(S, 0, N, side * HW, (i) => side * ((side > 0 ? S.wl[i] : S.wr[i]) + 4), 0.01, 0.01, 16, 1); const m = new THREE.Mesh(g, mownM); m.receiveShadow = true; root.add(m); }

  /* ---------- asfalto ---------- */
  const aT = asphalt(); aT.anisotropy = 16;
  const roadM = new THREE.MeshStandardMaterial({ map: aT, roughness: 0.86, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  { const cols = [-1, -0.82, -0.3, 0.3, 0.82, 1], pos = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= N; i++) { const j = i % N; for (const c of cols) { const o = c * HW; pos.push(S.x[j] + S.nx[j] * o, 0.03, S.z[j] + S.nz[j] * o); uv.push(o / 11, (i * S.ds) / 11); const e = Math.abs(c) > 0.9 ? 1.1 : Math.abs(c) < 0.5 ? 0.93 : 1; col.push(e, e, e); }
      if (i > 0) { const b = (i - 1) * cols.length; for (let c = 0; c < cols.length - 1; c++) { const a = b + c, d = a + cols.length; idx.push(a, d, a + 1, a + 1, d, d + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); g.computeVertexNormals(); }
    roadM.vertexColors = true; const road = new THREE.Mesh(g, roadM); road.receiveShadow = true; root.add(road); }
  // linhas brancas da borda
  const lineM = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  for (const s of [1, -1]) { const m = new THREE.Mesh(ribbon(S, 0, N, s * (HW - 0.55), s * (HW - 0.25), 0.035, 0.035, 10), lineM); m.receiveShadow = true; root.add(m); }

  /* ---------- zebras e brita ---------- */
  const cT = curbTex(); const curbM = new THREE.MeshStandardMaterial({ map: cT, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  const gravM = new THREE.MeshStandardMaterial({ map: (() => { const t = gravelTex(); return t; })(), color: 0xe8dcc0, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  S.curb = new Uint8Array(N); S.gravel = new Int8Array(N);
  for (const [a, b] of runs(N, i => Math.abs(S.k[i]) > 1 / 170, 8)) for (const s of [1, -1]) {
    const m = new THREE.Mesh(ribbon(S, a, b, s * HW, s * (HW + 1.5), 0.05, 0.02, 3, 1), curbM); m.receiveShadow = true; root.add(m);
    for (let i = a; i <= b; i++) S.curb[i % N] = 1;
  }
  for (const [a, b] of runs(N, i => Math.abs(S.k[i]) > 1 / 120, 14)) { const s = Math.sign(S.k[(a + ((b - a) >> 1)) % N]) > 0 ? -1 : 1; // lado de fora
    const m = new THREE.Mesh(ribbon(S, a, b, s * (HW + 3), (i) => s * ((s > 0 ? S.wl[i] : S.wr[i]) - 1.5), 0.02, 0.02, 8), gravM); m.receiveShadow = true; root.add(m);
    for (let i = a; i <= b; i++) S.gravel[i % N] = s; }

  /* ---------- guard-rail, pneus, placas ---------- */
  const metal = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide });
  const postM = new THREE.MeshStandardMaterial({ color: 0x8a8e92, metalness: 0.7, roughness: 0.5 });
  const postG = new THREE.BoxGeometry(0.12, 0.8, 0.12).translate(0, 0.4, 0); const posts = new THREE.InstancedMesh(postG, postM, Math.ceil(N / 2) * 2 + 10); posts.count = 0; root.add(posts);
  const tireG = (() => { const g = new THREE.CylinderGeometry(0.38, 0.38, 0.72, 9, 1).translate(0, 0.36, 0); const p = prep(g), c = p.attributes.color, pp = p.attributes.position; for (let i = 0; i < pp.count; i++) { const y = pp.getY(i), r = Math.hypot(pp.getX(i), pp.getZ(i)); const k = r < 0.37 ? 0.3 : y > 0.5 ? 1 : 0.72; c.setXYZ(i, k, k, k); } return p; })();
  const tires = chunked(tireG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), root, 120, true);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), tc = new THREE.Color();
  const adPos = [], adUV = [], adIdx = [];
  for (const side of [1, -1]) {
    const W = side > 0 ? S.wl : S.wr;
    for (const y of [0.42, 0.72]) { const g = ribbon(S, 0, N, (i) => side * W[i], (i) => side * W[i], y - 0.15, y + 0.15, 4); root.add(new THREE.Mesh(g, metal)); }
    for (let i = 0; i < N; i += 2) { v3.set(S.x[i] + S.nx[i] * side * (W[i] + 0.1), 0, S.z[i] + S.nz[i] * side * (W[i] + 0.1)); m4.compose(v3, q.setFromAxisAngle(up, S.yaw[i]), s1); posts.setMatrixAt(posts.count++, m4); }
    // pneus na parte de fora das curvas
    for (let i = 0; i < N; i++) { const out = (side > 0 ? S.k[i] < -1 / 200 : S.k[i] > 1 / 200); if (!out) continue;
      for (const fr of [0, 0.5]) for (const row of [0, 0.74]) { const o = W[i] - 0.45 - row, ax = S.tx[i] * fr * S.ds, az = S.tz[i] * fr * S.ds; v3.set(S.x[i] + S.nx[i] * side * o + ax, 0, S.z[i] + S.nz[i] * side * o + az); m4.compose(v3, q.identity(), s1); const r = (i + fr * 2) % 7; tires.add(m4, tc.set(r === 0 ? 0xd9d9d9 : r === 3 ? 0xc8231b : 0x1c1c1c)); } }
    // placas de patrocinador nas retas
    for (let i = 10; i < N; i += 5) { if (Math.abs(S.k[i]) > 1 / 300 || (i * 7 + side * 3) % 11 < 3) continue; const o = W[i] - 0.25, bw = 2 * S.ds * 2.4; const ad = (i * 13 + (side > 0 ? 1 : 0)) % SPONS.length;
      const cx = S.x[i] + S.nx[i] * side * o, cz = S.z[i] + S.nz[i] * side * o; const b = adPos.length / 3;
      const ax = S.tx[i] * bw / 2, az = S.tz[i] * bw / 2; adPos.push(cx - ax, 0.1, cz - az, cx + ax, 0.1, cz + az, cx - ax, 1.15, cz - az, cx + ax, 1.15, cz + az);
      const u0 = (ad % 2) * 0.5, v0 = 1 - ((ad / 2) | 0) * 0.25; const f = side < 0; adUV.push(f ? u0 + 0.5 : u0, v0 - 0.25, f ? u0 : u0 + 0.5, v0 - 0.25, f ? u0 + 0.5 : u0, v0, f ? u0 : u0 + 0.5, v0);
      if (side > 0) adIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); else adIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  posts.instanceMatrix.needsUpdate = true; tires.done();
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(adPos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(adUV, 2)); g.setIndex(adIdx); g.computeVertexNormals();
    const ads = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: adsTex(), roughness: 0.5, side: THREE.DoubleSide })); ads.castShadow = true; root.add(ads); }

  /* ---------- largada: faixa quadriculada, pórtico com luzes, grid ---------- */
  const chk = checkerTex(); const sl = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, 1.6).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: chk, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
  sl.position.set(S.x[0], 0.04, S.z[0]); sl.rotation.y = S.yaw[0] + PI / 2; sl.material.map.repeat.set(1, 1); root.add(sl);
  const gridM = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
  S.grid = []; for (let j = 0; j < 8; j++) { const s = -(14 + j * 9), lat = j % 2 ? -3.2 : 3.2; const i = Math.round(((s / S.ds) % N + N) % N); S.grid.push({ i, lat });
    const g = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.25).rotateX(-PI / 2), gridM); g.position.set(S.x[i] + S.nx[i] * lat + S.tx[i] * 2.6, 0.04, S.z[i] + S.nz[i] * lat + S.tz[i] * 2.6); g.rotation.y = S.yaw[i] + PI / 2; root.add(g);
    for (const sx of [-1.3, 1.3]) { const h = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 1.4).rotateX(-PI / 2), gridM); h.position.copy(g.position).add(new THREE.Vector3(S.nx[i] * sx - S.tx[i] * 0.6, 0, S.nz[i] * sx - S.tz[i] * 0.6)); h.rotation.y = S.yaw[i]; root.add(h); } }
  const gantry = new THREE.Group(); gantry.position.set(S.x[0], 0, S.z[0]); gantry.rotation.y = S.yaw[0]; root.add(gantry);
  const dark = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.5, metalness: 0.6 });
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7.5, 0.5).translate(0, 3.75, 0), dark); p.position.x = sx * (HW + 1.2); p.castShadow = true; gantry.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(HW * 2 + 3, 1.6, 0.6).translate(0, 7, 0), new THREE.MeshStandardMaterial({ map: adsTex(), roughness: 0.6 })); beam.castShadow = true; gantry.add(beam);
  { const g = beam.geometry, uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, 0.75 + uv.getY(i) * 0.25); }
  const lights = []; for (let i = 0; i < 5; i++) { const m = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff0000, emissiveIntensity: 0 }); const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.3), dark); box.position.set((i - 2) * 1.3, 5.7, -0.35); gantry.add(box);
    for (const y of [0.2, -0.2]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.17, 14), m); l.position.set((i - 2) * 1.3, 5.7 + y, -0.51); l.rotation.y = PI; gantry.add(l); } lights.push(m); }

  /* ---------- boxes (lado esquerdo da reta) e arquibancadas ---------- */
  const conc = concreteTex(); conc.repeat.set(8, 1);
  const concM = new THREE.MeshStandardMaterial({ map: conc, color: 0xdedad2, roughness: 0.9 });
  const along = (i, side, off, len, fn) => { const g = new THREE.Group(); g.position.set(S.x[i] + S.nx[i] * side * off, 0, S.z[i] + S.nz[i] * side * off); g.rotation.y = S.yaw[i] + (side > 0 ? 0 : PI); root.add(g); fn(g); return g; };
  // muro dos boxes + alambrado
  const pitI = (N - 20) % N;
  const fM = new THREE.MeshStandardMaterial({ map: fenceTex(), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5 }); fM.map.repeat.set(60, 3);
  along(pitI, 1, HW + 2.2, 0, (g) => {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 150).translate(0, 0.55, 0), concM); w.castShadow = true; w.receiveShadow = true; g.add(w);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(150, 3).rotateY(PI / 2).translate(0, 2.6, 0), fM); g.add(f);
    const pitM = roadM.clone(); pitM.vertexColors = false; const lg = new THREE.PlaneGeometry(12, 160).rotateX(-PI / 2).translate(6.5, 0.025, 0); { const uv = lg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 12 / 11, uv.getY(i) * 160 / 11); } const lane = new THREE.Mesh(lg, pitM); lane.receiveShadow = true; g.add(lane);
    const fac = facade({ w: 512, h: 128, cols: 12, rows: 1, wall: '#e8e6e0', glass: '#3d5a75', style: 'band', ground: 'none' }); fac.map.repeat.set(1, 1);
    const plainB = new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.8 }); const bMat = [plainB, new THREE.MeshStandardMaterial({ map: fac.map, roughness: 0.4 }), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.7, metalness: 0.4 }), concM, plainB, plainB];
    const bld = new THREE.Mesh(new THREE.BoxGeometry(14, 9, 120).translate(19.5, 4.5, 0), bMat); bld.castShadow = true; bld.receiveShadow = true; bld.rotation.y = 0; g.add(bld);
    { const uv = bld.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i)); }
    // portas dos boxes
    for (let k = 0; k < 10; k++) { const d = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.6).rotateY(-PI / 2), new THREE.MeshStandardMaterial({ color: k % 3 ? 0x2b3440 : 0x9b1d1d, roughness: 0.6, metalness: 0.4 })); d.position.set(12.45, 1.8, -54 + k * 12); g.add(d); }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 124).translate(18, 9.4, 0), new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 })); roof.castShadow = true; g.add(roof);
  });
  const stands = []; const crowdT = [], crowdH = [];
  const PG = (() => { const torso = MG(prep(new THREE.CapsuleGeometry(0.2, 0.32, 1, 5).scale(1, 1, 0.75).translate(0, 0.5, 0))); const cheer = MG(torso, prep(new THREE.CapsuleGeometry(0.055, 0.45, 1, 3).rotateZ(-0.35).translate(0.27, 0.95, 0)), prep(new THREE.CapsuleGeometry(0.055, 0.45, 1, 3).rotateZ(0.35).translate(-0.27, 0.95, 0)));
    const head = prep(new THREE.SphereGeometry(0.13, 6, 4).translate(0, 0.95, 0)); { const p = head.attributes.position, c = head.attributes.color; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.99) c.setXYZ(i, 0.15, 0.1, 0.07); }
    return { torso, cheer, head }; })();
  const shirt = [0xc0392b, 0x2471a3, 0xf1c40f, 0xffffff, 0x27ae60, 0x111111, 0xe67e22, 0x8e44ad, 0xd35400, 0x1abc9c, 0xe74c3c, 0x34495e];
  const skin = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac, 0x6b4226];
  function grandstand(i, side, len, rows) {
    const off = (side > 0 ? S.wl[i] : S.wr[i]) + 5;
    along(i, side, off, len, (g) => {
      // degraus
      const steps = []; for (let r = 0; r < rows; r++) steps.push(new THREE.BoxGeometry(1.0, 0.55 * (r + 1) + 0.6, len).translate(0.5 + r * 1.0, (0.55 * (r + 1) + 0.6) / 2, 0).toNonIndexed());
      const st = new THREE.Mesh(mergeGeometries(steps), concM); st.castShadow = true; st.receiveShadow = true; g.add(st);
      const seatG = []; for (let r = 0; r < rows; r++) seatG.push(new THREE.BoxGeometry(0.45, 0.12, len - 1).translate(0.75 + r * 1.0, 0.55 * (r + 1) + 0.66, 0).toNonIndexed());
      g.add(new THREE.Mesh(mergeGeometries(seatG), new THREE.MeshStandardMaterial({ color: side > 0 ? 0x1f5fae : 0xc8202a, roughness: 0.6 })));
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.4, rows * 0.55 + 6.5, len).translate(rows + 0.3, (rows * 0.55 + 6.5) / 2, 0), concM); back.castShadow = true; g.add(back);
      const rf = new THREE.Mesh(new THREE.BoxGeometry(rows + 3, 0.3, len + 2).rotateZ(0.08).translate(rows / 2 - 0.5, rows * 0.55 + 6.3, 0), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5, metalness: 0.3 })); rf.castShadow = true; g.add(rf);
      for (let k = -len / 2 + 2; k <= len / 2 - 2; k += 12) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, rows * 0.55 + 5.6, 8).translate(-1.2, (rows * 0.55 + 5.6) / 2, k), postM); g.add(c); }
      const fence = new THREE.Mesh(new THREE.PlaneGeometry(len, 3.2).rotateY(PI / 2).translate(-2.2, 1.6, 0), fM); g.add(fence);
      // torcida
      const nPer = Math.floor((len - 2) / 0.62), cnt = Math.round(rows * nPer * 0.86 * quality);
      const tM = new THREE.InstancedMesh(PG.torso, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), cnt);
      const cM = new THREE.InstancedMesh(PG.cheer, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), cnt);
      const hM = new THREE.InstancedMesh(PG.head, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), cnt * 2);
      tM.count = cM.count = hM.count = 0; const people = [];
      for (let r = 0; r < rows; r++) for (let k = 0; k < nPer; k++) { if (Math.random() > 0.86 * quality) continue; const p = { x: 0.85 + r * 1.0 + rnd(-0.05, 0.05), y: 0.55 * (r + 1) + 0.66, z: -len / 2 + 1 + k * 0.62 + rnd(-0.08, 0.08), ph: Math.random() * 7, f: rnd(5, 9), ch: Math.random() < 0.3 };
        const M = p.ch ? cM : tM; if (M.count >= cnt) continue; p.m = M; p.mi = M.count; p.hi = hM.count; M.setColorAt(M.count++, tc.set(shirt[(Math.random() * shirt.length) | 0])); hM.setColorAt(hM.count++, tc.set(skin[(Math.random() * skin.length) | 0])); people.push(p); }
      for (const M of [tM, cM, hM]) { M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (M.instanceColor) M.instanceColor.needsUpdate = true; g.add(M); }
      const wp = new THREE.Vector3(); g.updateMatrixWorld(); g.localToWorld(wp.set(rows / 2, 0, 0));
      const S0 = { g, people, tM, cM, hM, pos: wp.clone(), rot: -PI / 2 };
      animStand(S0, 0, 0); for (const M of [tM, cM, hM]) M.computeBoundingSphere(); stands.push(S0);
    });
  }
  const m5 = new THREE.Matrix4(), q5 = new THREE.Quaternion(), p5 = new THREE.Vector3(), sc5 = new THREE.Vector3(1, 1, 1), yAx = new THREE.Vector3(0, 1, 0);
  function animStand(S0, t, hype) {
    q5.setFromAxisAngle(yAx, -PI / 2);
    for (const p of S0.people) { const j = Math.max(0, Math.sin(t * p.f + p.ph)); const b = j * (0.04 + hype * 0.22 * (p.ch ? 1 : 0.6)); p5.set(p.x, p.y + b, p.z); m5.compose(p5, q5, sc5); p.m.setMatrixAt(p.mi, m5); S0.hM.setMatrixAt(p.hi, m5); }
    S0.tM.instanceMatrix.needsUpdate = S0.cM.instanceMatrix.needsUpdate = S0.hM.instanceMatrix.needsUpdate = true;
  }
  grandstand((N - 15) % N, -1, 110, 12);
  // arquibancadas extras na parte de fora de curvas, onde tem espaço
  { const cand = []; for (let i = 60; i < N - 120; i += 6) if (Math.abs(S.k[i]) > 1 / 140) cand.push(i);
    let placed = 0; const used = [];
    for (const i of cand.sort(() => Math.random() - 0.5)) { if (placed >= 2) break; const side = S.k[i] > 0 ? -1 : 1; const off = (side > 0 ? S.wl[i] : S.wr[i]) + 5;
      if (used.some(u => Math.abs(u - i) < 120)) continue;
      let ok = true; for (const d of [-25, 0, 25]) for (const o of [off, off + 15]) { const x = S.x[i] + S.nx[i] * side * o + S.tx[i] * d, z = S.z[i] + S.nz[i] * side * o + S.tz[i] * d; if (S.distTo(x, z)[0] < off - 2) ok = false; }
      if (!ok) continue; grandstand(i, side, 50, 9); used.push(i); placed++; } }

  /* ---------- árvores e morros ---------- */
  const TG = treeGeos(); const leafM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); const pineM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, color: 0x3f6b3a });
  const trunkM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const nT = Math.round(900 * quality);
  const crowns = TG.crowns.map(g => chunked(g, leafM, root)), pine = chunked(TG.pine, pineM, root), trunk = chunked(TG.trunk, trunkM, root), trunkP = chunked(TG.trunkPine, trunkM, root);
  const pad = 420; let tries = 0;
  while (trunk.count + trunkP.count < nT && tries++ < 40000) {
    const x = rnd(S.box.minX - pad, S.box.maxX + pad), z = rnd(S.box.minZ - pad, S.box.maxZ + pad); const [d, i] = S.distTo(x, z, 6);
    if (d < Math.max(S.wl[i], S.wr[i]) + 10) continue; if ((i > N - 70 || i < 30) && d < 55) continue; if (d < 60 && Math.random() < 0.5) continue;
    // fora da área dos boxes e arquibancadas
    if (stands.some(s => s.pos.distanceTo(v3.set(x, 0, z)) < 55)) continue;
    const sc = rnd(0.85, 1.6), ry = Math.random() * PI * 2; q.setFromAxisAngle(up, ry); v3.set(x, 0, z); m4.compose(v3, q, new THREE.Vector3(sc, sc * rnd(0.9, 1.25), sc));
    if (Math.random() < 0.3) { pine.add(m4); trunkP.add(m4); } else { const c = crowns[(Math.random() * 2) | 0]; c.add(m4, tc.setHSL(rnd(0.22, 0.3), rnd(0.35, 0.55), rnd(0.42, 0.6))); trunk.add(m4); }
  }
  for (const m of [...crowns, pine, trunk, trunkP]) m.done();
  // morros em volta com mata
  { const R0 = Math.max(S.box.maxX - S.box.minX, S.box.maxZ - S.box.minZ) / 2 + 650;
    const H = (x, z) => { const r = Math.hypot(x, z), a = Math.atan2(z, x); const k = Math.min(1, Math.max(0, (r - R0) / 700)); return Math.max(0, k * (90 + 70 * Math.sin(a * 3 + 1) + 45 * Math.sin(a * 7 + 2) + 25 * Math.sin(a * 13)) * (0.6 + 0.4 * Math.sin(r * 0.004))); };
    const g = new THREE.RingGeometry(R0, R0 + 1800, 160, 14).rotateX(-PI / 2); const p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x); p.setY(i, H(x, z)); const c = 0.75 + 0.2 * Math.sin(a * 11 + r * 0.01); col.push(0.32 * c, 0.45 * c, 0.24 * c); }
    g.translate(S.box.cx, -0.2, S.box.cz); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const hills = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); root.add(hills);
    const far = new THREE.InstancedMesh(TG.far, leafM, Math.round(3500 * quality)); far.count = 0;
    for (let n = 0; n < 12000 && far.count < far.instanceMatrix.count; n++) { const a = Math.random() * PI * 2, r = R0 + 60 + Math.random() * 1000; const lx = Math.cos(a) * r, lz = Math.sin(a) * r; const y = H(lx, lz); if (y < 4) continue;
      const sc = rnd(1.8, 3.2); m4.compose(v3.set(S.box.cx + lx, y - 0.8, S.box.cz + lz), q.setFromAxisAngle(up, Math.random() * 6), new THREE.Vector3(sc, sc, sc)); far.setMatrixAt(far.count++, m4); far.setColorAt(far.count - 1, tc.setHSL(rnd(0.22, 0.32), rnd(0.3, 0.5), rnd(0.26, 0.4))); }
    far.instanceMatrix.needsUpdate = true; if (far.instanceColor) far.instanceColor.needsUpdate = true; far.computeBoundingSphere(); root.add(far); }

  // velocidade máxima segura em cada ponto (para a IA)
  S.calcVmax = (grip, brake, top) => { const V = new Float32Array(N); for (let i = 0; i < N; i++) V[i] = Math.min(top, Math.sqrt(grip / Math.max(1e-4, Math.abs(S.k[i])))); for (let pass = 0; pass < 3; pass++) for (let i = N - 1; i >= 0; i--) { const nx = V[(i + 1) % N]; V[i] = Math.min(V[i], Math.sqrt(nx * nx + 2 * brake * S.ds)); } return V; };
  S.lights = lights; S.stands = stands; S.root = root; S.animStands = (t, hypeFn) => { for (const s of stands) { const h = hypeFn(s); if (h >= 0) animStand(s, t, h); } };
  S.dispose = () => { scene.remove(root); root.traverse(o => { o.geometry?.dispose(); }); };
  return S;
}
