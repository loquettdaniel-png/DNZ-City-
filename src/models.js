// Modelos 3D: prédios, casas, árvores, carros e pessoas (feitos com formas + detalhes)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const ss = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PI = Math.PI;

// deixa toda geometria com os mesmos "dados" (posição, normal, uv, cor) para poder juntar
export function prep(g) {
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
// pinta a geometria e escurece perto do chão (sombra de contato, deixa mais real)
export function paint(g, hex = '#ffffff', ao = true, base = 0) {
  g = prep(g); const c = new THREE.Color(hex), p = g.attributes.position, col = g.attributes.color;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = ao ? (0.58 + 0.42 * ss(y, base, base + 3.2)) * (0.93 + 0.07 * Math.min(1, Math.max(0, y - base) / 25)) : 1; col.setXYZ(i, c.r * k, c.g * k, c.b * k); }
  return g;
}
export const MG = (...gs) => mergeGeometries(gs.flat().map(prep), false);
export const rb = (w, h, d, r = 0.2) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01)).translate(0, h / 2, 0);
export const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
export const cyl = (rt, rbm, h, s = 12, open = false) => new THREE.CylinderGeometry(rt, rbm, h, s, 1, open).translate(0, h / 2, 0);
export const at = (g, x = 0, y = 0, z = 0, ry = 0) => { if (ry) g.rotateY(ry); return g.translate(x, y, z); };
// telhado de duas águas (cumeeira no eixo z)
export function gable(w, d, h, over = 0.35) { const s = new THREE.Shape(); s.moveTo(-w / 2 - over, -0.12); s.lineTo(w / 2 + over, -0.12); s.lineTo(0, h); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: d + over * 2, bevelEnabled: false }).translate(0, 0, -d / 2 - over); }
// a geometria de um muro em volta do terreno, com portão
function muro(hgt = 1.6, gate = [2.1, 4.5], col = '#e6dfd2') {
  const L = 4.72, t = 0.16;
  return [paint(at(bx(t, hgt, L * 2), -L, 0, 0), col), paint(at(bx(t, hgt, L * 2), L, 0, 0), col), paint(at(bx(L * 2, hgt, t), 0, 0, -L), col),
    paint(at(bx(gate[0] + L, hgt, t), (-L + gate[0]) / 2, 0, L), col), paint(at(bx(gate[1] - gate[0], hgt - 0.15, 0.06), (gate[0] + gate[1]) / 2, 0, L), '#3a3e43')];
}
function bush(x, z, s = 0.7, col = '#ffffff') { let g = new THREE.IcosahedronGeometry(s, 1); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (Math.random() - 0.5) * 0.25; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k); } g.computeVertexNormals();
  g.translate(x, s * 0.6, z); return paint(g, col, true); }
const parapet = (w, d, y, h = 0.7, col = '#cfc9bd') => [paint(at(bx(w, h, 0.2), 0, y, d / 2 - 0.1), col, false), paint(at(bx(w, h, 0.2), 0, y, -d / 2 + 0.1), col, false), paint(at(bx(0.2, h, d), w / 2 - 0.1, y, 0), col, false), paint(at(bx(0.2, h, d), -w / 2 + 0.1, y, 0), col, false)];
const tank = (x, y, z, s = 2.6) => [paint(at(bx(s, s * 0.72, s), x, y + 0.5, z), '#d9d5cc', false), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(at(bx(0.18, 0.5, 0.18), x + a * s * 0.4, y, z + b * s * 0.4), '#8d8980', false))];
const acUnits = (pts, y) => pts.map(([x, z]) => paint(at(bx(1.1, 0.75, 1.1), x, y, z), '#bfc4c8', false));

/* ---------- arquétipos: cada nível de zona tem variações ----------
   cada parte: { g: geometria, m: material (texto), tint: cores possíveis } */
