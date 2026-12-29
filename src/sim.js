// Simulação da cidade do Prefeito: mapa, construções, dinheiro, felicidade, região
export const N = 48;          // tamanho do mapa (48 x 48 quadrados)
export const T = 10;          // tamanho de cada quadrado em metros
export const idx = (x, z) => z * N + x;
export const inMap = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

// tudo que dá para construir
export const BUILD = {
  estrada:     { nome: 'Estrada', preco: 80, manut: 6, cor: '#555' },
  R:           { nome: 'Residencial', preco: 30, zona: true, cor: '#4ade80' },
  C:           { nome: 'Comercial', preco: 30, zona: true, cor: '#60a5fa' },
  I:           { nome: 'Industrial', preco: 30, zona: true, cor: '#facc15' },
  agua:        { nome: 'Estação de água', preco: 8000, manut: 300, cap: 2600, serv: true, rede: true },
  energia:     { nome: 'Usina de energia', preco: 14000, manut: 600, cap: 4200, serv: true, rede: true },
  policia:     { nome: 'Delegacia', preco: 7000, manut: 750, raio: 8, serv: true },
  bombeiro:    { nome: 'Bombeiros', preco: 6500, manut: 630, raio: 8, serv: true },
  hospital:    { nome: 'Hospital', preco: 14000, manut: 1350, raio: 10, serv: true },
  escola:      { nome: 'Escola', preco: 9500, manut: 975, raio: 9, serv: true },
  parque:      { nome: 'Parque', preco: 1800, manut: 90, raio: 4, serv: true },
  demolir:     { nome: 'Demolir', preco: 60 }
};
export const SERV = ['agua', 'energia', 'policia', 'bombeiro', 'hospital', 'escola', 'parque'];

// moradores e empregos por nível
export const POP = { R: [0, 12, 46, 170], C: [0, 10, 45, 150], I: [0, 18, 55, 120] };

const rnd = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

export function newGame(name) {
  const G = { v: 1, name: name || 'Nova Aurora', money: 70000, month: 0, tax: 10, tiles: [], done: {}, events: [], speed: 1,
    hist: [], stats: {}, rivals: [
      { nome: 'Porto Real', w: 42e6, g: 0.008 }, { nome: 'Vale Dourado', w: 21e6, g: 0.01 }, { nome: 'Serra Azul', w: 8.5e6, g: 0.012 }, { nome: 'Campo Novo', w: 2.8e6, g: 0.014 }
    ], seed: (Math.random() * 1e9) | 0, nextEvent: 5, mods: [] };
  // terreno: um lago, um rio e árvores
  const r = rnd(G.seed);
  const lx = 8 + r() * 10, lz = 30 + r() * 10, lr = 5 + r() * 3;
  const rx0 = 28 + r() * 10;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    let w = Math.hypot(x - lx, z - lz) < lr + Math.sin(x * 0.9 + z * 0.7) * 1.2;
    const rx = rx0 + Math.sin(z * 0.18) * 4 + z * 0.15; if (Math.abs(x - rx) < 1.3 && z > 26) w = true;
    G.tiles.push({ t: w ? 'agua_nat' : '', lv: 0, tr: !w && r() < (0.14 + 0.25 * Math.max(0, Math.sin(x * 0.21) * Math.cos(z * 0.17))), v: (r() * 4) | 0, rot: 0, bad: 0 });
  }
  // estrada inicial que vem da rodovia
  const cz = 22; for (let x = 0; x < 30; x++) { const t = G.tiles[idx(x, cz)]; if (t.t === 'agua_nat') { t.t = 'ponte'; continue; } t.t = 'estrada'; t.tr = false; }
  G.road0 = G.tiles.filter(t => t.t === 'estrada').length;
  return G;
}

export const isRoad = t => t && (t.t === 'estrada' || t.t === 'ponte');
export function roadAt(G, x, z) { return inMap(x, z) && isRoad(G.tiles[idx(x, z)]); }
export function nearRoad(G, x, z) { return DIRS.some(([dx, dz]) => roadAt(G, x + dx, z + dz)); }

