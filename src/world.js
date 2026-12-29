// O mundo 3D: céu, sol, morros, ruas com calçada, prédios detalhados, árvores, carros e pessoas
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { N, T, idx, inMap, DIRS, isRoad, BUILD } from './sim.js';
import { canvasTex, facade, grassTex, asphaltTex, paverTex, concreteTex, tileRoofTex, metalRoofTex, gravelTex, shadowTex, glowTex, waterNormal } from './textures.js';
import { prep, paint, MG, rb, bx, cyl, at, archetypes, treeGeos, carGeos, personGeos } from './models.js';

const W = N * T, H = W / 2, PI = Math.PI;
const tileX = x => (x - N / 2 + 0.5) * T, tileZ = z => (z - N / 2 + 0.5) * T;
const rnd = (a, b) => a + Math.random() * (b - a);
const hash = (x, z, k = 0) => { let h = (x * 374761393 + z * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const ss = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// altura do terreno: plano na cidade, morros em volta
const hgt = (x, z) => { const r = Math.hypot(x, z), k = ss(r, 400, 820); if (!k) return 0; const n = Math.sin(x * 0.011 + Math.sin(z * 0.006) * 2.1) * 0.5 + Math.sin(z * 0.013 + x * 0.004) * 0.35 + Math.sin((x + z) * 0.027) * 0.15; return k * (22 + n * 38 + k * 70); };

export function createWorld(canvas) {
  const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent) || Math.min(innerWidth, innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.6;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 4000);
  scene.fog = new THREE.Fog(0xb8cbe0, 450, 1700);

  /* céu com nuvens */
  const sky = new Sky(); sky.scale.setScalar(10000); scene.add(sky);
  const su = sky.material.uniforms; su.rayleigh.value = 1.5; su.mieCoefficient.value = 0.011; su.mieDirectionalG.value = 0.82;
  if (su.cloudCoverage) { su.cloudCoverage.value = 0.45; su.cloudDensity.value = 0.5; }
  const sunDir = new THREE.Vector3();
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -160; sc.right = 160; sc.top = 160; sc.bottom = -160; sc.near = 10; sc.far = 1000;
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.5; sun.shadow.radius = 3; scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a6248, 0.6); scene.add(hemi);
  // reflexo do céu nos vidros, carros e água
  const pm = new THREE.PMREMGenerator(renderer); const envScene = new THREE.Scene();
  { const g = new THREE.SphereGeometry(100, 32, 16), col = [], c = new THREE.Color(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 100; if (y > 0) c.setRGB(0.62 - y * 0.3, 0.76 - y * 0.24, 1.0 - y * 0.12); else c.setRGB(0.3, 0.33, 0.27); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); envScene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const s = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); s.material.color.multiplyScalar(14); s.position.set(50, 60, 30); envScene.add(s); }
  scene.environment = pm.fromScene(envScene, 0.04).texture; scene.environmentIntensity = 0.4;

  /* texturas */
  const TX = { grass: grassTex(), asphalt: asphaltTex(), paver: paverTex(), concrete: concreteTex(), tile: tileRoofTex(), metalRoof: metalRoofTex(), gravel: gravelTex(), shadow: shadowTex(), glow: glowTex(), wn: waterNormal() };
  const planarUV = (g, s) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / s, p.getZ(i) / s); return g; };

  /* terreno com morros */
  const groundGeo = new THREE.PlaneGeometry(W * 7, W * 7, 140, 140).rotateX(-PI / 2);
  { const p = groundGeo.attributes.position, col = []; const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = hgt(x, z); p.setY(i, y); const m = Math.sin(x * 0.02) * Math.cos(z * 0.017) * 0.5 + 0.5; c.setRGB(0.92 + m * 0.12 - y * 0.0015, 0.95 + m * 0.08 - y * 0.001, 0.85 + m * 0.1); if (y > 60) c.multiplyScalar(0.85); col.push(c.r, c.g, c.b); }
    groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); groundGeo.computeVertexNormals(); planarUV(groundGeo, 12); }
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ map: TX.grass, vertexColors: true, roughness: 0.96 })); ground.receiveShadow = true; scene.add(ground);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(W, W)), new THREE.LineBasicMaterial({ color: 0xf4efe3, transparent: true, opacity: 0.25 }));
  edge.rotation.x = -PI / 2; edge.position.y = 0.1; scene.add(edge);

  /* materiais (vertexColors = sombra de contato e cores dos detalhes) */
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...o });
  const M = {
    plain: std({}), metal: std({ roughness: 0.42, metalness: 0.55 }), leafV: std({ color: 0x5a8a3a, roughness: 0.9 }), leaf: std({ roughness: 0.88 }),
    tile: std({ map: TX.tile, roughness: 0.8 }), cap: std({ color: 0xe9dfcc }), roofFlat: std({ map: TX.gravel, roughness: 0.95 }),
    metalRoof: std({ map: TX.metalRoof, roughness: 0.45, metalness: 0.5 }), glassDark: std({ color: 0x1b2633, roughness: 0.08, metalness: 0.6 }),
    water: new THREE.MeshStandardMaterial({ color: 0x1c5872, roughness: 0.05, metalness: 0.25, normalMap: TX.wn, normalScale: new THREE.Vector2(0.3, 0.3), transparent: true, opacity: 0.93 }),
    pool: new THREE.MeshStandardMaterial({ color: 0x2fb5d6, roughness: 0.05, metalness: 0.1, normalMap: TX.wn, normalScale: new THREE.Vector2(0.15, 0.15) }),
    sand: new THREE.MeshStandardMaterial({ color: 0xcbb98d, roughness: 1 }),
    sign: new THREE.MeshBasicMaterial({ vertexColors: true }),
    asphalt: new THREE.MeshStandardMaterial({ map: TX.asphalt, roughness: 0.9 }),
    paver: std({ map: TX.paver, roughness: 0.92 }),
    lotGrass: new THREE.MeshStandardMaterial({ map: TX.grass, roughness: 0.95, color: 0xdfeecf }), lotPave: new THREE.MeshStandardMaterial({ map: TX.concrete, roughness: 0.92 }),
    line: new THREE.MeshStandardMaterial({ color: 0xeeebe2, roughness: 0.7 }), yline: new THREE.MeshStandardMaterial({ color: 0xe9b824, roughness: 0.7 }),
    zone: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, depthWrite: false }),
    lamp: new THREE.MeshStandardMaterial({ color: 0x444444, emissive: 0xffd28a, emissiveIntensity: 0 }),
    head: std({ color: 0xffffff, emissive: 0xfff2c8, emissiveIntensity: 0 }), tail: std({ color: 0x8a1010, emissive: 0xff2010, emissiveIntensity: 0.2 }),
    carBody: std({ roughness: 0.28, metalness: 0.6 }), carGlass: std({ color: 0x18222c, roughness: 0.05, metalness: 0.7 }),
    smoke: new THREE.MeshStandardMaterial({ color: 0xdcdcdc, roughness: 1, transparent: true, opacity: 0.4, depthWrite: false }),
    decal: new THREE.MeshBasicMaterial({ map: TX.shadow, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ map: TX.glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    tl: new THREE.MeshBasicMaterial({ color: 0x33ff66 })
  };
  M.decal.alphaMap = TX.shadow; M.decal.map = null;

  /* fachadas */
  const FD = {
    casa: { w: 192, h: 96, cols: 3, rows: 1, wall: '#efe6d2', ground: 'door', lit: 0.6 },
    sobrado: { w: 192, h: 192, cols: 3, rows: 2, wall: '#e6d6b8', ground: 'door', lit: 0.6 },
    moderna: { w: 192, h: 96, cols: 2, rows: 1, wall: '#f3f1ec', frame: '#2b2b2b', style: 'big', glass: '#3e5566', lit: 0.6 },
    apto: { w: 256, h: 320, cols: 4, rows: 5, wall: '#d9d2c5', ground: 'lobby' },
    apto2: { w: 256, h: 256, cols: 4, rows: 4, wall: '#b8663f', brick: true, frame: '#efe9de', ground: 'lobby' },
    lobbyR: { w: 256, h: 96, cols: 4, rows: 1, wall: '#4a4643', ground: 'lobby' },
    torre: { w: 256, h: 768, cols: 4, rows: 10, wall: '#d6cfc2' },
    torre2: { w: 256, h: 1024, cols: 4, rows: 13, wall: '#e4ded3', ground: 'lobby' },
    loja: { w: 256, h: 192, cols: 3, rows: 2, wall: '#efe7d8', ground: 'shop', lit: 0.6 },
    mercado: { w: 256, h: 96, cols: 4, rows: 1, wall: '#ebe4d6', ground: 'shop', lit: 0.9 },
    lobbyC: { w: 256, h: 96, cols: 4, rows: 1, wall: '#2a2f35', ground: 'lobby' },
    escrit: { w: 256, h: 384, cols: 4, rows: 6, wall: '#c9ccd0', glass: '#4d7394', style: 'band', lit: 0.35 },
    escrit2: { w: 256, h: 512, cols: 5, rows: 8, glass: '#3d6b6a', style: 'curtain', lit: 0.3, ground: 'lobby' },
    torreC: { w: 256, h: 1024, cols: 5, rows: 12, glass: '#3f6f9e', style: 'curtain', lit: 0.28 },
    torreCs: { w: 256, h: 256, cols: 4, rows: 3, glass: '#3f6f9e', style: 'curtain', lit: 0.3 },
    torreCil: { w: 512, h: 1024, cols: 14, rows: 15, glass: '#5a7fa3', style: 'curtain', lit: 0.28, ground: 'lobby' },
    galpao: { w: 256, h: 128, cols: 3, rows: 1, wall: '#b8bec4', ground: 'dock', lit: 0.2 },
    galpao2: { w: 256, h: 128, cols: 3, rows: 2, wall: '#9aa6ae', style: 'factory', ground: 'dock' },
    fabrica: { w: 256, h: 192, cols: 5, rows: 2, wall: '#8b4a32', brick: true, style: 'factory', frame: '#5a3a2a', ground: 'dock' },
    fabrica2: { w: 256, h: 256, cols: 5, rows: 3, wall: '#a9a49a', style: 'factory', frame: '#6b6a66' },
    pol: { w: 256, h: 128, cols: 4, rows: 2, wall: '#eef0f3', glass: '#55728f', ground: 'lobby', lit: 0.7 },
    hosp: { w: 256, h: 256, cols: 5, rows: 4, wall: '#f4f4f2', glass: '#6c9cc4', ground: 'lobby', lit: 0.7 },
    escola: { w: 256, h: 128, cols: 6, rows: 2, wall: '#e2b77d', glass: '#5d7d99', lit: 0.5 },
    bomb: { w: 192, h: 128, cols: 3, rows: 2, wall: '#a8442f', brick: true, glass: '#3d4c5a', frame: '#e8dccb', lit: 0.6 },
    usina: { w: 192, h: 128, cols: 3, rows: 2, wall: '#a9b0b6', style: 'factory', lit: 0.4 }
  };
  const facadeMats = [], FM = {};
  for (const k in FD) { const f = facade(FD[k]); const glassy = /escrit2|torreC/.test(k); const m = std({ map: f.map, emissiveMap: f.em, emissive: 0xffffff, emissiveIntensity: 0, roughness: glassy ? 0.12 : 0.78, metalness: glassy ? 0.55 : 0 }); facadeMats.push(m); FM[k] = m; }
  const matFor = key => { if (key.startsWith('F:')) { const f = FM[key.slice(2)]; return [f, f, M.roofFlat, M.roofFlat, f, f]; } if (key.startsWith('FC:')) return [FM[key.slice(3)], M.roofFlat, M.roofFlat]; if (key === 'gable') return [M.cap, M.tile]; if (key === 'metalRoofArr') return [M.metalRoof, M.plain, M.plain]; return M[key]; };

  /* ---------- instâncias ---------- */
  const D = new THREE.Object3D(), C = new THREE.Color(), MX = new THREE.Matrix4(), MY = new THREE.Matrix4();
  const inst = (geo, mat, cap, shadow = true, colors = false) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (colors) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); scene.add(m); return m; };
  const put = (mesh, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => { D.position.set(x, y, z); D.rotation.set(0, ry, 0); D.scale.set(sx, sy, sz); D.updateMatrix(); mesh.setMatrixAt(mesh.count++, D.matrix); return mesh.count - 1; };
  const color = (mesh, i, hex) => { C.set(hex); mesh.setColorAt(i, C); };
  const statics = [];
  const sinst = (...a) => { const m = inst(...a); statics.push(m); return m; };

  // prédios
  const ARCH = archetypes(); const CAP = 1200;
  const archMeshes = {};
  for (const k in ARCH) archMeshes[k] = ARCH[k].map(v => ({ ...v, parts: v.parts.map(p => ({ ...p, mesh: sinst(p.g, matFor(p.m), CAP, p.m !== 'leafV' && p.m !== 'pool', !!p.tint) })) }));
  const decalM = sinst(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), M.decal, CAP * 2, false);

  // ruas
  const SW = 1.6, SWH = 0.18;
  const roadM = sinst(new THREE.PlaneGeometry(T, T).rotateX(-PI / 2).translate(0, 0.05, 0), M.asphalt, N * N, false);
  const swStrip = sinst(planarUV(prep(new THREE.BoxGeometry(T - SW * 2, SWH, SW).translate(0, SWH / 2, T / 2 - SW / 2)), 2.2), M.paver, N * N * 4, false);
  const swCorner = sinst(planarUV(prep(new THREE.BoxGeometry(SW, SWH, SW).translate(T / 2 - SW / 2, SWH / 2, T / 2 - SW / 2)), 2.2), M.paver, N * N * 4, false);
  const dashM = sinst(new THREE.BoxGeometry(0.16, 0.02, 1.6), M.yline, N * N * 4, false);
  const edgeLine = sinst(new THREE.BoxGeometry(T - SW * 2, 0.02, 0.12).translate(0, 0, T / 2 - SW - 0.3), M.line, N * N * 4, false);
  const zebra = sinst(MG(Array.from({ length: 7 }, (_, i) => new THREE.BoxGeometry(0.42, 0.02, 2.2).translate(-2.7 + i * 0.9, 0, 0))), M.line, N * N * 4, false);
  const railM = sinst(paint(new THREE.BoxGeometry(T, 1.0, 0.25).translate(0, 0.5, T / 2 - 0.12), '#cfc9bd', false), M.plain, N * N * 2, true);
  const pillarM = sinst(paint(cyl(0.7, 0.7, 3.2, 10), '#bdb7ab', false), M.plain, N * N, true);
  const poleM = sinst(MG(paint(cyl(0.08, 0.12, 7, 8), '#5f666d', false), paint(new THREE.CylinderGeometry(0.05, 0.05, 2.0, 6).rotateZ(PI / 2).translate(-0.95, 7, 0), '#5f666d', false)), M.metal, N * N, true);
  const lampM = sinst(new THREE.BoxGeometry(0.75, 0.16, 0.36).translate(-1.85, 6.95, 0), M.lamp, N * N, false);
  const glowM = sinst(new THREE.PlaneGeometry(9, 9).rotateX(-PI / 2), M.glow, N * N, false);
  const tlM = sinst(MG(paint(cyl(0.09, 0.11, 5.2, 8), '#2d3135', false), paint(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6).rotateZ(PI / 2).translate(-1.7, 5.1, 0), '#2d3135', false), paint(new THREE.BoxGeometry(0.4, 1.1, 0.35).translate(-3.2, 4.4, 0), '#1d2023', false)), M.metal, N * N, true);
  const tlLight = sinst(new THREE.SphereGeometry(0.12, 8, 6).translate(-3.2, 4.1, 0.19), M.tl, N * N, false);
  const lotGrassM = sinst(new THREE.PlaneGeometry(T - 0.3, T - 0.3).rotateX(-PI / 2).translate(0, 0.04, 0), M.lotGrass, CAP * 3, false);
  const lotPaveM = sinst(new THREE.PlaneGeometry(T - 0.3, T - 0.3).rotateX(-PI / 2).translate(0, 0.04, 0), M.lotPave, CAP * 3, false);
  const zoneM = sinst(new THREE.PlaneGeometry(T - 1, T - 1).rotateX(-PI / 2).translate(0, 0.09, 0), M.zone, N * N, false, true);
  const waterM = sinst(new THREE.PlaneGeometry(T, T).rotateX(-PI / 2).translate(0, -0.15, 0), M.water, N * N, false);
  const sandM = sinst(new THREE.PlaneGeometry(T * 1.5, T * 1.5).rotateX(-PI / 2).translate(0, 0.02, 0), M.sand, N * N, false);

  // árvores
  const TG = treeGeos(); const TCAP = 9000;
  const crownMs = TG.crowns.map(g => sinst(g, M.leaf, TCAP, true, true)), pineM = sinst(TG.pine, M.leaf, TCAP, true, true);
  const trunkM = sinst(TG.trunk, M.plain, TCAP, true), trunkPM = sinst(TG.trunkPine, M.plain, TCAP, true);
  const farM = inst(TG.far, M.leaf, 4500, false, true);
  { let n = 0; while (farM.count < 4500 && n++ < 40000) { const a = Math.random() * PI * 2, r = rnd(330, 1500); const x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(x) < H + 30 && Math.abs(z) < H + 30) continue; const f = Math.sin(x * 0.01) + Math.cos(z * 0.012); if (f < 0.1 && Math.random() < 0.85) continue;
      const s = rnd(0.9, 1.6); const i = put(farM, x, hgt(x, z) - 0.3, z, rnd(0, 6), s, s * rnd(0.85, 1.3), s); C.setHSL(rnd(0.24, 0.33), rnd(0.35, 0.55), rnd(0.2, 0.32)); farM.setColorAt(i, C); }
    farM.instanceMatrix.needsUpdate = true; farM.instanceColor.needsUpdate = true; }
  const tree = (x, z, s, kind, y = 0) => {
    const pine = kind < 0.3; put(pine ? trunkPM : trunkM, x, y, z, kind * 9, s, s, s);
    const m = pine ? pineM : crownMs[(kind * 10 | 0) % 2]; const i = put(m, x, y, z, kind * 9, s, s * (0.9 + kind * 0.25), s);
    C.setHSL(pine ? 0.3 + kind * 0.1 : 0.2 + kind * 0.13, pine ? 0.4 : 0.5, pine ? 0.25 : 0.34 + kind * 0.06); m.setColorAt(i, C);
  };

  /* ---------- serviços (cada um é um modelo próprio) ---------- */
  const services = new THREE.Group(); scene.add(services);
  const CG = carGeos();
  function serviceModel(type) {
    const g = new THREE.Group(); const add = (geo, mat, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(prep(geo), mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
    const F = k => matFor('F:' + k);
    add(new THREE.PlaneGeometry(T - 0.3, T - 0.3).rotateX(-PI / 2).translate(0, 0.045, 0), type === 'parque' ? M.lotGrass : M.lotPave, 0, 0, 0, false);
    const vehicle = (x, z, col, rot = 0, light) => { const b = add(CG.types[0].body.clone(), std({ color: col, roughness: 0.3, metalness: 0.5 }), x, 0, z); b.rotation.y = rot; const gl = add(CG.types[0].glass.clone(), M.carGlass, x, 0, z); gl.rotation.y = rot; if (light) { const l = add(new THREE.BoxGeometry(1.1, 0.18, 0.35), new THREE.MeshBasicMaterial({ color: light }), x, 1.6, z); l.rotation.y = rot; } };
    if (type === 'agua') {
      add(paint(cyl(2.6, 2.6, 5.5, 28), '#e3e9ec', false), M.metal, -1.6, 4.2, -1.4);
      add(paint(new THREE.SphereGeometry(2.6, 28, 10, 0, PI * 2, 0, PI / 2), '#2f7fb8', false), M.metal, -1.6, 9.7, -1.4);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(paint(cyl(0.16, 0.16, 4.3, 8), '#8d949a', false), M.metal, -1.6 + a * 1.9, 0, -1.4 + b * 1.9);
      add(paint(rb(4.2, 3.2, 3.2, 0.1)), F('pol'), 2.4, 0, 2.6);
      add(paint(new THREE.CylinderGeometry(0.3, 0.3, 5).rotateZ(PI / 2), '#8d949a', false), M.metal, 0.6, 0.5, -1.4);
      add(paint(bx(9.4, 2, 0.06), '#7f878d', false), M.metal, 0, 0, -4.7);
    } else if (type === 'energia') {
      const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(3.7 - Math.sin(t * PI * 0.92) * 1.35 + t * 0.15, t * 12)); }
      add(paint(new THREE.LatheGeometry(pts, 32), '#d0ccc3'), std({ side: THREE.DoubleSide, roughness: 0.95 }), -2, 0, -1.6);
      add(paint(rb(4.4, 4.2, 3.6, 0.08)), F('usina'), 2.4, 0, 2.6);
      add(paint(cyl(0.45, 0.6, 10, 12), '#b9b3a9'), M.plain, 3.3, 0, -2.8); add(paint(cyl(0.5, 0.5, 0.9, 12), '#c0392b', false), M.plain, 3.3, 8.6, -2.8);
      for (const x of [-4, -2.8]) add(paint(MG(paint(cyl(0.08, 0.1, 7, 6), '#8d949a', false), paint(new THREE.BoxGeometry(2.2, 0.1, 0.1).translate(0, 6.6, 0), '#8d949a', false)), '#8d949a', false), M.metal, x, 0, 3.8);
      chimneys.push({ g, local: [-2, 12, -1.6], big: true }, { g, local: [3.3, 10, -2.8] });
    } else if (type === 'policia') {
      add(paint(rb(8.2, 4.6, 6, 0.1)), F('pol'), 0, 0, -1.6);
      add(paint(bx(8.25, 0.7, 6.05), '#1f4fa3', false), M.plain, 0, 3.3, -1.6);
      add(paint(bx(2.6, 0.8, 0.2), '#ffffff', false), new THREE.MeshBasicMaterial({ color: 0x3d7dff }), 0, 3.35, 1.42);
      vehicle(2.4, 3.3, 0xf2f2f2, 0, 0x2a5bff); vehicle(-2.4, 3.3, 0x1d1d1d, 0, 0xff2a2a);
    } else if (type === 'bombeiro') {
      add(paint(rb(8.2, 5.2, 6, 0.1)), F('bomb'), 0, 0, -1.6);
      for (const x of [-2.3, 2.3]) add(paint(bx(3.2, 3.6, 0.1), '#3a4148', false), M.metal, x, 0, 1.42);
      add(MG(paint(rb(2.5, 2.4, 6.8, 0.15).translate(0, 0.45, 0), '#c0261d', false), paint(bx(2.3, 0.5, 4.2).translate(0, 2.85, -1), '#b8bcc0', false), ...[-2.2, 0.2, 2.2].map(z => paint(new THREE.CylinderGeometry(0.48, 0.48, 2.6, 12).rotateZ(PI / 2).translate(0, 0.48, z), '#1a1a1a', false))), M.metal, 2.3, 0, 3.4);
    } else if (type === 'hospital') {
      add(paint(rb(8.6, 12, 7, 0.12)), F('hosp'), 0, 0, -1);
      const red = new THREE.MeshBasicMaterial({ color: 0xd62828 });
      add(new THREE.BoxGeometry(2.4, 0.6, 0.18), red, 0, 9.6, 2.6); add(new THREE.BoxGeometry(0.6, 2.4, 0.18), red, 0, 9.6, 2.6);
      add(paint(cyl(3, 3, 0.25, 28), '#3b4045', false), M.plain, 0, 12, -1); add(paint(bx(2.2, 0.02, 0.3), '#f2f2f2', false), M.plain, 0, 12.26, -1);
      add(paint(bx(3.6, 0.25, 2.6), '#e9e9e9', false), M.plain, -2, 3.2, 3.6); vehicle(2.6, 3.4, 0xf4f4f4, 0, 0xff3030);
    } else if (type === 'escola') {
      add(paint(rb(9.2, 6, 5, 0.1)), F('escola'), 0, 0, -2.2);
      add(new THREE.PlaneGeometry(7.4, 3.8).rotateX(-PI / 2), std({ color: 0x3b7f4a }), 0, 0.07, 2.6, false);
      add(new THREE.PlaneGeometry(6.8, 3.2).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true }), 0, 0.08, 2.6, false);
      add(paint(cyl(0.06, 0.06, 7.5, 6), '#cfd3d6', false), M.metal, 4.2, 0, 4.2);
      add(new THREE.PlaneGeometry(1.8, 1.1), new THREE.MeshStandardMaterial({ color: 0x1e8f3e, side: THREE.DoubleSide }), 5.1, 6.9, 4.2);
    } else if (type === 'parque') {
      const path = std({ color: 0xd8c9a3, roughness: 1 });
      add(new THREE.PlaneGeometry(1.6, T - 0.6).rotateX(-PI / 2), path, 0, 0.06, 0, false); add(new THREE.PlaneGeometry(T - 0.6, 1.6).rotateX(-PI / 2), path, 0, 0.061, 0, false);
      add(paint(cyl(1.7, 1.9, 0.6, 28), '#cfc9bd', false), M.plain, 0, 0, 0); add(new THREE.CylinderGeometry(1.45, 1.45, 0.1, 28), M.pool, 0, 0.6, 0); add(paint(cyl(0.15, 0.3, 1.4, 10), '#cfc9bd', false), M.plain, 0, 0.6, 0);
      for (const [x, z, k] of [[-3, -3, 0.5], [3, 3, 0.7], [3, -3, 0.9], [-3, 3, 0.2]]) { add(TG.trunk.clone(), M.plain, x, 0, z); const c = add(TG.crowns[0].clone(), std({ color: 0x4f8a35 }), x, 0, z); c.scale.setScalar(0.85); }
      for (const x of [-1.8, 1.8]) add(paint(bx(1.4, 0.45, 0.5), '#6b4b32', false), M.plain, x, 0, 3.9);
    }
    return g;
  }

  /* ---------- montar a cidade a partir do mapa ---------- */
  let lastG = null; const roadList = []; const chimneys = [];
  function rebuild(G) {
    lastG = G; roadList.length = 0;
    for (const m of statics) m.count = 0;
    services.clear(); chimneys.length = 0;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const t = G.tiles[idx(x, z)], px = tileX(x), pz = tileZ(z);
      if (t.t === 'agua_nat' || t.t === 'ponte') { put(waterM, px, 0, pz); put(sandM, px, 0, pz); }
      if (t.tr && !t.t) { const n = 1 + ((hash(x, z) * 3) | 0); for (let k = 0; k < n; k++) tree(px + (hash(x, z, k + 1) - 0.5) * 7, pz + (hash(x, z, k + 7) - 0.5) * 7, 0.8 + hash(x, z, k + 3) * 0.6, hash(x, z, k + 5)); }
      if (isRoad(t)) {
        const bridge = t.t === 'ponte', y = bridge ? 1.6 : 0; roadList.push([x, z]);
        put(roadM, px, y, pz);
        const con = DIRS.map(([dx, dz]) => inMap(x + dx, z + dz) && isRoad(G.tiles[idx(x + dx, z + dz)]));
        const nc = con.filter(Boolean).length;
        for (let q = 0; q < 4; q++) put(swCorner, px, y, pz, q * PI / 2);
        DIRS.forEach(([dx, dz], d) => {
          const ry = Math.atan2(dx, dz); // gira o "lado da frente" (+z) para a direção d
          if (con[d] && nc <= 2) { put(dashM, px + dx * 1.6, y + 0.06, pz + dz * 1.6, d % 2 ? 0 : PI / 2); put(dashM, px + dx * 4.4, y + 0.06, pz + dz * 4.4, d % 2 ? 0 : PI / 2, 1, 1, 0.5); }
          if (con[d] && nc >= 3) put(zebra, px + dx * 3.75, y + 0.06, pz + dz * 3.75, ry);
          if (!con[d]) { put(swStrip, px, y, pz, ry); put(edgeLine, px, y + 0.06, pz, ry); if (bridge) put(railM, px, y + SWH, pz, ry);
            if (!bridge && (x * 7 + z * 3 + d) % 3 === 0) { put(poleM, px + dx * (T / 2 - 0.6), y + SWH, pz + dz * (T / 2 - 0.6), ry - PI / 2); put(lampM, px + dx * (T / 2 - 0.6), y + SWH, pz + dz * (T / 2 - 0.6), ry - PI / 2); put(glowM, px + dx * 2.6, y + 0.12, pz + dz * 2.6); } }
        });
        if (nc >= 3 && !bridge) { put(tlM, px + T / 2 - 0.6, SWH, pz + T / 2 - 0.6, 0); put(tlLight, px + T / 2 - 0.6, SWH, pz + T / 2 - 0.6, 0); }
        if (bridge) put(pillarM, px, -1.6, pz);
      }
      const b = BUILD[t.t];
      if (b?.zona) {
        if (!t.lv) { const i = put(zoneM, px, 0, pz); color(zoneM, i, b.cor); continue; }
        const vars = archMeshes[t.t + t.lv], v = vars[t.v % vars.length], ry = -t.rot * PI / 2 + PI / 2;
        put(t.t === 'R' && t.lv === 1 ? lotGrassM : lotPaveM, px, 0, pz, ry);
        const sy = v.sy ? 0.88 + hash(x, z, 4) * 0.3 : 1;
        for (const p of v.parts) { const i = put(p.mesh, px, 0, pz, ry, 1, sy, 1); if (p.tint) color(p.mesh, i, p.tint[(t.v + x * 3 + z) % p.tint.length]); }
        const [fw, fd, fx, fz] = v.fp, c = Math.cos(ry), s = Math.sin(ry);
        D.position.set(px + fx * c + fz * s, 0.08, pz - fx * s + fz * c); D.rotation.set(0, ry, 0); D.scale.set(fw * 1.25, 1, fd * 1.25); D.updateMatrix(); decalM.setMatrixAt(decalM.count++, D.matrix);
        for (const ch of v.chim || []) chimneys.push({ wx: px + ch[0] * c + ch[2] * s, wy: ch[1], wz: pz - ch[0] * s + ch[2] * c });
        if (v.tree) { const [tx, tz] = v.tree; tree(px + tx * c + tz * s, pz - tx * s + tz * c, 0.75, hash(x, z, 9) * 0.7 + 0.3); }
      }
      if (b?.serv) { const g = serviceModel(t.t); g.position.set(px, 0, pz); g.rotation.y = -t.rot * PI / 2 + PI / 2; services.add(g); }
    }
    for (const c of chimneys) if (c.g) { const v = new THREE.Vector3(...c.local); c.g.updateMatrixWorld(true); v.applyMatrix4(c.g.matrixWorld); c.wx = v.x; c.wy = v.y; c.wz = v.z; }
    for (const m of statics) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    spawnTraffic(G);
  }

  /* ---------- carros e pessoas ---------- */
  const CC = 260, PCAP = 420;
  const carBody = CG.types.map(t => inst(t.body, M.carBody, CC, true, true)), carGlass = CG.types.map(t => inst(t.glass, M.carGlass, CC, false));
  const wheelM = inst(CG.wheel, M.plain, CC * 4, false), headM = inst(CG.head, M.head, CC, false), tailM = inst(CG.tail, M.tail, CC, false);
  const wheelOff = CG.wheelPos.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(x, y, z));
  const PG = personGeos();
  const torsoM = inst(PG.torso, M.plain, PCAP, false, true), legM = inst(PG.leg, M.plain, PCAP * 2, false, true), pheadM = inst(PG.head, M.plain, PCAP, false, true);
  const hipL = new THREE.Matrix4().makeTranslation(0.1, 0.86, 0), hipR = new THREE.Matrix4().makeTranslation(-0.1, 0.86, 0);
  const smokeTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(235,235,235,0.55)'); gr.addColorStop(0.5, 'rgba(220,220,220,0.25)'); gr.addColorStop(1, 'rgba(210,210,210,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const smokeSets = [5, 11, 18].map(sz => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(300 * 3), 3)); const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: smokeTex, size: sz, transparent: true, depthWrite: false, color: 0xffffff })); pts.frustumCulled = false; scene.add(pts); return pts; });
  const CARC = ['#e8e8e8', '#1c1c1c', '#9a9fa5', '#b3261e', '#1f4e8c', '#f2f2f2', '#2d2d2d', '#5c6b73', '#c9a227', '#2e6b3f', '#ffffff', '#6d1a1a', '#bfc3c7', '#e8d9b5'];
  const SKIN = ['#f1c7a5', '#d8a27a', '#a8714a', '#7a4b2c', '#e9b48e', '#5c3a22'], SHIRT = ['#2b4c7e', '#c0392b', '#2d2d2d', '#e5e5e5', '#27ae60', '#8e44ad', '#d35400', '#34495e', '#f1c40f', '#ecf0f1', '#16a085'], PANTS = ['#2c3e50', '#1f2a36', '#3d3d3d', '#5d4a3a', '#2f4f6f', '#c8b99b'];
  let cars = [], peds = [], smoke = [];
  const roadOK = (x, z) => inMap(x, z) && isRoad(lastG.tiles[idx(x, z)]);
  function spawnTraffic(G) {
    const st = G.stats || {}; const nc = Math.min(CC, Math.round(Math.min(roadList.length * 0.5, 12 + (st.pop || 0) / 18 + (st.jobs || 0) / 30)));
    const np = Math.min(PCAP, Math.round(Math.min(roadList.length * 1.3, 6 + (st.pop || 0) / 8)));
    const mk = (speed, lane) => { const [x, z] = roadList[(Math.random() * roadList.length) | 0]; const opts = DIRS.map((d, i) => i).filter(d => roadOK(x + DIRS[d][0], z + DIRS[d][1])); const d = opts.length ? opts[(Math.random() * opts.length) | 0] : 0; return { x, z, d, p: Math.random(), s: speed * rnd(0.8, 1.2), lane, yaw: Math.atan2(DIRS[d][0], DIRS[d][1]), ph: Math.random() * 6 }; };
    if (!roadList.length) { cars = []; peds = []; return; }
    while (cars.length < nc) { const c = mk(0.5, 1.75); c.col = CARC[(Math.random() * CARC.length) | 0]; c.type = Math.random() < 0.3 ? 1 : 0; cars.push(c); } cars.length = nc;
    while (peds.length < np) { const p = mk(0.085, (T / 2 - 0.8) * (Math.random() < 0.5 ? 1 : -1)); p.sk = SKIN[(Math.random() * SKIN.length) | 0]; p.sh = SHIRT[(Math.random() * SHIRT.length) | 0]; p.pa = PANTS[(Math.random() * PANTS.length) | 0]; p.sc = rnd(0.9, 1.08); peds.push(p); } peds.length = np;
  }
  function step(a, dt) {
    a.p += a.s * dt;
    while (a.p >= 1) {
      a.p -= 1; a.x += DIRS[a.d][0]; a.z += DIRS[a.d][1];
      if (!roadOK(a.x, a.z)) { a.x -= DIRS[a.d][0]; a.z -= DIRS[a.d][1]; a.d = (a.d + 2) % 4; continue; }
      const opts = [0, 1, 3].map(k => (a.d + k) % 4).filter(d => roadOK(a.x + DIRS[d][0], a.z + DIRS[d][1]));
      a.d = opts.length ? (opts.includes(a.d) && Math.random() < 0.6 ? a.d : opts[(Math.random() * opts.length) | 0]) : (a.d + 2) % 4;
    }
    const target = Math.atan2(DIRS[a.d][0], DIRS[a.d][1]); let df = target - a.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); a.yaw += df * Math.min(1, dt * 7);
  }
  const pos = (a, y0) => { const [dx, dz] = DIRS[a.d]; const t = a.p - 0.5; const by = lastG.tiles[idx(a.x, a.z)].t === 'ponte' ? 1.6 : 0; return [tileX(a.x) + dx * t * T - dz * a.lane, by + y0, tileZ(a.z) + dz * t * T + dx * a.lane]; };
  const Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), YA = new THREE.Vector3(0, 1, 0);
  let night = 0;
  function animate(dt, time) {
    if (!lastG) return;
    for (const m of carBody) m.count = 0; for (const m of carGlass) m.count = 0; wheelM.count = headM.count = tailM.count = 0;
    for (const c of cars) { step(c, dt); const [x, y, z] = pos(c, 0.05); Q.setFromAxisAngle(YA, c.yaw); MX.compose(V.set(x, y, z), Q, S1);
      const b = carBody[c.type]; b.setMatrixAt(b.count, MX); C.set(c.col); b.setColorAt(b.count++, C); carGlass[c.type].setMatrixAt(carGlass[c.type].count++, MX);
      headM.setMatrixAt(headM.count++, MX); tailM.setMatrixAt(tailM.count++, MX); for (const w of wheelOff) wheelM.setMatrixAt(wheelM.count++, MY.multiplyMatrices(MX, w)); }
    torsoM.count = legM.count = pheadM.count = 0;
    for (const p of peds) { step(p, dt); p.ph += dt * p.s * 95; const [x, y, z] = pos(p, 0.18); const bob = Math.abs(Math.sin(p.ph)) * 0.04;
      Q.setFromAxisAngle(YA, p.yaw); MX.compose(V.set(x, y + bob, z), Q, V.clone().set(p.sc, p.sc, p.sc));
      torsoM.setMatrixAt(torsoM.count, MX); C.set(p.sh); torsoM.setColorAt(torsoM.count++, C); pheadM.setMatrixAt(pheadM.count, MX); C.set(p.sk); pheadM.setColorAt(pheadM.count++, C);
      const sw = Math.sin(p.ph) * 0.5; C.set(p.pa);
      MY.multiplyMatrices(MX, hipL).multiply(new THREE.Matrix4().makeRotationX(sw)); legM.setMatrixAt(legM.count, MY); legM.setColorAt(legM.count++, C);
      MY.multiplyMatrices(MX, hipR).multiply(new THREE.Matrix4().makeRotationX(-sw)); legM.setMatrixAt(legM.count, MY); legM.setColorAt(legM.count++, C); }
    const cnt = [0, 0, 0];
    if (chimneys.length) { while (smoke.length < Math.min(300, chimneys.length * 14)) smoke.push({ c: chimneys[(Math.random() * chimneys.length) | 0], t: Math.random() * 6, j: Math.random() });
      smoke.length = Math.min(smoke.length, chimneys.length * 14);
      for (const s of smoke) { s.t += dt; if (s.t > 6) { s.t = 0; s.c = chimneys[(Math.random() * chimneys.length) | 0]; } const k = s.t / 6, big = s.c.big ? 1.4 : 1, set = k < 0.25 ? 0 : k < 0.6 ? 1 : 2;
        const pa = smokeSets[set].geometry.attributes.position; pa.setXYZ(cnt[set]++, s.c.wx + k * 7 + s.j, s.c.wy + 0.5 + k * 11 * big, s.c.wz + k * 3 - s.j); } }
    smokeSets.forEach((p, i) => { p.geometry.setDrawRange(0, cnt[i]); p.geometry.attributes.position.needsUpdate = true; p.material.opacity = 1 - i * 0.22; });
    for (const m of [...carBody, ...carGlass, wheelM, headM, tailM, torsoM, legM, pheadM]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    TX.wn.offset.set(time * 0.01, time * 0.007);
  }

  /* ---------- dia e noite ---------- */
  const DAY = 240;
  const fogDay = new THREE.Color(0xc3d4e4), fogDusk = new THREE.Color(0xe7b48a), fogNight = new THREE.Color(0x0d1626), sunCol = new THREE.Color();
  function lighting(time) {
    const ph = (time / DAY) % 1, a = ph * PI * 2;
    const elev = Math.sin(a) * 62 + 14, az = 110 + ph * 160;
    sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - Math.max(elev, -12)), THREE.MathUtils.degToRad(az));
    su.sunPosition.value.copy(sunDir); if (su.time) su.time.value = time;
    const dayK = THREE.MathUtils.smoothstep(elev, -6, 12), dusk = Math.max(0, 1 - Math.abs(elev - 4) / 14);
    night = 1 - THREE.MathUtils.smoothstep(elev, -4, 8);
    const target = new THREE.Vector3(cam.tx, 0, cam.tz);
    const lightDir = elev > 0 ? sunDir : new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(40), THREE.MathUtils.degToRad(az + 180));
    sun.position.copy(target).addScaledVector(lightDir, 450); sun.target.position.copy(target);
    sunCol.setRGB(1, 0.6 + 0.36 * (1 - dusk), 0.42 + 0.5 * (1 - dusk)); if (elev <= 0) sunCol.setRGB(0.55, 0.65, 1);
    sun.color.copy(sunCol); sun.intensity = elev > 0 ? 0.5 + 3.4 * dayK : 0.25;
    hemi.intensity = 0.2 + 0.45 * dayK; scene.environmentIntensity = 0.08 + 0.34 * dayK;
    renderer.toneMappingExposure = 0.52 + 0.16 * dayK;
    scene.fog.color.copy(fogNight).lerp(fogDay, dayK).lerp(fogDusk, dusk * 0.55);
    for (const m of facadeMats) m.emissiveIntensity = night * 0.6;
    M.lamp.emissiveIntensity = night * 3; M.head.emissiveIntensity = night * 2.5; M.tail.emissiveIntensity = 0.2 + night * 1.5; M.glow.opacity = night * 0.55;
    M.sign.color.setScalar(0.75 + night * 0.35);
    return { night, elev, hour: (ph * 24 + 6) % 24 };
  }

  /* ---------- câmera ---------- */
  const cam = { tx: tileX(14), tz: tileZ(22), dist: 150, yaw: 0.75, pitch: 0.95 };
  function applyCam() {
    cam.dist = Math.max(14, Math.min(560, cam.dist)); const minP = cam.dist < 60 ? 0.12 : 0.24; cam.pitch = Math.max(minP, Math.min(1.42, cam.pitch));
    cam.tx = Math.max(-H, Math.min(H, cam.tx)); cam.tz = Math.max(-H, Math.min(H, cam.tz));
    const cp = Math.cos(cam.pitch);
    camera.position.set(cam.tx + Math.sin(cam.yaw) * cp * cam.dist, Math.max(2, Math.sin(cam.pitch) * cam.dist), cam.tz + Math.cos(cam.yaw) * cp * cam.dist);
    camera.lookAt(cam.tx, cam.dist < 60 ? 3 : 0, cam.tz);
  }
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function pick(cx, cy) {
    const r = canvas.getBoundingClientRect(); v2.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(v2, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return null; const x = Math.floor(hit.x / T + N / 2), z = Math.floor(hit.z / T + N / 2); return inMap(x, z) ? { x, z, wx: hit.x, wz: hit.z } : null;
  }
  const prevM = inst(new THREE.PlaneGeometry(T - 0.6, T - 0.6).rotateX(-PI / 2).translate(0, 0.3, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }), 600, false, true);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.8, depthWrite: false }));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.12, depthWrite: false }));
  ring.position.y = disc.position.y = 0.35; ring.visible = disc.visible = false; scene.add(ring, disc);
  function preview(list) { prevM.count = 0; for (const p of list.slice(0, 600)) { const i = put(prevM, tileX(p.x), 0, tileZ(p.z)); color(prevM, i, p.ok ? '#4ade80' : '#ef4444'); } prevM.instanceMatrix.needsUpdate = true; prevM.instanceColor.needsUpdate = true; }
  function range(x, z, r) { ring.visible = disc.visible = r > 0; if (r > 0) { ring.position.x = disc.position.x = tileX(x); ring.position.z = disc.position.z = tileZ(z); ring.scale.setScalar(r * T); disc.scale.setScalar(r * T); } }

  function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize(); applyCam();
  let fps = 60, slow = 0, lastT = performance.now();
  function render(dt, time) {
    const L = lighting(time); animate(dt, time); applyCam(); renderer.render(scene, camera);
    // se o celular estiver sofrendo, diminui a qualidade sozinho
    const now = performance.now(), real = (now - lastT) / 1000; lastT = now;
    fps = fps * 0.95 + (1 / Math.max(real, 0.001)) * 0.05; if (fps < 26 && ++slow > 150 && renderer.getPixelRatio() > 1) { renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() - 0.25)); resize(); slow = 0; }
    return L;
  }
  function setQuality(q) { const low = q === 'baixa'; farM.visible = !low; for (const m of [...crownMs, pineM, trunkM, trunkPM]) m.castShadow = !low; renderer.setPixelRatio(low ? 1 : Math.min(devicePixelRatio, mobile ? 1.5 : 2)); resize(); }
  globalThis.__dl = { scene, renderer, M, THREE, ground, sky, camera };
  return { rebuild, render, pick, preview, range, cam, applyCam, spawnTraffic, tileX, tileZ, renderer, setQuality };
}