export function archetypes() {
  const A = {};
  const balc = (x, y, z, w = 2.6, dep = 1.15, rot = 0, col = '#e9e6df') => { const g = [paint(at(bx(w, 0.16, dep), 0, y, dep / 2), col, false), paint(at(bx(w, 1.0, 0.07), 0, y + 0.16, dep - 0.04), '#c7d3da', false), paint(at(bx(0.07, 1.0, dep), w / 2, y + 0.16, dep / 2), '#c7d3da', false), paint(at(bx(0.07, 1.0, dep), -w / 2, y + 0.16, dep / 2), '#c7d3da', false)]; return g.map(q => at(q, 0, 0, 0, rot).translate(x, 0, z)); };
  const roofTints = ['#ffffff', '#e8ddd6', '#c4bdb8', '#d9b49a', '#9fa3a6'];
  const yard = () => [bush(-3.8, 3.7, 0.8), bush(-2.5, 3.9, 0.6), bush(-3.9, -3.7, 0.9), bush(2.2, -3.9, 0.7), bush(-0.8, -3.9, 0.6)];
  A.R1 = [
    { fp: [7.4, 6.6, -0.7, -0.9], tree: [-3.4, -3.2], parts: [
      { g: paint(at(rb(6.4, 3.0, 5.6, 0.08), -0.7, 0, -0.9)), m: 'F:casa' },
      { g: paint(at(gable(6.4, 5.6, 1.7), -0.7, 3.0, -0.9), '#ffffff', false), m: 'gable', tint: roofTints },
      { g: MG(paint(at(bx(0.55, 1.6, 0.55), 0.6, 3.4, -2.6), '#d3cabb', false), paint(at(bx(2.6, 0.14, 4.4), 3.4, 2.5, 0.6), '#ece6db', false), paint(at(bx(0.16, 2.5, 0.16), 4.5, 0, 2.6)), paint(at(bx(0.16, 2.5, 0.16), 4.5, 0, -1.4)),
          muro(1.6, [2.1, 4.6]), paint(at(bx(2.5, 0.04, 4.2), 3.4, 0.04, 2.5), '#bdb7ad', false), paint(at(bx(1.1, 0.04, 2.7), -0.7, 0.04, 3.3), '#c9c2b5', false)), m: 'plain' },
      { g: MG(yard()), m: 'leafV' }] },
    { fp: [7.0, 6.4, -0.8, -1.0], tree: [3.4, -3.4], parts: [
      { g: paint(at(rb(6.0, 5.8, 5.4, 0.08), -0.8, 0, -1.0)), m: 'F:sobrado' },
      { g: paint(at(gable(5.4, 6.0, 1.6).rotateY(PI / 2), -0.8, 5.8, -1.0), '#ffffff', false), m: 'gable', tint: roofTints },
      { g: MG(balc(-0.8, 2.85, 1.7, 3.0, 1.1), paint(at(bx(2.4, 0.14, 4.2), 3.5, 2.6, 0.4), '#ece6db', false), paint(at(bx(0.16, 2.6, 0.16), 4.5, 0, 2.4)), paint(at(bx(0.16, 2.6, 0.16), 4.5, 0, -1.6)),
          muro(1.7, [2.2, 4.6], '#efe9dc'), paint(at(bx(2.4, 0.04, 4.2), 3.5, 0.04, 2.5), '#bdb7ad', false)), m: 'plain' },
      { g: MG(yard()), m: 'leafV' }] },
    { fp: [6.0, 5.8, -1.0, -1.3], tree: [-3.6, 3.0], parts: [
      { g: paint(at(rb(5.6, 3.2, 5.4, 0.05), -1.2, 0, -1.4)), m: 'F:moderna' },
      { g: paint(at(rb(4.6, 3.0, 4.6, 0.05), -0.6, 3.2, -0.9), '#ffffff', true, 0), m: 'F:moderna' },
      { g: MG(paint(at(bx(1.8, 3.0, 0.12), 1.0, 3.2, 1.45), '#8a5a36', false), paint(at(bx(3.2, 0.1, 4.2), 3.2, 0.02, -2.5), '#ece9e2', false), paint(at(bx(1.5, 0.04, 2.5), -1.0, 0.04, 2.9), '#d6d0c4', false),
          muro(1.2, [1.0, 2.6], '#f4f2ee'), parapet(5.6, 5.4, 3.2, 0.35, '#f2f0ea').map(g => g.translate(-1.2, 0, -1.4)), parapet(4.6, 4.6, 6.2, 0.35, '#f2f0ea').map(g => g.translate(-0.6, 0, -0.9))), m: 'plain' },
      { g: paint(at(bx(2.6, 0.06, 3.6), 3.2, 0.06, -2.5), '#ffffff', false), m: 'pool' },
      { g: MG(bush(3.6, 2.6, 0.7), bush(2.2, 3.6, 0.6), bush(-4, -4, 0.7)), m: 'leafV' }] }
  ];
  A.R2 = [
    { fp: [8.4, 7.8, 0, -0.6], parts: [
      { g: paint(at(rb(8, 15, 7.4, 0.12), 0, 0, -0.6)), m: 'F:apto' },
      { g: MG([1, 2, 3, 4].map(f => [balc(-2.2, f * 3, 3.1, 2.6, 1.1), balc(2.2, f * 3, 3.1, 2.6, 1.1)]).flat(2), parapet(8, 7.4, 15, 0.6).map(g => g.translate(0, 0, -0.6)), tank(1.8, 15, -2.0, 1.9), paint(at(bx(2.2, 2.4, 2.2), -1.8, 15, -1.5), '#cfc9be', false),
          paint(at(bx(3.2, 0.2, 1.6), 0, 3.0, 3.9), '#4a4d52', false), muro(1.1, [-1.6, 1.6], '#d8d2c6')), m: 'plain' },
      { g: MG(bush(-3.6, 4.0, 0.6), bush(-2.6, 4.1, 0.55), bush(3.2, 4.0, 0.6), bush(-3.9, -4.0, 0.8), bush(3.9, -3.9, 0.8)), m: 'leafV' }] },
    { fp: [8, 8, 0, -0.5], parts: [
      { g: paint(at(rb(7.6, 12, 7.6, 0.12), 0, 0, -0.5)), m: 'F:apto2' },
      { g: MG([1, 2, 3].map(f => balc(1.8, f * 3, 3.3, 3.2, 1.2, 0, '#e3ddd0')).flat(), parapet(7.6, 7.6, 12, 0.6, '#b3a58f').map(g => g.translate(0, 0, -0.5)), tank(-1.5, 12, -1.8, 1.8), muro(1.2, [-1.4, 1.4], '#cdbfa8')), m: 'plain' },
      { g: MG(bush(-3.7, 4.0, 0.7), bush(3.7, 4.1, 0.6), bush(-3.9, -3.9, 0.9)), m: 'leafV' }] }
  ];
  A.R3 = [
    { fp: [9.6, 9.6, 0, 0], sy: true, parts: [
      { g: paint(at(rb(9.2, 4.2, 9.2, 0.12), 0, 0, 0)), m: 'F:lobbyR' },
      { g: paint(at(rb(7.4, 30, 7.4, 0.18), 0, 4.2, 0), '#ffffff', true, 4.2), m: 'F:torre' },
      { g: MG(Array.from({ length: 10 }, (_, f) => [balc(-2.0, 4.2 + f * 3, 3.7, 2.3, 0.95), balc(2.0, 4.2 + f * 3, 3.7, 2.3, 0.95)]).flat(2), paint(at(bx(7.8, 0.6, 7.8), 0, 34.2, 0), '#cfc9be', false), tank(0, 34.8, 0, 2.4),
          paint(at(cyl(0.07, 0.09, 6, 6), 2.6, 34.8, 2.6), '#9aa0a6', false), paint(at(bx(9.4, 0.25, 2), 0, 4.2, 4.7), '#3b3f44', false)), m: 'plain' }] },
    { fp: [7.4, 7.4, 0, 0], sy: true, parts: [
      { g: paint(at(rb(6.8, 40, 6.8, 0.25), 0, 0, 0)), m: 'F:torre2' },
      { g: MG(Array.from({ length: 12 }, (_, f) => [balc(2.0, 3.3 + f * 3.05, 3.4, 2.4, 1.0), balc(3.4, 3.3 + f * 3.05, 2.0, 2.4, 1.0, PI / 2)]).flat(2),
          paint(at(rb(5, 3.2, 5, 0.2), 0, 40, 0), '#d7d1c6', false), tank(0, 43.2, 0, 2.0), paint(at(cyl(0.07, 0.09, 7, 6), -1.8, 43.2, 1.8), '#9aa0a6', false), muro(1.0, [-1.6, 1.6], '#d6d0c4')), m: 'plain' },
      { g: MG(bush(-3.9, 3.9, 0.8), bush(3.9, -3.9, 0.8), bush(-3.9, -3.9, 0.7)), m: 'leafV' }] }
  ];
  A.C1 = [
    { fp: [8.8, 7.4, 0, -0.9], parts: [
      { g: paint(at(rb(8.6, 6.6, 7.2, 0.08), 0, 0, -0.9)), m: 'F:loja' },
      { g: paint(at(bx(8.8, 0.08, 1.8).rotateX(0.25), 0, 3.15, 3.55), '#ffffff', false), m: 'plain', tint: ['#c0392b', '#1f6fb2', '#1e8449', '#d68910', '#7d3c98', '#e3e3e3'] },
      { g: paint(at(bx(5.2, 1.1, 0.2), 0, 6.75, 2.5), '#ffffff', false), m: 'sign', tint: ['#e74c3c', '#2e86de', '#27ae60', '#f39c12', '#8e44ad', '#16a085'] },
      { g: MG(parapet(8.6, 7.2, 6.6, 0.5, '#d8d0c2').map(g => g.translate(0, 0, -0.9)), acUnits([[-2.5, -2.5], [-0.8, -2.6], [2.4, -1.6]], 6.6), paint(at(bx(8.6, 0.04, 2), 0, 0.04, 3.8), '#c7c1b6', false)), m: 'plain' }] },
    { fp: [9, 8.4, 0, -0.4], parts: [
      { g: paint(at(rb(8.8, 4.8, 8.2, 0.08), 0, 0, -0.4)), m: 'F:mercado' },
      { g: paint(at(bx(6.4, 1.4, 0.25), 0, 4.8, 3.5), '#ffffff', false), m: 'sign', tint: ['#e74c3c', '#f1c40f', '#2e86de', '#27ae60'] },
      { g: MG(paint(at(bx(8.8, 0.22, 2.0), 0, 3.3, 4.1), '#ececec', false), parapet(8.8, 8.2, 4.8, 0.45, '#d9d4ca').map(g => g.translate(0, 0, -0.4)), acUnits([[-3, -3], [-1.4, -3], [2.8, -2.4], [1.2, -2.4]], 4.8)), m: 'plain' }] }
  ];
  A.C2 = [
    { fp: [9, 9, 0, 0], parts: [
      { g: paint(at(rb(8.6, 4.4, 8.6, 0.12), 0, 0, 0)), m: 'F:lobbyC' },
      { g: paint(at(rb(8, 18, 8, 0.12), 0, 4.4, 0), '#ffffff', true, 4.4), m: 'F:escrit' },
      { g: MG(paint(at(rb(5.6, 3, 5.6, 0.15), 0, 22.4, 0), '#8e979f', false), acUnits([[-3, 3], [3, 3], [-3, -3]], 22.4), paint(at(bx(8.8, 0.3, 1.6), 0, 4.1, 4.6), '#2b2f33', false)), m: 'metal' }] },
    { fp: [8.6, 8.6, 0, 0], parts: [
      { g: paint(at(rb(8, 24, 8, 0.2), 0, 0, 0)), m: 'F:escrit2' },
      { g: MG(paint(at(rb(8.2, 1.2, 8.2, 0.1), 0, 24, 0), '#2b3a44', false), paint(at(cyl(2.4, 2.4, 0.2, 24), 0, 25.2, 0), '#4a5560', false), paint(at(bx(8.6, 0.3, 1.8), 0, 3.6, 4.7), '#2b2f33', false)), m: 'metal' }] }
  ];
  A.C3 = [
    { fp: [9.8, 9.8, 0, 0], sy: true, parts: [
      { g: paint(at(rb(9.4, 6, 9.4, 0.15), 0, 0, 0)), m: 'F:lobbyC' },
      { g: paint(at(rb(7.6, 38, 7.6, 0.35), 0, 6, 0), '#ffffff', true, 6), m: 'F:torreC' },
      { g: paint(at(rb(5.8, 10, 5.8, 0.35), 0, 44, 0), '#ffffff', false), m: 'F:torreCs' },
      { g: MG(paint(at(cyl(0.12, 0.35, 11, 8), 0, 54, 0), '#c5cbd0', false), paint(at(bx(7.8, 0.4, 7.8), 0, 43.7, 0), '#2d3a46', false)), m: 'metal' }] },
    { fp: [9.8, 9.8, 0, 0], sy: true, parts: [
      { g: paint(at(rb(9.4, 5, 9.4, 0.15), 0, 0, 0)), m: 'F:lobbyC' },
      { g: paint(at(cyl(4.0, 4.25, 46, 32), 0, 5, 0), '#ffffff', true, 5), m: 'FC:torreCil' },
      { g: MG(paint(at(cyl(4.15, 4.15, 1.4, 32), 0, 51, 0), '#3a4652', false), paint(at(cyl(2.2, 3.2, 2.2, 24), 0, 52.4, 0), '#56626e', false), paint(at(cyl(0.1, 0.25, 9, 8), 0, 54.6, 0), '#c5cbd0', false)), m: 'metal' }] }
  ];
  const halfRoof = (len, wid, hgt, y) => new THREE.CylinderGeometry(wid / 2, wid / 2, len, 18, 1, false, 0, PI).rotateZ(PI / 2).scale(1, hgt / (wid / 2), 1).translate(0, y, 0);
  const truck = (x, z, rot = 0, col = '#2e5f9e') => [paint(at(bx(5.2, 2.8, 2.3), -1.2, 0.55, 0), '#f1f1f1', false), paint(at(bx(1.9, 2.3, 2.3), 2.5, 0.45, 0), col, false), ...[[-3, 1], [-3, -1], [0.5, 1], [0.5, -1], [2.6, 1], [2.6, -1]].map(([a, b]) => paint(at(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 10).rotateX(PI / 2).translate(0, 0.45, 0), a, 0, b * 1.0), '#1d1d1d', false))].map(g => at(g, 0, 0, 0, rot).translate(x, 0, z));
  const saw = (w, d) => { const s = new THREE.Shape(); const n = 4, st = d / n; s.moveTo(-d / 2, 0); for (let i = 0; i < n; i++) { s.lineTo(-d / 2 + i * st, 1.9); s.lineTo(-d / 2 + (i + 1) * st, 0.15); } s.lineTo(d / 2, 0); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(PI / 2); };
  A.I1 = [
    { fp: [9.4, 9, 0, -0.2], parts: [
      { g: paint(at(rb(9.2, 6, 8.6, 0.06), 0, 0, -0.4)), m: 'F:galpao' },
      { g: paint(halfRoof(9.3, 8.6, 1.5, 6).translate(0, 0, -0.4), '#ffffff', false), m: 'metalRoofArr' },
      { g: MG(truck(-0.6, 3.7, 0), paint(at(bx(9.2, 0.25, 1.4), 0, 3.6, 4.2), '#6b7278', false)), m: 'plain' }] },
    { fp: [9, 8.6, -0.8, -0.2], chim: [], parts: [
      { g: paint(at(rb(6.4, 5.6, 8.4, 0.06), -1.4, 0, -0.2)), m: 'F:galpao2' },
      { g: MG(...[[3.2, -2.6], [3.2, 0.8]].map(([x, z]) => [paint(at(cyl(1.35, 1.35, 9, 16), x, 0, z), '#d7dce0'), paint(at(new THREE.ConeGeometry(1.4, 1.2, 16).translate(0, 0.6, 0), x, 9, z), '#c9ced3', false)]).flat(), paint(at(bx(0.4, 0.4, 3.4), 3.2, 8.2, -0.9), '#9aa0a6', false), parapet(6.4, 8.4, 5.6, 0.5, '#a9b0b6').map(g => g.translate(-1.4, 0, -0.2))), m: 'metal' }] }
  ];
  A.I2 = [
    { fp: [9.4, 8.6, 0, -0.4], chim: [[3.2, 14, -3.4]], parts: [
      { g: paint(at(rb(9.2, 6.5, 8.2, 0.05), 0, 0, -0.4)), m: 'F:fabrica' },
      { g: paint(saw(9.2, 8.2).translate(0, 6.5, -0.4), '#ffffff', false), m: 'metalRoof' },
      { g: MG(paint(at(cyl(0.6, 0.85, 14, 14), 3.2, 0, -3.4), '#8a4b35'), paint(at(cyl(0.66, 0.66, 1.2, 14), 3.2, 12, -3.4), '#c0392b', false), truck(-1.5, 3.9, 0, '#c0392b')), m: 'plain' }] },
    { fp: [9.4, 9, -0.8, -0.2], chim: [[-3.5, 15, -3.6]], parts: [
      { g: paint(at(rb(6.4, 7.5, 8.6, 0.05), -1.4, 0, -0.2)), m: 'F:fabrica2' },
      { g: MG(...[[3.4, -2.4], [3.4, 1.6]].map(([x, z]) => [paint(at(cyl(1.5, 1.5, 5, 18), x, 0, z), '#eef0f2'), paint(at(new THREE.SphereGeometry(1.5, 18, 8, 0, PI * 2, 0, PI / 2), x, 5, z), '#e3e6e9', false)]).flat(),
          paint(at(new THREE.CylinderGeometry(0.25, 0.25, 4).rotateX(PI / 2), 3.4, 3.8, -0.4), '#8d949a', false), paint(at(cyl(0.7, 0.95, 15, 14), -3.5, 0, -3.6), '#b3aca2'), parapet(6.4, 8.6, 7.5, 0.5, '#9d978d').map(g => g.translate(-1.4, 0, -0.2))), m: 'metal' }] }
  ];
  A.I3 = [
    { fp: [9.8, 9.6, 0, 0], chim: [[-3, 20, -3.6], [3, 20, -3.6]], parts: [
      { g: paint(at(rb(9.4, 10, 6.6, 0.05), 0, 0, -1.4)), m: 'F:fabrica2' },
      { g: MG(...[-3, 3].map(x => [paint(at(cyl(0.75, 1.1, 20, 16), x, 0, -3.6), '#cfc9bf'), paint(at(cyl(0.82, 0.82, 1.4, 16), x, 17, -3.6), '#c0392b', false), paint(at(cyl(0.84, 0.84, 1.0, 16), x, 14.5, -3.6), '#c0392b', false)]).flat(),
          ...[[-2.6, 3.5], [1.4, 3.5]].map(([x, z]) => [paint(at(cyl(1.7, 1.7, 4.2, 20), x, 0, z), '#eceff1'), paint(at(new THREE.SphereGeometry(1.7, 20, 8, 0, PI * 2, 0, PI / 2), x, 4.2, z), '#e1e5e8', false)]).flat(),
          paint(at(new THREE.CylinderGeometry(0.3, 0.3, 9).rotateZ(PI / 2), 0, 3.2, 1.6), '#8d949a', false), paint(at(new THREE.CylinderGeometry(0.3, 0.3, 3).rotateX(PI / 2), -2.6, 3.2, 2.6), '#8d949a', false),
          paint(at(new THREE.CylinderGeometry(0.3, 0.3, 3).rotateX(PI / 2), 1.4, 3.2, 2.6), '#8d949a', false), parapet(9.4, 6.6, 10, 0.6, '#9d978d').map(g => g.translate(0, 0, -1.4))), m: 'metal' }] }
  ];
  return A;
}