// pode construir aqui?
export function canPlace(G, tool, x, z) {
  if (!inMap(x, z)) return false; const t = G.tiles[idx(x, z)];
  if (tool === 'demolir') return t.t && t.t !== 'agua_nat' ? true : t.tr;
  if (t.t === 'agua_nat') return tool === 'estrada'; // estrada sobre a água vira ponte
  if (tool === 'estrada') return !t.t || BUILD[t.t]?.zona && !t.lv;
  if (BUILD[tool].zona) return !t.t || (BUILD[t.t]?.zona && t.t !== tool);
  return !t.t || (BUILD[t.t]?.zona && !t.lv);
}
export function place(G, tool, x, z) {
  const t = G.tiles[idx(x, z)], b = BUILD[tool];
  if (!canPlace(G, tool, x, z)) return 0; if (G.money < b.preco) return -1;
  G.money -= b.preco;
  if (tool === 'demolir') { if (t.t === 'ponte') t.t = 'agua_nat'; else if (t.t) { t.t = ''; } t.lv = 0; t.tr = false; t.bad = 0; return 1; }
  if (tool === 'estrada' && t.t === 'agua_nat') { t.t = 'ponte'; return 1; }
  t.t = tool; t.lv = 0; t.tr = false; t.bad = 0; t.v = (Math.random() * 4) | 0;
  // a construção olha para a estrada mais próxima
  for (let d = 0; d < 4; d++) if (roadAt(G, x + DIRS[d][0], z + DIRS[d][1])) { t.rot = d; break; }
  return 1;
}

// mapas de cobertura (cada serviço alcança um raio)
function coverage(G) {
  const cov = {}; for (const s of SERV) cov[s] = new Float32Array(N * N);
  const pol = new Float32Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const t = G.tiles[idx(x, z)];
    if (BUILD[t.t]?.serv && t.t !== 'agua' && t.t !== 'energia' && nearRoad(G, x, z)) { const R = BUILD[t.t].raio, c = cov[t.t];
      for (let zz = Math.max(0, z - R); zz <= Math.min(N - 1, z + R); zz++) for (let xx = Math.max(0, x - R); xx <= Math.min(N - 1, x + R); xx++) { const d = Math.hypot(xx - x, zz - z); if (d <= R) c[idx(xx, zz)] = Math.max(c[idx(xx, zz)], 1 - d / (R + 1) * 0.5); } }
    if (t.t === 'I' && t.lv) { const R = 4 + t.lv; for (let zz = Math.max(0, z - R); zz <= Math.min(N - 1, z + R); zz++) for (let xx = Math.max(0, x - R); xx <= Math.min(N - 1, x + R); xx++) { const d = Math.hypot(xx - x, zz - z); if (d <= R) pol[idx(xx, zz)] += (1 - d / (R + 1)) * 0.35 * t.lv; } }
  }
  // água e energia passam pelos canos e fios que ficam embaixo das ruas
  const comp = new Int32Array(N * N).fill(-1); let nc = 0;
  for (let i = 0; i < N * N; i++) if (comp[i] < 0 && isRoad(G.tiles[i])) { const st = [i]; comp[i] = nc;
    while (st.length) { const j = st.pop(), x = j % N, z = (j / N) | 0; for (const [dx, dz] of DIRS) { const xx = x + dx, zz = z + dz; if (!inMap(xx, zz)) continue; const k = idx(xx, zz); if (comp[k] < 0 && isRoad(G.tiles[k])) { comp[k] = nc; st.push(k); } } } nc++; }
  const fed = { agua: new Set(), energia: new Set() };
  const touch = (x, z) => DIRS.map(([dx, dz]) => inMap(x + dx, z + dz) ? comp[idx(x + dx, z + dz)] : -1).filter(c => c >= 0);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const t = G.tiles[idx(x, z)]; if (t.t === 'agua' || t.t === 'energia') touch(x, z).forEach(c => fed[t.t].add(c)); }
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const i = idx(x, z), t = G.tiles[i]; if (!t.t || isRoad(t)) continue; const cs = touch(x, z);
    if (cs.some(c => fed.agua.has(c)) || t.t === 'agua') cov.agua[i] = 1; if (cs.some(c => fed.energia.has(c)) || t.t === 'energia') cov.energia[i] = 1; }
  G._comp = comp; G._fed = fed;
  for (let i = 0; i < pol.length; i++) pol[i] = Math.min(1, pol[i] - cov.parque[i] * 0.4 > 0 ? pol[i] - cov.parque[i] * 0.4 : 0);
  return { cov, pol };
}

