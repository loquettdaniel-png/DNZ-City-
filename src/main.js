// DNZ City: o jogo. Aqui ficam os controles, as telas e o relógio do jogo.
import { createWorld } from './world.js';
import { N, BUILD, SERV, newGame, place, canPlace, simMonth, totals, rank, MISSOES, EVENTOS, fmtR, dateOf, idx, modOf } from './sim.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SAVE = 'dois-lados-save';
let G = null, world = null, tool = 'ver', running = false;

/* ---------- salvar ---------- */
function save() { if (!G) return; try { const s = JSON.stringify({ ...G, _cov: undefined, _pol: undefined }); localStorage.setItem(SAVE, s); } catch (e) {} }
function load() { try { const s = JSON.parse(localStorage.getItem(SAVE) || 'null'); return s && s.tiles && s.tiles.length === N * N ? s : null; } catch (e) { return null; } }

/* ---------- avisos ---------- */
function toast(t, kind = '') { const d = document.createElement('div'); d.className = 'toast ' + kind; d.textContent = t; $('#toasts').appendChild(d); setTimeout(() => d.classList.add('out'), 2600); setTimeout(() => d.remove(), 3100); }

/* ---------- barra de ferramentas ---------- */
const TOOLS = [
  ['ver', 'Mover', 'M4 12h16M12 4v16M8 8l-4 4 4 4M16 8l4 4-4 4M8 8l4-4 4 4M8 16l4 4 4-4'],
  ['estrada', 'Estrada', 'M7 3L4 21M17 3l3 18M12 5v3M12 11v3M12 17v3'],
  ['R', 'Casas', 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6'],
  ['C', 'Comércio', 'M4 8h16l-1-4H5zM5 8v12h14V8M9 20v-6h6v6'],
  ['I', 'Indústria', 'M3 20V10l6 4V10l6 4V6h3v14z'],
  ['agua', 'Água', 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z'],
  ['energia', 'Energia', 'M13 2L5 14h6l-1 8 8-12h-6z'],
  ['policia', 'Polícia', 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z'],
  ['bombeiro', 'Bombeiros', 'M12 3c3 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 0-4 1-6 2-9z'],
  ['hospital', 'Hospital', 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z'],
  ['escola', 'Escola', 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5'],
  ['parque', 'Parque', 'M12 3a5 5 0 0 1 5 5 4 4 0 0 1-2 7H9a4 4 0 0 1-2-7 5 5 0 0 1 5-5zM12 15v6'],
  ['demolir', 'Demolir', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13']
];
const svg = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
function buildBar() {
  $('#tools').innerHTML = TOOLS.map(([k, n, d]) => `<button class="tool" data-t="${k}" aria-pressed="${k === tool}">${svg(d)}<span>${n}</span>${BUILD[k] ? `<small>${k === 'demolir' ? '' : fmtR(BUILD[k].preco)}</small>` : ''}</button>`).join('');
}
function setTool(k) { tool = k; document.querySelectorAll('.tool').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === k)); world.preview([]); world.range(0, 0, 0);
  const b = BUILD[k]; $('#hint').textContent = k === 'ver' ? 'Arraste para andar. Dois dedos: zoom e girar.' : k === 'estrada' ? 'Arraste para desenhar a estrada.' : b?.zona ? 'Arraste para marcar. Precisa de estrada, água e energia.' : k === 'demolir' ? 'Arraste por cima do que quer demolir.' : b.rede ? 'Toque encostado numa estrada. Ela leva ' + (k === 'agua' ? 'a água' : 'a energia') + ' por todas as ruas ligadas.' : `Toque no mapa, perto de uma estrada. Alcance: ${b.raio} quadras.`; }

/* ---------- topo ---------- */
function hud() {
  const s = G.stats || {}; const bal = (s.income || 0) - (s.expense || 0);
  $('#money').textContent = fmtR(G.money); $('#money').classList.toggle('neg', G.money < 0);
  $('#bal').textContent = (bal >= 0 ? '+' : '') + fmtR(bal) + '/mês'; $('#bal').className = bal >= 0 ? 'pos' : 'neg';
  $('#pop').textContent = (s.pop || 0).toLocaleString('pt-BR'); $('#happy').textContent = (s.happy ?? 60) + '% feliz';
  $('#happyBar').style.width = (s.happy ?? 60) + '%'; $('#happyBar').style.background = (s.happy ?? 60) > 65 ? '#4ade80' : (s.happy ?? 60) > 40 ? '#facc15' : '#ef4444';
  $('#date').textContent = dateOf(G.month); $('#cityName').textContent = G.name;
  const r = rank(G), pos = r.findIndex(x => x.eu) + 1; $('#rankPos').textContent = pos + 'º';
  const dem = v => Math.round((v || 0) * 100); for (const [k, v] of [['R', s.dR], ['C', s.dC], ['I', s.dI]]) { const e = $('#d' + k); e.style.height = Math.max(4, Math.abs(dem(v)) * 0.22) + 'px'; e.classList.toggle('neg', (v || 0) < 0); }
}

/* ---------- janelas ---------- */
function sheet(html, onOpen) { const o = $('#sheet'); o.innerHTML = `<div class="sh"><button class="x" data-close aria-label="Fechar">✕</button>${html}</div>`; o.hidden = false; o.onclick = e => { if (e.target === o || e.target.closest('[data-close]')) close(); }; const close = () => { o.hidden = true; o.innerHTML = ''; }; onOpen && onOpen(o, close); return close; }
const bar = (label, v, good = true) => `<div class="stat"><span>${label}</span><div class="sb"><i style="width:${Math.max(0, Math.min(100, v))}%;background:${(good ? v : 100 - v) > 65 ? '#4ade80' : (good ? v : 100 - v) > 35 ? '#facc15' : '#ef4444'}"></i></div><b>${Math.round(v)}%</b></div>`;
function cityPanel() {
  const s = G.stats || {};
  sheet(`<h2>${esc(G.name)}</h2><p class="mu">${dateOf(G.month)} · ${(s.pop || 0).toLocaleString('pt-BR')} moradores · ${(s.jobs || 0).toLocaleString('pt-BR')} empregos</p>
    <h3>Serviços para os moradores</h3>${bar('Água', s.water || 0)}${bar('Energia', s.power || 0)}${bar('Polícia', s.police || 0)}${bar('Saúde', s.health || 0)}${bar('Educação', s.edu || 0)}${bar('Bombeiros', s.fireC || 0)}${bar('Parques', s.park || 0)}
    <h3>Situação</h3>${bar('Felicidade', s.happy ?? 60)}${bar('Desemprego', s.unemp || 0, false)}${bar('Poluição', Math.min(100, s.pollution || 0), false)}
    <p class="mu small">Água: ${(s.capW || 0).toLocaleString('pt-BR')} de capacidade para ${(s.need || 0).toLocaleString('pt-BR')} de consumo. Energia: ${(s.capE || 0).toLocaleString('pt-BR')} de capacidade.</p>
    <h3>O que a cidade quer</h3><div class="demand">${['R', 'C', 'I'].map(k => `<div><b style="color:${BUILD[k].cor}">${BUILD[k].nome}</b><span>${(s['d' + k] || 0) > 0.15 ? 'Precisa de mais' : (s['d' + k] || 0) < -0.15 ? 'Tem demais' : 'Equilibrado'}</span></div>`).join('')}</div>
    ${tips(s)}`);
}
function tips(s) {
  const t = [];
  if (!G.tiles.some(x => x.t === 'agua')) t.push('Construa uma estação de água: sem água as casas não crescem.');
  if (!G.tiles.some(x => x.t === 'energia')) t.push('Construa uma usina de energia: sem energia nada funciona.');
  if ((s.capW || 0) < (s.need || 0)) t.push('A água não está dando para todos. Construa outra estação de água.');
  if ((s.capE || 0) < (s.need || 0)) t.push('A energia não está dando para todos. Construa outra usina.');
  if ((s.unemp || 0) > 15) t.push('Muita gente sem emprego: crie mais comércio e indústria.');
  if ((s.dR || 0) > 0.3) t.push('Tem gente querendo morar na cidade: crie mais áreas de casas.');
  if ((s.pollution || 0) > 30) t.push('A poluição está alta: deixe as indústrias longe das casas e faça parques.');
  if ((s.police || 0) < 60 && (s.pop || 0) > 300) t.push('Faltam delegacias: a criminalidade deixa o povo infeliz.');
  if (G.tax > 13) t.push('O imposto está alto e o povo está reclamando.');
  return t.length ? `<h3>Conselhos dos secretários</h3><ul class="tips">${t.map(x => `<li>${x}</li>`).join('')}</ul>` : '';
}
function moneyPanel() {
  const s = G.stats || {}; const t = totals(G);
  const serv = SERV.map(k => [BUILD[k].nome, G.tiles.filter(x => x.t === k).length, BUILD[k].manut]).filter(x => x[1]);
  sheet(`<h2>Orçamento</h2><p class="mu">Saldo: <b>${fmtR(G.money)}</b></p>
    <h3>Imposto</h3><div class="tax"><input type="range" min="4" max="20" step="1" value="${G.tax}" id="tax"><b id="taxV">${G.tax}%</b></div>
    <p class="mu small">Imposto alto dá mais dinheiro, mas deixa o povo infeliz e faz gente ir embora. O normal é entre 8% e 11%.</p>
    <h3>Entradas por mês</h3><div class="row"><span>Impostos (moradores e empresas)</span><b class="pos">${fmtR(s.income || 0)}</b></div>
    <h3>Gastos por mês</h3><div class="row"><span>Estradas (${t.roads})</span><b class="neg">${fmtR(t.roads * BUILD.estrada.manut)}</b></div>${serv.map(([n, q, m]) => `<div class="row"><span>${n} (${q})</span><b class="neg">${fmtR(q * m)}</b></div>`).join('')}
    <div class="row tot"><span>Resultado do mês</span><b class="${(s.income || 0) - (s.expense || 0) >= 0 ? 'pos' : 'neg'}">${fmtR((s.income || 0) - (s.expense || 0))}</b></div>
    ${G.hist.length > 2 ? `<h3>Dinheiro no caixa</h3>${chart(G.hist.map(h => h.money))}` : ''}`, o => {
      const r = o.querySelector('#tax'); r.oninput = () => { G.tax = +r.value; o.querySelector('#taxV').textContent = G.tax + '%'; save(); };
    });
}
function chart(vals) { const w = 300, h = 80, mx = Math.max(...vals), mn = Math.min(0, ...vals), sx = w / Math.max(1, vals.length - 1); const y = v => h - (v - mn) / Math.max(1, mx - mn) * h; return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline fill="none" stroke="#60a5fa" stroke-width="2" points="${vals.map((v, i) => i * sx + ',' + y(v)).join(' ')}"/><line x1="0" x2="${w}" y1="${y(0)}" y2="${y(0)}" stroke="#ffffff30"/></svg>`; }
function regionPanel() {
  const r = rank(G); const top = r[0].w;
  sheet(`<h2>Região</h2><p class="mu">O objetivo é ter a cidade mais rica da região. A riqueza conta moradores, empregos, felicidade e o dinheiro em caixa.</p>
    <div class="rank">${r.map((c, i) => `<div class="rk ${c.eu ? 'eu' : ''}"><b>${i + 1}º</b><div><span>${esc(c.nome)}${c.eu ? ' (sua cidade)' : ''}</span><div class="sb"><i style="width:${Math.max(3, c.w / top * 100)}%"></i></div></div><em>${fmtR(c.w)}</em></div>`).join('')}</div>
    ${G.hist.length > 2 ? `<h3>Riqueza da sua cidade</h3>${chart(G.hist.map(h => h.w))}` : ''}`);
}
function missionsPanel() {
  const list = MISSOES.map(m => ({ ...m, feito: !!G.done[m.id] })); const next = list.filter(m => !m.feito).slice(0, 3);
  sheet(`<h2>Missões</h2><p class="mu">${list.filter(m => m.feito).length} de ${list.length} concluídas</p>
    <div class="miss">${list.map(m => `<div class="ms ${m.feito ? 'ok' : next.includes(m) ? 'now' : 'lock'}"><i>${m.feito ? '✓' : next.includes(m) ? '•' : ''}</i><span>${m.t}</span><b>${fmtR(m.premio)}</b></div>`).join('')}</div>`);
}
function charPanel() {
  sheet(`<h2>Trocar de personagem</h2>
    <div class="chars"><button class="char on" data-close><div class="av pref">P</div><div><b>O Prefeito</b><span>Faça ${esc(G.name)} virar a cidade mais rica da região.</span></div><em>Jogando</em></button>
    <div class="char soon"><div class="av pil">R</div><div><b>O Piloto</b><span>Corridas, carreira, dinheiro, casa e família. Ele também vai poder correr na sua cidade.</span></div><em>Fase 2</em></div></div>`);
}
function info(x, z) {
  const t = G.tiles[idx(x, z)]; const b = BUILD[t.t]; if (!b && !t.tr) return;
  const cov = G._cov; const i = idx(x, z); const yes = k => cov && cov[k][i] > 0 ? '<b class="pos">Sim</b>' : '<b class="neg">Não</b>';
  let h = '';
  if (b?.zona) { const lvN = t.t === 'R' ? ['Terreno vazio', 'Casa', 'Prédio baixo', 'Prédio alto'] : t.t === 'C' ? ['Terreno vazio', 'Loja', 'Escritórios', 'Torre comercial'] : ['Terreno vazio', 'Galpão', 'Fábrica', 'Fábrica grande'];
    h = `<h2>${lvN[t.lv]}</h2><p class="mu">Área ${b.nome.toLowerCase()} · nível ${t.lv} de 3</p><div class="row"><span>${t.t === 'R' ? 'Moradores' : 'Empregos'}</span><b>${t.pop || 0}</b></div><div class="row"><span>Felicidade aqui</span><b>${Math.round(t.h ?? 0)}%</b></div>
      <div class="row"><span>Tem estrada</span>${G.tiles && [[1, 0], [0, 1], [-1, 0], [0, -1]].some(([a, c]) => { const n = G.tiles[idx(x + a, z + c)]; return n && (n.t === 'estrada' || n.t === 'ponte'); }) ? '<b class="pos">Sim</b>' : '<b class="neg">Não</b>'}</div><div class="row"><span>Água</span>${t.w ? '<b class="pos">Sim</b>' : '<b class="neg">Não</b>'}</div><div class="row"><span>Energia</span>${t.e ? '<b class="pos">Sim</b>' : '<b class="neg">Não</b>'}</div>
      <div class="row"><span>Polícia</span>${yes('policia')}</div><div class="row"><span>Hospital</span>${yes('hospital')}</div><div class="row"><span>Escola</span>${yes('escola')}</div>
      <p class="mu small">${t.lv < 3 ? (t.t === 'R' ? 'Para virar prédio, precisa de polícia por perto. Para prédio alto, escola e hospital também.' : t.t === 'C' ? 'O comércio cresce quando a cidade tem mais moradores e escola por perto.' : 'A indústria cresce quando a cidade tem mais moradores.') : 'Nível máximo!'}</p>`; }
  else if (b?.serv) h = `<h2>${b.nome}</h2><div class="row"><span>Alcance</span><b>${b.rede ? 'Todas as ruas ligadas' : b.raio + ' quadras'}</b></div>${b.cap ? `<div class="row"><span>Capacidade</span><b>${b.cap.toLocaleString('pt-BR')} pessoas</b></div>` : ''}<div class="row"><span>Custo por mês</span><b class="neg">${fmtR(b.manut)}</b></div>`;
  else if (t.t === 'estrada' || t.t === 'ponte') h = `<h2>${t.t === 'ponte' ? 'Ponte' : 'Estrada'}</h2><div class="row"><span>Custo por mês</span><b class="neg">${fmtR(BUILD.estrada.manut)}</b></div>`;
  else h = `<h2>Mata nativa</h2><p class="mu">Árvores. Construir aqui derruba elas.</p>`;
  sheet(h);
  if (b?.raio) world.range(x, z, b.raio);
}

/* ---------- acontecimentos ---------- */
function eventCheck() {
  if (G.month < G.nextEvent || (G.stats.pop || 0) < 60 || !$('#sheet').hidden) return;
  G.nextEvent = G.month + 5 + ((Math.random() * 5) | 0);
  const ev = EVENTOS[(Math.random() * EVENTOS.length) | 0]; const paused = G.speed; G.speed = 0; speedUI();
  sheet(`<div class="evt"><span class="tag">Acontecimento</span><h2>${ev.t}</h2><p>${ev.d}</p><div class="ops">${ev.ops.map((o, i) => `<button class="btn ${i ? 'ghost' : ''}" data-o="${i}">${o.t}</button>`).join('')}</div></div>`, (o, close) => {
    o.onclick = e => { const b = e.target.closest('[data-o]'); if (!b) return; const op = ev.ops[+b.dataset.o]; if (op.custo && G.money < op.custo) { toast('Dinheiro insuficiente', 'bad'); return; } if (op.custo) G.money -= op.custo; op.f(G); close(); G.speed = paused || 1; speedUI(); hud(); save(); };
  });
}
function missionCheck() {
  for (const m of MISSOES) if (!G.done[m.id] && m.ok(G)) { G.done[m.id] = 1; G.money += m.premio; toast(`Missão cumprida: ${m.t}. +${fmtR(m.premio)}`, 'good'); }
  const next = MISSOES.find(m => !G.done[m.id]); $('#mission').textContent = next ? next.t : 'Todas as missões cumpridas!';
}

/* ---------- tempo ---------- */
const SPEEDS = [0, 1, 3]; let acc = 0;
function speedUI() { document.querySelectorAll('[data-sp]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.sp === G.speed)); }
function tick(dt) {
  if (!G.speed) return; acc += dt * G.speed;
  if (acc >= 7) { acc = 0; const before = rank(G).findIndex(x => x.eu); simMonth(G); world.rebuild(G); hud(); missionCheck(); const after = rank(G).findIndex(x => x.eu); if (after < before) toast(`Sua cidade subiu para ${after + 1}º lugar na região!`, 'good');
    if (G.money < 0 && G.month % 2 === 0) toast('O caixa está negativo! Aumente o imposto ou corte gastos.', 'bad'); eventCheck(); save(); }
}

/* ---------- toques e mouse ---------- */
function input() {
  const cv = $('#game'); const pts = new Map(); let drag = null, pinch = null, moved = false;
  const line = (a, b) => { const out = []; if (Math.abs(b.x - a.x) >= Math.abs(b.z - a.z)) { const s = Math.sign(b.x - a.x) || 1; for (let x = a.x; x !== b.x + s; x += s) out.push({ x, z: a.z }); } else { const s = Math.sign(b.z - a.z) || 1; for (let z = a.z; z !== b.z + s; z += s) out.push({ x: a.x, z }); } return out; };
  const rect = (a, b) => { const out = []; for (let z = Math.min(a.z, b.z); z <= Math.max(a.z, b.z); z++) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) out.push({ x, z }); return out; };
  const tilesFor = (a, b) => tool === 'estrada' ? line(a, b) : BUILD[tool]?.zona || tool === 'demolir' ? rect(a, b) : [b];
  const showPrev = (a, b) => { const list = tilesFor(a, b).map(p => ({ ...p, ok: canPlace(G, tool, p.x, p.z) })); world.preview(list); const cost = list.filter(p => p.ok).length * BUILD[tool].preco; $('#cost').textContent = list.length ? `${list.filter(p => p.ok).length} × ${fmtR(BUILD[tool].preco)} = ${fmtR(cost)}` : ''; $('#cost').hidden = !list.length; $('#cost').classList.toggle('neg', cost > G.money); if (BUILD[tool].raio) world.range(b.x, b.z, BUILD[tool].raio); };
  const commit = (a, b) => { let n = 0, poor = false; for (const p of tilesFor(a, b)) { const r = place(G, tool, p.x, p.z); if (r > 0) n++; if (r < 0) { poor = true; break; } } world.preview([]); $('#cost').hidden = true;
    if (poor) toast('Dinheiro insuficiente', 'bad'); if (n) { world.rebuild(G); hud(); missionCheck(); save(); if (BUILD[tool].serv) toast(BUILD[tool].nome + ' construída!', 'good'); } else if (!poor && !BUILD[tool].zona) toast('Não dá para construir aqui', 'bad'); if (!BUILD[tool].raio) world.range(0, 0, 0); };
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { if (drag && drag.a) { world.preview([]); $('#cost').hidden = true; } drag = null; const [p, q] = [...pts.values()]; pinch = { d: Math.hypot(p.x - q.x, p.y - q.y), a: Math.atan2(q.y - p.y, q.x - p.x), mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2 }; return; }
    moved = false; const pan = tool === 'ver' || e.button === 1 || e.button === 2;
    drag = { pan, rot: e.button === 2, x: e.clientX, y: e.clientY, a: pan ? null : world.pick(e.clientX, e.clientY) };
    if (drag.a) showPrev(drag.a, drag.a);
  });
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) { if (tool !== 'ver' && BUILD[tool]?.raio && e.pointerType === 'mouse') { const p = world.pick(e.clientX, e.clientY); if (p) world.range(p.x, p.z, BUILD[tool].raio); } return; }
    const prev = pts.get(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) { const [p, q] = [...pts.values()]; const d = Math.hypot(p.x - q.x, p.y - q.y), a = Math.atan2(q.y - p.y, q.x - p.x), mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      world.cam.dist *= pinch.d / d; world.cam.yaw -= a - pinch.a; world.cam.pitch += (my - pinch.my) * 0.004; panBy(mx - pinch.mx, 0); pinch = { d, a, mx, my }; return; }
    if (!drag) return; const dx = e.clientX - prev.x, dy = e.clientY - prev.y; if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) moved = true;
    if (drag.pan) { if (drag.rot) { world.cam.yaw -= dx * 0.006; world.cam.pitch += dy * 0.004; } else panBy(dx, dy); return; }
    const b = world.pick(e.clientX, e.clientY); if (b && drag.a) { drag.b = b; showPrev(drag.a, b); }
  });
  const end = e => {
    pts.delete(e.pointerId); if (pinch) { if (pts.size < 2) pinch = null; drag = null; return; }
    if (!drag) return; const d = drag; drag = null;
    if (d.pan) { if (!moved && tool === 'ver' && e.type === 'pointerup') { const p = world.pick(e.clientX, e.clientY); if (p) info(p.x, p.z); } return; }
    if (e.type === 'pointercancel') { world.preview([]); $('#cost').hidden = true; return; }
    if (d.a) commit(d.a, d.b || d.a);
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => { e.preventDefault(); world.cam.dist *= Math.exp(e.deltaY * 0.0012); }, { passive: false });
  function panBy(dx, dy) { const c = world.cam, k = c.dist * 0.0021, s = Math.sin(c.yaw), co = Math.cos(c.yaw); c.tx -= (dx * co + dy * s / Math.max(0.5, Math.sin(c.pitch))) * k * -1 * -1; c.tz -= (-dx * s + dy * co / Math.max(0.5, Math.sin(c.pitch))) * k; c.tx += 0; }
  addEventListener('keydown', e => { const c = world.cam; if (e.key === 'q') c.yaw += 0.1; if (e.key === 'e') c.yaw -= 0.1; if (e.key === 'Escape') setTool('ver'); if (e.key === ' ') { G.speed = G.speed ? 0 : 1; speedUI(); } });
}

/* ---------- início ---------- */
function startScreen() {
  const s = load();
  $('#start').hidden = false;
  $('#start').innerHTML = `<div class="st-in"><div class="logo"><span>DNZ</span><span>CITY</span></div><p class="sub">Governe a cidade. Viva nas pistas.</p>
    ${s ? `<button class="btn big" id="cont">Continuar ${esc(s.name)}<small>${dateOf(s.month)} · ${(s.stats?.pop || 0).toLocaleString('pt-BR')} moradores</small></button>` : ''}
    <div class="newc"><label>Nome da sua cidade</label><input id="cname" maxlength="24" value="Nova Aurora"><button class="btn ${s ? 'ghost' : 'big'}" id="new">${s ? 'Começar uma cidade nova' : 'Começar como Prefeito'}</button></div>
    <p class="cred">Criado por Daniel Loquetti</p></div>`;
  $('#cont') && ($('#cont').onclick = () => begin(s));
  $('#new').onclick = () => { if (s && !confirm('Começar de novo? A cidade salva vai ser apagada.')) return; begin(newGame($('#cname').value.trim() || 'Nova Aurora'), true); };
}
function begin(g, fresh) {
  G = g; G.speed = 1; $('#start').hidden = true; $('#ui').hidden = false;
  if (!G.stats || !G.stats.happy && G.stats.happy !== 0) G.stats = { happy: 60, pop: 0 };
  Object.assign(world.cam, { dist: 150, pitch: 0.95, yaw: 0.75 }); if (fresh) Object.assign(world.cam, { tx: world.tileX(14), tz: world.tileZ(22) });
  world.rebuild(G); buildBar(); setTool('ver'); hud(); missionCheck(); speedUI(); save();
  if (fresh) setTimeout(() => sheet(`<span class="tag">Bem-vindo, Prefeito</span><h2>${esc(G.name)} é sua</h2><p>Você recebeu ${fmtR(G.money)} para começar. A rodovia já chega até a cidade.</p>
    <ol class="steps"><li>Desenhe <b>estradas</b> saindo da rodovia.</li><li>Marque áreas de <b>casas</b>, <b>comércio</b> e <b>indústria</b> perto das estradas.</li><li>Construa uma <b>estação de água</b> e uma <b>usina de energia</b>.</li><li>Depois: polícia, hospital, escola e parques para o povo ficar feliz.</li></ol>
    <p class="mu">Objetivo: ter a cidade mais rica da região. Toque no troféu para ver o ranking.</p><button class="btn big" data-close>Vamos lá</button>`), 400);
}

/* ---------- tudo começa aqui ---------- */
function boot() {
  world = createWorld($('#game'));
  window.__game = world; if (localStorage.getItem('dl-qual') === 'baixa') world.setQuality('baixa'); window.__G = () => G;
  $('#tools').onclick = e => { const b = e.target.closest('.tool'); if (b) setTool(b.dataset.t); };
  document.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { G.speed = +b.dataset.sp; speedUI(); });
  $('#bCity').onclick = cityPanel; $('#bMoney').onclick = moneyPanel; $('#bRank').onclick = regionPanel; $('#bMiss').onclick = missionsPanel; $('#mission').onclick = missionsPanel; $('#bChar').onclick = charPanel;
  $('#bMenu').onclick = () => sheet(`<h2>Menu</h2><div class="ops"><button class="btn" data-close>Voltar ao jogo</button><button class="btn ghost" id="mQual">Gráficos: ${localStorage.getItem('dl-qual') === 'baixa' ? 'Leve (mais rápido)' : 'Bonito'}</button><button class="btn ghost" id="mStart">Tela inicial</button></div><p class="mu small">O jogo salva sozinho a cada mês.</p>`, (o, close) => { o.querySelector('#mQual').onclick = () => { const q = localStorage.getItem('dl-qual') === 'baixa' ? 'alta' : 'baixa'; localStorage.setItem('dl-qual', q); world.setQuality(q); close(); toast(q === 'baixa' ? 'Gráficos leves: mais rápido' : 'Gráficos bonitos'); }; o.querySelector('#mStart').onclick = () => { save(); close(); $('#ui').hidden = true; startScreen(); }; });
  input();
  let last = performance.now(), time = +(new URLSearchParams(location.search).get('t') || 60);
  const loop = now => { const dt = Math.min(0.1, (now - last) / 1000); last = now; if (G) { tick(dt); time += dt * (G.speed ? 1 : 0.15); }
    const L = world.render(G ? dt * (G.speed ? Math.min(G.speed, 2) : 0.3) : dt * 0.3, time); const h = Math.floor(L.hour), m = Math.floor((L.hour % 1) * 60); $('#clock').textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); requestAnimationFrame(loop); };
  // cidade de fundo na tela inicial
  const demo = load() || newGame('Nova Aurora'); world.rebuild(demo); world.cam.dist = 260; world.cam.pitch = 0.55;
  requestAnimationFrame(loop); startScreen();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
boot();
