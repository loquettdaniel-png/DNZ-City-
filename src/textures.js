// Texturas desenhadas na hora (fachadas, telhas, asfalto, grama...). Nada para baixar.
import * as THREE from 'three';

export const rnd = (a, b) => a + Math.random() * (b - a);
export function shade(hex, amt) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, amt); return '#' + c.getHexString(); }

export function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t;
}
export function noise(g, w, h, base, cols, n, s = 2) {
  if (base) { g.fillStyle = base; g.fillRect(0, 0, w, h); }
  for (let i = 0; i < n; i++) { g.fillStyle = cols[(Math.random() * cols.length) | 0]; g.globalAlpha = Math.random() * 0.5 + 0.2; const sz = s * Math.random() + 0.6; g.fillRect(Math.random() * w, Math.random() * h, sz, sz); }
  g.globalAlpha = 1;
}
function blobs(g, w, h, cols, n, r0, r1, a = 0.25) {
  for (let i = 0; i < n; i++) { const x = Math.random() * w, y = Math.random() * h, r = rnd(r0, r1); const gr = g.createRadialGradient(x, y, 0, x, y, r); const c = cols[(Math.random() * cols.length) | 0]; gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = a; g.fillStyle = gr; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.save(); g.translate(dx, dy); g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); } }
  g.globalAlpha = 1;
}

/* ---------- chão ---------- */
export const grassTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#5b8a3a'; g.fillRect(0, 0, w, h);
  blobs(g, w, h, ['#6f9a45', '#4d7a30', '#7ea653', '#587f34', '#8b9c52'], 60, 40, 120, 0.35);
  for (let i = 0; i < 9000; i++) { const x = Math.random() * w, y = Math.random() * h; g.strokeStyle = ['#3f6a27', '#6c9a43', '#86b05a', '#4f7c31', '#9bb768'][(Math.random() * 5) | 0]; g.globalAlpha = rnd(0.25, 0.7); g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-1.5, 1.5), y - rnd(2, 5)); g.stroke(); }
  g.globalAlpha = 1;
}, { repeat: true });
export const asphaltTex = () => canvasTex(256, 256, (g, w, h) => {
  noise(g, w, h, '#3d3f43', ['#2f3134', '#4b4d52', '#57595e', '#36383b'], 9000, 1.6);
  blobs(g, w, h, ['#2c2e31', '#4a4c50'], 14, 15, 50, 0.3);
  // marcas de pneu nas faixas
  for (const x of [w * 0.3, w * 0.7]) { const gr = g.createLinearGradient(x - 22, 0, x + 22, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - 22, 0, 44, h); }
  g.strokeStyle = 'rgba(20,20,22,0.55)'; g.lineWidth = 1; for (let i = 0; i < 5; i++) { g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rnd(-12, 12); y += rnd(-12, 12); g.lineTo(x, y); } g.stroke(); }
  g.fillStyle = '#2a2b2d'; g.beginPath(); g.arc(w * 0.82, h * 0.2, 7, 0, 7); g.fill(); g.strokeStyle = '#555'; g.stroke();
}, { repeat: true });
export const paverTex = () => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#9d988f'; g.fillRect(0, 0, w, h);
  for (let y = 0, k = 0; y < h; y += 16, k++) for (let x = (k % 2) * 8; x < w + 8; x += 16) { g.fillStyle = shade('#c9c3b8', rnd(-0.06, 0.04)); g.fillRect(x - 8 + 1, y + 1, 14, 14); }
  noise(g, w, h, null, ['#00000018', '#ffffff14'], 1500, 1.5);
}, { repeat: true });
export const concreteTex = () => canvasTex(256, 256, (g, w, h) => {
  noise(g, w, h, '#b9b5ad', ['#a9a59d', '#c8c4bc', '#9f9b93'], 7000, 1.6); blobs(g, w, h, ['#8f8b84', '#d0ccc4'], 10, 20, 60, 0.25);
  g.strokeStyle = 'rgba(60,58,55,0.45)'; g.lineWidth = 1; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); }
}, { repeat: true });
export const tileRoofTex = () => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#8f3f28'; g.fillRect(0, 0, w, h);
  // telhas coloniais: canais descendo o telhado
  for (let cy = 0; cy < h; cy += 16) for (let cx = 0; cx < w; cx += 32) {
    const o = ((cy / 16) % 2) * 0; const base = shade('#b9583a', rnd(-0.07, 0.05));
    const gr = g.createLinearGradient(0, cy, 0, cy + 16); gr.addColorStop(0, '#6e2c1a'); gr.addColorStop(0.45, base); gr.addColorStop(0.6, shade(base, 0.08)); gr.addColorStop(1, '#5e2414');
    g.fillStyle = gr; g.fillRect(cx + o, cy, 31, 16); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(cx + 29 + o, cy, 3, 16);
  }
  noise(g, w, h, null, ['#00000020', '#ffffff10', '#3a5a2a18'], 700, 2);
}, { repeat: true });
export const metalRoofTex = () => canvasTex(64, 64, (g, w, h) => { for (let y = 0; y < h; y += 8) { const gr = g.createLinearGradient(0, y, 0, y + 8); gr.addColorStop(0, '#9aa1a8'); gr.addColorStop(0.5, '#cfd5da'); gr.addColorStop(1, '#868d94'); g.fillStyle = gr; g.fillRect(0, y, w, 8); } noise(g, w, h, null, ['#00000014', '#8a5a3a14'], 300, 2); }, { repeat: true });
export const gravelTex = () => canvasTex(128, 128, (g, w, h) => { noise(g, w, h, '#77746e', ['#5f5c57', '#8a8780', '#6c6964', '#99958e'], 5000, 1.6); }, { repeat: true });
export const shadowTex = () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.filter = 'blur(12px)'; g.fillStyle = '#fff'; g.fillRect(24, 24, w - 48, h - 48); }, { linear: true });
export const glowTex = () => canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(0.4, 'rgba(255,190,110,0.45)'); gr.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, {});
export const waterNormal = () => canvasTex(256, 256, (g, w, h) => { const d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.sin(x * 0.098 + Math.sin(y * 0.073) * 2) + Math.sin(y * 0.147 + x * 0.049) * 0.7 + Math.sin((x + y) * 0.21) * 0.3; const b = Math.cos(y * 0.11 + Math.sin(x * 0.06) * 2) * 0.8; const i = (y * w + x) * 4; d.data[i] = 128 + a * 26; d.data[i + 1] = 128 + b * 26; d.data[i + 2] = 255; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }, { repeat: true, linear: true });