export function totals(G) {
  let pop = 0, jC = 0, jI = 0, roads = 0, upkeep = 0; const n = { R: 0, C: 0, I: 0 };
  for (const t of G.tiles) {
    if (isRoad(t)) { roads++; upkeep += BUILD.estrada.manut; }
    if (t.t === 'R') { pop += t.pop || 0; n.R++; } if (t.t === 'C') { jC += t.pop || 0; n.C++; } if (t.t === 'I') { jI += t.pop || 0; n.I++; }
    if (BUILD[t.t]?.serv) upkeep += BUILD[t.t].manut;
  }
  return { pop, jC, jI, jobs: jC + jI, roads, upkeep, n };
}
export const modOf = (G, k) => G.mods.filter(m => m.k === k && m.ate > G.month).reduce((a, m) => a + m.v, 0);

// um mês de simulação
export function simMonth(G) {
  const { cov, pol } = coverage(G); G._cov = cov; G._pol = pol;
  const tt = totals(G);
  // capacidade de água e energia da cidade inteira
  const capW = G.tiles.filter(t => t.t === 'agua').length * BUILD.agua.cap, capE = G.tiles.filter(t => t.t === 'energia').length * BUILD.energia.cap;
  const need = tt.pop + tt.jobs * 0.6 + 1; const fW = Math.min(1, capW / need), fE = Math.min(1, capE / need);
  // demanda: o que a cidade quer que cresça
  const dR = Math.max(-1, Math.min(1, ((tt.jobs * 1.25 + 90) - tt.pop) / Math.max(120, tt.pop * 0.5) + modOf(G, 'dR')));
  const dC = Math.max(-1, Math.min(1, (tt.pop * 0.28 + 30 - tt.jC) / Math.max(60, tt.jC + 30) + modOf(G, 'dC')));
  const dI = Math.max(-1, Math.min(1, (tt.pop * 0.36 + 40 - tt.jI) / Math.max(60, tt.jI + 30) + modOf(G, 'dI')));
  const unemp = tt.pop > 0 ? Math.max(0, (tt.pop * 0.62 - tt.jobs) / (tt.pop * 0.62)) : 0;
  const taxH = -(G.tax - 9) * 3.2;
  let hSum = 0, hN = 0, crime = 0, fire = 0, sick = 0;
  const S = { water: 0, power: 0, police: 0, health: 0, edu: 0, fireC: 0, park: 0, n: 0 };
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = idx(x, z), t = G.tiles[i]; if (!BUILD[t.t]?.zona) continue;
    const road = nearRoad(G, x, z), hasW = cov.agua[i] > 0 && Math.random() < fW + 0.02, hasE = cov.energia[i] > 0 && Math.random() < fE + 0.02;
    t.w = hasW ? 1 : 0; t.e = hasE ? 1 : 0;
    let h = 55 + taxH + modOf(G, 'feliz');
    h += hasW ? 6 : -28; h += hasE ? 6 : -28; h += cov.policia[i] > 0 ? 7 : -6 * Math.min(1, tt.pop / 400); h += cov.hospital[i] > 0 ? 6 : -4 * Math.min(1, tt.pop / 600);
    h += cov.escola[i] > 0 ? 5 : -3 * Math.min(1, tt.pop / 600); h += cov.bombeiro[i] > 0 ? 3 : -2; h += cov.parque[i] * 12; h -= pol[i] * (t.t === 'R' ? 40 : 10);
    if (t.t === 'R') h -= unemp * 30;
    h = Math.max(0, Math.min(100, h)); t.h = h;
    if (t.t === 'R' && t.lv) { const wt = POP.R[t.lv]; hSum += h * wt; hN += wt; S.n++; S.water += t.w; S.power += t.e; S.police += cov.policia[i] > 0; S.health += cov.hospital[i] > 0; S.edu += cov.escola[i] > 0; S.fireC += cov.bombeiro[i] > 0; S.park += cov.parque[i] > 0; }
    crime += (1 - cov.policia[i]) * (t.lv || 0); fire += (1 - cov.bombeiro[i]) * (t.lv || 0); sick += (1 - cov.hospital[i]) * (t.lv || 0);
    // crescer ou encolher
    const dem = t.t === 'R' ? dR : t.t === 'C' ? dC : dI;
    const ok = road && hasW && hasE;
    const maxLv = t.t === 'R' ? (cov.escola[i] > 0 && cov.hospital[i] > 0 ? 3 : cov.policia[i] > 0 ? 2 : 1) : t.t === 'C' ? (cov.escola[i] > 0 && tt.pop > 600 ? 3 : tt.pop > 120 ? 2 : 1) : (tt.pop > 900 ? 3 : tt.pop > 150 ? 2 : 1);
    if (!ok) { t.bad = (t.bad || 0) + 1; if (t.bad > 2 && t.lv > 0 && Math.random() < 0.35) t.lv--; }
    else { t.bad = 0; if (dem > -0.2 && t.lv < maxLv && h > 35 && Math.random() < 0.07 + Math.max(0, dem) * 0.3 - t.lv * 0.02) { t.lv++; t.v = (Math.random() * 4) | 0; } else if (t.lv > maxLv || (h < 20 && Math.random() < 0.15)) t.lv = Math.max(0, t.lv - 1); }
    const occ = t.lv ? (0.55 + h / 230) * (t.t === 'R' ? 1 : 1) : 0;
    t.pop = Math.round(POP[t.t][t.lv] * occ);
  }
  const after = totals(G);
  const happy = hN ? hSum / hN : 60;
  // dinheiro do mês
  const income = Math.round((after.pop * 2.8 + after.jC * 2.6 + after.jI * 2.2) * G.tax / 10 * (1 + modOf(G, 'renda')));
  const expense = Math.round(after.upkeep);
  G.money += income - expense;
  G.month++;
  // riqueza (PIB) da cidade
  const wealth = Math.round(after.pop * 5200 * (0.6 + happy / 250) + after.jobs * 7200 + Math.max(0, G.money) * 0.35 + after.roads * 900);
  for (const r of G.rivals) r.w = Math.round(r.w * (1 + r.g * (0.7 + Math.random() * 0.6)));
  const pct = k => S.n ? Math.round(S[k] / S.n * 100) : 0;
  G.stats = { pop: after.pop, jobs: after.jobs, jC: after.jC, jI: after.jI, income, expense, happy: Math.round(happy), wealth, unemp: Math.round(unemp * 100), dR, dC, dI,
    water: pct('water'), power: pct('power'), police: pct('police'), health: pct('health'), edu: pct('edu'), fireC: pct('fireC'), park: pct('park'),
    capW, capE, need: Math.round(need), crime: Math.round(crime), pollution: (() => { let a = 0, n = 0; G.tiles.forEach((t, i) => { if (t.t === 'R' && t.lv) { a += pol[i]; n++; } }); return n ? Math.round(a / n * 100) : 0; })() };
  G.hist.push({ m: G.month, pop: after.pop, money: G.money, w: wealth }); if (G.hist.length > 120) G.hist.shift();
  G.mods = G.mods.filter(m => m.ate > G.month);
  return G.stats;
}