/* ---------- árvores ---------- */
function blobGeo(r, det, sq = 1, jit = 0.22) {
  let g = new THREE.IcosahedronGeometry(r, det); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + (Math.sin(x * 3.1 + z * 1.7) * 0.5 + Math.sin(y * 4.3 + x * 2.2) * 0.5) * jit + (Math.random() - 0.5) * jit * 0.6; p.setXYZ(i, x * k, y * k * sq, z * k); }
  g.computeVertexNormals(); return g;
}
function shadeLeaves(g, y0, y1) { g = prep(g); const p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const k = (0.5 + 0.5 * ss(p.getY(i), y0, y1)) * (0.9 + Math.random() * 0.18); c.setXYZ(i, k, k, k); } return g; }
export function treeGeos() {
  const broad = (n, h) => { const parts = []; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, rr = i === 0 ? 0 : 1.1; parts.push(prep(blobGeo(1.25 + Math.random() * 0.5, 1, 0.85).translate(Math.cos(a) * rr, h + (i === 0 ? 0.9 : Math.random() * 0.6), Math.sin(a) * rr))); } return shadeLeaves(MG(parts), h - 1.2, h + 2.2); };
  const pine = () => { const parts = []; for (let i = 0; i < 4; i++) { let g = new THREE.ConeGeometry(1.8 - i * 0.38, 2.4, 9, 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const m = 1 + (Math.random() - 0.5) * 0.18; p.setXYZ(k, p.getX(k) * m, p.getY(k), p.getZ(k) * m); } g.computeVertexNormals(); parts.push(prep(g.translate(0, 2.6 + i * 1.25, 0))); } return shadeLeaves(MG(parts), 1.6, 7.5); };
  const trunk = (h, br = true) => MG(paint(cyl(0.14, 0.27, h + 1, 7), '#5b4030', true), ...(br ? [paint(new THREE.CylinderGeometry(0.05, 0.1, 1.4, 5).translate(0, 0.7, 0).rotateZ(0.8).translate(0, h * 0.7, 0), '#5b4030', false), paint(new THREE.CylinderGeometry(0.05, 0.1, 1.3, 5).translate(0, 0.65, 0).rotateZ(-0.7).rotateY(1.4).translate(0, h * 0.75, 0), '#5b4030', false)] : []));
  const far = () => { const c = shadeLeaves(MG(prep(blobGeo(2.2, 0, 1.2, 0.25).translate(0, 4.2, 0)), prep(blobGeo(1.6, 0, 1, 0.25).translate(0.9, 5.4, 0.4))), 2, 7); const t = paint(cyl(0.2, 0.35, 2.6, 4, true), '#4a3426', false); return MG(c, t); };
  return { crowns: [broad(5, 3.4), broad(4, 3.0)], pine: pine(), trunk: trunk(2.6), trunkPine: trunk(1.4, false), far: far() };
}