/* ---------- fachadas ----------
   style: win (janelas), big (janelões), band (faixas de vidro), curtain (prédio todo de vidro), factory, dock
   ground: none, shop (vitrine), lobby (portaria), door (porta de casa) */
export function facade(o) {
  const { w = 256, h = 256, cols = 3, rows = 2, wall = '#d8d2c6', glass = '#56748f', frame = '#f2efe8', style = 'win', ground = 'none', brick = false, lit = 0.4, sign } = o;
  const cw = w / cols, rh = h / rows; const L = []; const signCol = sign || ['#c0392b', '#1f6fb2', '#1e8449', '#d68910', '#6c3483'][(Math.random() * 5) | 0];
  const map = canvasTex(w, h, g => {
    g.fillStyle = wall; g.fillRect(0, 0, w, h);
    if (brick) for (let y = 0, k = 0; y < h; y += 5, k++) for (let x = (k % 2) * 5 - 5; x < w; x += 10) { g.fillStyle = shade(wall, rnd(-0.07, 0.05)); g.fillRect(x, y, 9, 4); }
    noise(g, w, h, null, ['#0000000f', '#ffffff12'], (w * h) / 30, 1.8);
    const dirt = g.createLinearGradient(0, 0, 0, h); dirt.addColorStop(0, 'rgba(255,255,255,0.05)'); dirt.addColorStop(1, 'rgba(0,0,0,0.16)'); g.fillStyle = dirt; g.fillRect(0, 0, w, h);
    const refl = g.createLinearGradient(0, 0, w * 0.7, h); refl.addColorStop(0, '#dde9f3'); refl.addColorStop(0.35, shade(glass, 0.1)); refl.addColorStop(0.7, glass); refl.addColorStop(1, shade(glass, -0.14));
    if (style === 'band') for (let r = 0; r < rows; r++) { if (r === rows - 1 && ground !== 'none') continue; const y = r * rh; g.fillStyle = refl; g.fillRect(0, y + rh * 0.14, w, rh * 0.58); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, y + rh * 0.72, w, 2); }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = c * cw, y = r * rh, gf = r === rows - 1 && ground !== 'none';
      if (gf) {
        if (ground === 'shop') { g.fillStyle = '#2c2c2c'; g.fillRect(x + 2, y + rh * 0.28, cw - 4, rh * 0.72); const gr = g.createLinearGradient(x, y, x, y + rh); gr.addColorStop(0, '#d9e6ee'); gr.addColorStop(1, '#6d8796'); g.fillStyle = gr; g.fillRect(x + 5, y + rh * 0.32, cw - 10, rh * 0.66); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 5, y + rh * 0.32, cw * 0.25, rh * 0.66);
          g.fillStyle = signCol; g.fillRect(x, y + rh * 0.06, cw, rh * 0.18); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(x + cw * 0.2, y + rh * 0.12, cw * 0.6, rh * 0.06); L.push([x + 5, y + rh * 0.32, cw - 10, rh * 0.66, 1]); }
        else if (ground === 'lobby') { g.fillStyle = '#26292c'; g.fillRect(x, y + rh * 0.1, cw, rh * 0.9); const gr = g.createLinearGradient(x, y, x, y + rh); gr.addColorStop(0, '#b6c8d6'); gr.addColorStop(1, '#3c4c58'); g.fillStyle = gr; g.fillRect(x + 3, y + rh * 0.16, cw - 6, rh * 0.82); if (c === (cols >> 1)) { g.fillStyle = '#1a1c1e'; g.fillRect(x + cw * 0.3, y + rh * 0.4, cw * 0.4, rh * 0.6); } L.push([x + 3, y + rh * 0.16, cw - 6, rh * 0.82, 1]); }
        else if (ground === 'door' && c === (cols >> 1)) { g.fillStyle = '#e9e4da'; g.fillRect(x + cw * 0.28, y + rh * 0.22, cw * 0.44, rh * 0.78); g.fillStyle = '#6b4226'; g.fillRect(x + cw * 0.32, y + rh * 0.26, cw * 0.36, rh * 0.74); g.fillStyle = '#d4af37'; g.fillRect(x + cw * 0.6, y + rh * 0.62, 3, 3); continue; }
        else if (ground === 'dock') { g.fillStyle = '#5f666c'; g.fillRect(x + cw * 0.1, y + rh * 0.22, cw * 0.8, rh * 0.78); for (let k = y + rh * 0.24; k < y + rh; k += 4) { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + cw * 0.1, k, cw * 0.8, 1); } g.fillStyle = '#e6b422'; g.fillRect(x + cw * 0.08, y + rh * 0.2, 3, rh * 0.8); g.fillRect(x + cw * 0.92 - 3, y + rh * 0.2, 3, rh * 0.8); continue; }
        if (ground !== 'door') continue;
      }
      if (style === 'curtain') {
        g.fillStyle = refl; g.fillRect(x, y, cw, rh * 0.8); g.fillStyle = Math.random() < 0.25 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)'; g.fillRect(x, y, cw, rh * 0.8);
        g.fillStyle = shade(glass, -0.16); g.fillRect(x, y + rh * 0.8, cw, rh * 0.2); g.fillStyle = 'rgba(200,215,225,0.35)'; g.fillRect(x, y, 1, rh); g.fillRect(x, y + rh * 0.8, cw, 1);
        if (Math.random() < lit) L.push([x + 1, y + 1, cw - 2, rh * 0.78, Math.random()]);
      } else if (style === 'band') {
        g.fillStyle = 'rgba(210,220,228,0.5)'; g.fillRect(x, y + rh * 0.14, 1.5, rh * 0.58); if (Math.random() < lit) L.push([x + 2, y + rh * 0.15, cw - 3, rh * 0.56, Math.random()]);
      } else {
        const big = style === 'big', fac = style === 'factory';
        const wx = x + cw * (big ? 0.1 : fac ? 0.14 : 0.2), wy = y + rh * (big ? 0.14 : fac ? 0.12 : 0.22), ww = cw * (big ? 0.8 : fac ? 0.72 : 0.6), wh = rh * (big ? 0.7 : fac ? 0.72 : 0.54);
        g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(wx - 2, wy - 2, ww + 4, wh + 5);
        g.fillStyle = frame; g.fillRect(wx - 1.5, wy - 1.5, ww + 3, wh + 3);
        const gr = g.createLinearGradient(wx, wy, wx + ww * 0.6, wy + wh); gr.addColorStop(0, '#cfdeea'); gr.addColorStop(0.35, glass); gr.addColorStop(1, '#101a24');
        g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
        if (!fac && Math.random() < 0.35) { g.fillStyle = ['#e8dcc2', '#d9c7a4', '#f1ece1', '#c9b28a'][(Math.random() * 4) | 0]; g.globalAlpha = 0.85; g.fillRect(wx, wy, ww * rnd(0.25, 0.5), wh); g.globalAlpha = 1; }
        g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.moveTo(wx, wy + wh * 0.6); g.lineTo(wx + ww * 0.35, wy); g.lineTo(wx + ww * 0.5, wy); g.lineTo(wx, wy + wh * 0.85); g.fill();
        g.fillStyle = frame; if (fac) { for (let k = 1; k < 4; k++) g.fillRect(wx + ww * k / 4, wy, 1.5, wh); for (let k = 1; k < 3; k++) g.fillRect(wx, wy + wh * k / 3, ww, 1.5); } else g.fillRect(wx + ww / 2 - 1, wy, 2, wh);
        g.fillStyle = shade(wall, 0.12); g.fillRect(wx - 3, wy + wh + 1.5, ww + 6, 3);
        if (Math.random() < lit) L.push([wx, wy, ww, wh, Math.random()]);
      }
      if (style !== 'curtain') { g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(0, y + rh - 2, w, 2); }
    }
  });
  const em = canvasTex(w >> 1, h >> 1, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.scale(0.5, 0.5);
    for (const [x, y, ww, hh, k] of L) { const warm = k > 0.18; g.fillStyle = k === 1 ? '#ffe2a8' : warm ? ['#ffc36b', '#ffb45c', '#ffd28c', '#ffcf9e'][(k * 4) | 0] : '#9ec4ea'; g.globalAlpha = k === 1 ? 1 : 0.55 + k * 0.45; g.fillRect(x, y, ww, hh); }
  });
  return { map, em };
}