export const rank = G => [{ nome: G.name, w: G.stats.wealth || 0, eu: true }, ...G.rivals.map(r => ({ nome: r.nome, w: r.w }))].sort((a, b) => b.w - a.w);

// missões: cada uma dá um prêmio
export const MISSOES = [
  { id: 'm1', t: 'Construa 10 estradas', ok: G => G.tiles.filter(t => t.t === 'estrada').length >= (G.road0 || 0) + 10, premio: 3000 },
  { id: 'm2', t: 'Crie uma área residencial', ok: G => G.tiles.some(t => t.t === 'R'), premio: 2000 },
  { id: 'm3', t: 'Construa uma estação de água', ok: G => G.tiles.some(t => t.t === 'agua'), premio: 4000 },
  { id: 'm4', t: 'Construa uma usina de energia', ok: G => G.tiles.some(t => t.t === 'energia'), premio: 6000 },
  { id: 'm5', t: 'Chegue a 100 moradores', ok: G => G.stats.pop >= 100, premio: 5000 },
  { id: 'm6', t: 'Crie comércio e indústria', ok: G => G.tiles.some(t => t.t === 'C' && t.lv) && G.tiles.some(t => t.t === 'I' && t.lv), premio: 6000 },
  { id: 'm7', t: 'Construa uma delegacia', ok: G => G.tiles.some(t => t.t === 'policia'), premio: 5000 },
  { id: 'm8', t: 'Chegue a 500 moradores', ok: G => G.stats.pop >= 500, premio: 10000 },
  { id: 'm9', t: 'Água para todos os moradores', ok: G => G.stats.pop >= 200 && G.stats.water >= 100, premio: 8000 },
  { id: 'm10', t: 'Hospital e escola na cidade', ok: G => G.tiles.some(t => t.t === 'hospital') && G.tiles.some(t => t.t === 'escola'), premio: 12000 },
  { id: 'm11', t: 'Felicidade acima de 70%', ok: G => G.stats.pop >= 300 && G.stats.happy >= 70, premio: 12000 },
  { id: 'm12', t: 'Chegue a 1.500 moradores', ok: G => G.stats.pop >= 1500, premio: 20000 },
  { id: 'm13', t: 'Passe Campo Novo no ranking', ok: G => (G.stats.wealth || 0) > G.rivals[3].w, premio: 15000 },
  { id: 'm14', t: 'Chegue a 4.000 moradores', ok: G => G.stats.pop >= 4000, premio: 35000 },
  { id: 'm15', t: 'Passe Serra Azul no ranking', ok: G => (G.stats.wealth || 0) > G.rivals[2].w, premio: 25000 },
  { id: 'm16', t: 'Chegue a 8.000 moradores', ok: G => G.stats.pop >= 8000, premio: 60000 },
  { id: 'm17', t: 'Seja a cidade mais rica da região', ok: G => rank(G)[0].eu, premio: 100000 }
];