/* ---------- carros ---------- */
export function carGeos() {
  const body = (P, glassP, width = 1.62) => {
    const s = new THREE.Shape(); s.moveTo(P[0][0], P[0][1]); for (const [x, y] of P.slice(1)) s.lineTo(x, y); s.closePath();
    const b = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.09, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, -width / 2).rotateY(-PI / 2);
    const gs = new THREE.Shape(); gs.moveTo(glassP[0][0], glassP[0][1]); for (const [x, y] of glassP.slice(1)) gs.lineTo(x, y); gs.closePath();
    const gl = new THREE.ExtrudeGeometry(gs, { depth: width + 0.22, bevelEnabled: false }).translate(0, 0, -(width + 0.22) / 2).rotateY(-PI / 2);
    return { body: prep(b), glass: prep(gl) };
  };
  const sedan = body([[-2.2, 0.32], [-2.3, 0.72], [-2.15, 0.95], [-1.4, 1.0], [-0.9, 1.44], [0.45, 1.46], [1.1, 1.0], [2.1, 0.86], [2.3, 0.6], [2.22, 0.32]], [[-1.42, 1.04], [-0.93, 1.5], [0.48, 1.52], [1.16, 1.04]]);
  const suv = body([[-2.15, 0.4], [-2.25, 0.9], [-2.2, 1.62], [-1.95, 1.76], [0.75, 1.76], [1.35, 1.12], [2.1, 1.0], [2.28, 0.72], [2.2, 0.4]], [[-2.24, 1.08], [-2.0, 1.8], [0.78, 1.8], [1.42, 1.12]], 1.72);
  const wheel = MG(paint(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 14).rotateZ(PI / 2), '#1a1a1a', false), paint(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 10).rotateZ(PI / 2), '#a8adb2', false));
  const head = MG(paint(new THREE.BoxGeometry(0.42, 0.14, 0.06).translate(0.58, 0.78, 2.33), '#fff', false), paint(new THREE.BoxGeometry(0.42, 0.14, 0.06).translate(-0.58, 0.78, 2.33), '#fff', false));
  const tail = MG(paint(new THREE.BoxGeometry(0.38, 0.14, 0.06).translate(0.62, 0.86, -2.36), '#fff', false), paint(new THREE.BoxGeometry(0.38, 0.14, 0.06).translate(-0.62, 0.86, -2.36), '#fff', false));
  const wheelPos = [[0.86, 0.34, 1.38], [-0.86, 0.34, 1.38], [0.86, 0.34, -1.4], [-0.86, 0.34, -1.4]];
  return { types: [sedan, suv], wheel, head, tail, wheelPos };
}

/* ---------- pessoas ---------- */
export function personGeos() {
  const torso = MG(prep(new THREE.CapsuleGeometry(0.19, 0.42, 3, 8).scale(1, 1, 0.72).translate(0, 1.12, 0)), prep(new THREE.CapsuleGeometry(0.06, 0.5, 2, 5).rotateZ(0.12).translate(0.25, 1.05, 0)), prep(new THREE.CapsuleGeometry(0.06, 0.5, 2, 5).rotateZ(-0.12).translate(-0.25, 1.05, 0)));
  const leg = prep(new THREE.CapsuleGeometry(0.075, 0.68, 2, 6).translate(0, -0.42, 0));
  const head = prep(new THREE.SphereGeometry(0.135, 12, 9).scale(1, 1.12, 1).translate(0, 1.58, 0));
  { const p = head.attributes.position, c = head.attributes.color; for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.6 || (p.getY(i) > 1.5 && p.getZ(i) < -0.05)) c.setXYZ(i, 0.12, 0.08, 0.06); }
  return { torso, leg, head };
}