// acontecimentos com escolhas
export const EVENTOS = [
  { id: 'seca', t: 'Seca na região', d: 'Faz semanas que não chove e os reservatórios estão baixos.', ops: [
    { t: 'Comprar água de caminhão (R$ 6.000)', custo: 6000, f: G => G.mods.push({ k: 'feliz', v: 2, ate: G.month + 3 }) },
    { t: 'Pedir para a população economizar', f: G => G.mods.push({ k: 'feliz', v: -8, ate: G.month + 3 }) }] },
  { id: 'empresa', t: 'Empresa quer se instalar', d: 'Uma fábrica de carros elétricos quer vir para a cidade se receber desconto no imposto.', ops: [
    { t: 'Aceitar o desconto', f: G => { G.mods.push({ k: 'dI', v: 0.6, ate: G.month + 8 }); G.mods.push({ k: 'renda', v: -0.05, ate: G.month + 8 }); } },
    { t: 'Recusar', f: G => {} }] },
  { id: 'festival', t: 'Festival de música', d: 'Produtores querem fazer um grande festival na cidade.', ops: [
    { t: 'Patrocinar (R$ 8.000)', custo: 8000, f: G => { G.mods.push({ k: 'feliz', v: 10, ate: G.month + 4 }); G.mods.push({ k: 'dC', v: 0.4, ate: G.month + 4 }); } },
    { t: 'Deixar sem apoio', f: G => G.mods.push({ k: 'feliz', v: 2, ate: G.month + 2 }) }] },
  { id: 'greve', t: 'Greve dos garis', d: 'Os garis pedem aumento. O lixo está acumulando nas ruas.', ops: [
    { t: 'Dar o aumento (R$ 5.000)', custo: 5000, f: G => {} },
    { t: 'Negar', f: G => G.mods.push({ k: 'feliz', v: -12, ate: G.month + 3 }) }] },
  { id: 'chuva', t: 'Temporal forte', d: 'Uma chuva forte alagou algumas ruas e derrubou árvores.', ops: [
    { t: 'Mandar equipes de limpeza (R$ 4.000)', custo: 4000, f: G => {} },
    { t: 'Esperar secar', f: G => G.mods.push({ k: 'feliz', v: -6, ate: G.month + 2 }) }] },
  { id: 'turismo', t: 'Reportagem na TV', d: 'Uma TV quer mostrar a cidade no jornal nacional.', ops: [
    { t: 'Pagar a campanha (R$ 7.000)', custo: 7000, f: G => { G.mods.push({ k: 'dR', v: 0.5, ate: G.month + 6 }); G.mods.push({ k: 'dC', v: 0.3, ate: G.month + 6 }); } },
    { t: 'Não aparecer', f: G => {} }] },
  { id: 'emprestimo', t: 'Banco oferece empréstimo', d: 'O banco da região oferece R$ 25.000 agora, mas você devolve R$ 32.000 em parcelas.', ops: [
    { t: 'Aceitar', f: G => { G.money += 25000; G.mods.push({ k: 'renda', v: -0.12, ate: G.month + 12 }); } },
    { t: 'Recusar', f: G => {} }] }
];

export const fmtR = v => { const a = Math.abs(v), s = v < 0 ? '-' : ''; if (a >= 1e9) return s + 'R$ ' + (a / 1e9).toFixed(1).replace('.', ',') + ' bi'; if (a >= 1e6) return s + 'R$ ' + (a / 1e6).toFixed(1).replace('.', ',') + ' mi'; return s + 'R$ ' + Math.round(a).toLocaleString('pt-BR'); };
export const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
export const dateOf = m => MESES[m % 12] + ' ' + (2027 + Math.floor(m / 12));
