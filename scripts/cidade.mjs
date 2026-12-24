#!/usr/bin/env node
/**
 * Transforma o mapa pintado de uma cidade na planta da maquete 3D (/mapa).
 * Uso: node scripts/cidade.mjs mirlana [--debug /tmp/planta.png]
 *
 * Lê a arte em content/mapas/ e o traçado em scripts/lib/cidades.config.mjs. Gera em public/mapas/ (versionado):
 *   <id>.webp       a arte, impressa no pergaminho antes de a cidade se erguer
 *   <id>-limpo.webp a mesma arte sem casas, árvores e muros (o chão depois que a cidade se ergue)
 *   <id>-chao.webp  máscara do chão: R água, G ruas
 *   <id>-relevo.webp altura em 16 bits
 *   <id>.json       planta: casas [x, y, largura, comprimento, graus], árvores [x, y, raio], muros, ruas, trilhos
 */
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { CIDADES } from './lib/cidades.config.mjs';
import { gravarRelevo } from './lib/relevo.mjs';

const [, , id, ...resto] = process.argv;
const cfg = CIDADES[id];
if (!cfg) {
  console.error(`uso: node scripts/cidade.mjs <${Object.keys(CIDADES).join('|')}> [--debug saida.png]`);
  process.exit(1);
}
const debug = resto[0] === '--debug' ? resto[1] : null;
const { data, info } = await sharp(cfg.imagem).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
const N = W * H;

// ------------------------------------------------ máscaras
const agua = new Uint8Array(N);
const tinta = new Uint8Array(N);
for (let i = 0; i < N; i++) {
  const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  agua[i] = g - r > cfg.agua.corte ? 1 : 0;
  tinta[i] = !agua[i] && 0.3 * r + 0.59 * g + 0.11 * b < 188 ? 1 : 0;
}
const caixa = ([x, y, w, h], fn) => {
  for (let j = Math.max(0, y | 0); j < Math.min(H, y + h); j++) for (let i = Math.max(0, x | 0); i < Math.min(W, x + w); i++) fn(j * W + i);
};
/** percorre os pixels de um retângulo girado (centro, lados, graus) */
const girado = ([cx, cy, w, h, g], fn) => {
  const a = (g * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const r = Math.ceil(Math.hypot(w, h) / 2);
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, cy + r); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, cx + r); x++) {
      const [dx, dy] = [x - cx, y - cy];
      if (Math.abs(dx * c + dy * s) <= w / 2 && Math.abs(-dx * s + dy * c) <= h / 2) fn(y * W + x);
    }
  }
};
const traco = (pts, larg, fn) => {
  for (let k = 0; k < pts.length - 1; k++) {
    const [[x0, y0], [x1, y1]] = [pts[k], pts[k + 1]];
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
    for (let t = 0; t <= n; t++) {
      const [x, y] = [x0 + ((x1 - x0) * t) / n, y0 + ((y1 - y0) * t) / n];
      caixa([Math.round(x - larg / 2), Math.round(y - larg / 2), larg, larg], fn);
    }
  }
};
const dentro = (pol, x, y) => {
  let d = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [pol[i], pol[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
};
/** desfoque de caixa em duas passadas (aproxima um gaussiano) */
const borrar = (src, r) => {
  let a = Float32Array.from(src);
  for (let passo = 0; passo < 2; passo++) {
    for (const [n, m, dn, dm] of [[H, W, W, 1], [W, H, 1, W]]) {
      const b = new Float32Array(N);
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += a[i * dn + Math.min(m - 1, Math.max(0, k)) * dm];
        for (let k = 0; k < m; k++) {
          b[i * dn + k * dm] = s / (2 * r + 1);
          s += a[i * dn + Math.min(m - 1, k + r + 1) * dm] - a[i * dn + Math.max(0, k - r) * dm];
        }
      }
      a = b;
    }
  }
  return a;
};

const livre = Uint8Array.from(tinta);
for (const r of cfg.ignorar) caixa(r, (i) => (livre[i] = 0));
for (const p of cfg.paredes) traco(p.pts, 5, (i) => (livre[i] = 0));
if (cfg.trilhos) traco(cfg.trilhos, 7, (i) => (livre[i] = 0));
for (const rs of Object.values(cfg.marcos)) for (const r of rs) girado(r, (i) => (livre[i] = 0));

// a margem da água é escura e não é árvore
const perto = borrar(agua, 2);
for (let i = 0; i < N; i++) if (perto[i] > 0.12) livre[i] = 0;

const bairro = new Uint8Array(N);
for (const pol of cfg.bairros) {
  const [xs, ys] = [pol.map((p) => p[0]), pol.map((p) => p[1])];
  for (let y = Math.min(...ys); y <= Math.max(...ys); y++) for (let x = Math.min(...xs); x <= Math.max(...xs); x++) if (dentro(pol, x, y)) bairro[y * W + x] = 1;
}

// ------------------------------------------------ casas: retângulos que a tinta preenche, do maior para o menor
const casas = [];
const alvo = [];
for (let i = 0; i < N; i++) if (bairro[i] && livre[i]) alvo.push(i);
for (const [w, h] of cfg.casa) {
  const cand = [];
  for (let g = 0; g < 180; g += 15) {
    if (w === h && g >= 90) break;
    const a = (g * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const desl = [];
    for (let v = -h / 2 + 0.5; v < h / 2; v += 1) for (let u = -w / 2 + 0.5; u < w / 2; u += 1) desl.push([Math.round(u * c - v * s), Math.round(u * s + v * c)]);
    const falhas = Math.floor(desl.length * (1 - cfg.cobertura));
    // cantos primeiro: descartam cedo
    desl.sort((p, q) => Math.hypot(...q) - Math.hypot(...p));
    const conta = (i) => {
      const [x, y] = [i % W, (i / W) | 0];
      let f = 0;
      for (const [dx, dy] of desl) {
        const [px, py] = [x + dx, y + dy];
        if (px < 0 || py < 0 || px >= W || py >= H || !livre[py * W + px]) if (++f > falhas) return -1;
      }
      return f;
    };
    for (const i of alvo) {
      if (!livre[i]) continue;
      const f = conta(i);
      if (f >= 0) cand.push({ i, g, f, conta });
    }
  }
  cand.sort((p, q) => p.f - q.f);
  for (const k of cand) {
    if (!livre[k.i] || k.conta(k.i) < 0) continue;
    const r = [k.i % W, (k.i / W) | 0, w, h, k.g];
    casas.push(r);
    girado([r[0], r[1], w + 1, h + 1, k.g], (i) => (livre[i] = 0));
  }
}

// ------------------------------------------------ árvores: discos sobre a tinta que sobrou
const arvores = [];
for (const r of cfg.arvore) {
  const desl = [];
  for (let y = -Math.ceil(r); y <= r; y++) for (let x = -Math.ceil(r); x <= r; x++) if (x * x + y * y <= r * r) desl.push(y * W + x);
  const soma = (i) => desl.reduce((s, d) => s + (livre[i + d] ?? 0), 0) / desl.length;
  const cand = [];
  for (let i = 0; i < N; i++) {
    if (!livre[i]) continue;
    const s = soma(i);
    if (s > 0.74) cand.push([i, s]);
  }
  cand.sort((p, q) => q[1] - p[1]);
  for (const [i] of cand) {
    if (!livre[i] || soma(i) < 0.7) continue;
    arvores.push([i % W, (i / W) | 0, r]);
    for (const d of desl) livre[i + d] = 0;
  }
}

// ------------------------------------------------ máscara do chão
const rua = new Uint8Array(N);
for (const r of cfg.ruas) traco(r.pts, r.l, (i) => (rua[i] = 1));
const mata = new Uint8Array(N);
for (const [x, y, r] of arvores) girado([x, y, r * 2.4, r * 2.4, 0], (i) => (mata[i] = 1));
const plano = new Uint8Array(N);
for (let i = 0; i < N; i++) plano[i] = agua[i] || rua[i] ? 1 : 0;
for (const c of casas) girado([c[0], c[1], c[2] + 6, c[3] + 6, c[4]], (i) => (plano[i] = 1));
if (cfg.trilhos) traco(cfg.trilhos, 14, (i) => (plano[i] = 1));
const [mataB, planoB, aguaB, ruaB] = [borrar(mata, 14), borrar(plano, 11), borrar(agua, 1), borrar(rua, 1)];
let relevo = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const [x, y] = [i % W, (i / W) | 0];
  let h = mataB[i] * 0.3;
  for (const m of cfg.morros) {
    const d = Math.hypot(x - m.x, y - m.y) / m.r;
    if (d < 1) h += m.h * (1 - d * d) ** 2;
  }
  relevo[i] = h * Math.max(0, 1 - planoB[i] * 1.5);
}
relevo = borrar(relevo, 7);
const chao = Buffer.alloc(N * 3);
for (let i = 0; i < N; i++) {
  chao[i * 3] = Math.round(aguaB[i] * 255);
  chao[i * 3 + 1] = Math.round(ruaB[i] * 255);
}

await fs.mkdir('public/mapas', { recursive: true });
await sharp(cfg.imagem).removeAlpha().webp({ quality: 86 }).toFile(`public/mapas/${id}.webp`);
// chão limpo: onde havia casa, árvore ou muro, entra a cor do papel em volta
const tirar = new Uint8Array(N);
for (const [x, y, r] of arvores) girado([x, y, r * 2 + 7, r * 2 + 7, 0], (i) => (tirar[i] = 1));
for (const c of casas) girado([c[0], c[1], c[2] + 9, c[3] + 9, c[4]], (i) => (tirar[i] = 1));
for (const r of Object.values(cfg.marcos).flat()) girado([r[0], r[1], r[2] + 8, r[3] + 8, r[4]], (i) => (tirar[i] = 1));
for (const p of cfg.paredes) traco(p.pts, 9, (i) => (tirar[i] = 1));
for (let i = 0; i < N; i++) if (livre[i] || bairro[i]) tirar[i] = 1;
if (cfg.trilhos) traco(cfg.trilhos, 9, (i) => (tirar[i] = 1));
const papel = new Float32Array(N);
for (let i = 0; i < N; i++) papel[i] = !tirar[i] && !tinta[i] && perto[i] < 0.05 ? 1 : 0;
const pesos = [6, 24, 90].map((r) => borrar(papel, r));
const limpo = Buffer.from(data);
for (let c = 0; c < 3; c++) {
  const canal = new Float32Array(N);
  for (let i = 0; i < N; i++) canal[i] = papel[i] * data[i * 3 + c];
  const tons = [6, 24, 90].map((r) => borrar(canal, r));
  for (let i = 0; i < N; i++) {
    if (!tirar[i] || agua[i]) continue;
    const k = pesos[0][i] > 0.25 ? 0 : pesos[1][i] > 0.04 ? 1 : 2;
    if (pesos[k][i] > 1e-4) limpo[i * 3 + c] = Math.round(tons[k][i] / pesos[k][i]);
  }
}
await sharp(limpo, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 84 }).toFile(`public/mapas/${id}-limpo.webp`);
for (let i = 0; i < N; i++) if (agua[i]) relevo[i] = 0;
await gravarRelevo(relevo, W, H, `public/mapas/${id}-relevo.webp`);
await sharp(chao, { raw: { width: W, height: H, channels: 3 } }).webp({ lossless: true }).toFile(`public/mapas/${id}-chao.webp`);
const planta = {
  w: W,
  h: H,
  casas,
  arvores,
  paredes: cfg.paredes,
  ruas: cfg.ruas,
  trilhos: cfg.trilhos,
};
await fs.writeFile(`public/mapas/${id}.json`, JSON.stringify(planta));
console.log(`${id}: ${casas.length} casas, ${arvores.length} árvores`);

if (debug) {
  const ret = ([x, y, w, h, g], cor) => `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" transform="rotate(${g} ${x} ${y})" fill="${cor}55" stroke="${cor}" stroke-width=".6"/>`;
  const linha = (pts, cor, l) => `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${cor}" stroke-width="${l}" opacity=".7"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${cfg.ruas.map((r) => linha(r.pts, '#ffffff', r.l * 0.6)).join('')}${arvores.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#0a8f2a" stroke-width=".5"/>`).join('')}${casas.map((c) => ret(c, '#ff0044')).join('')}${Object.values(cfg.marcos).flat().map((c) => ret(c, '#0040ff')).join('')}${cfg.paredes.map((p) => linha(p.pts, '#ff8800', 1.6)).join('')}${cfg.trilhos ? linha(cfg.trilhos, '#cc00ff', 2) : ''}</svg>`;
  await sharp(await sharp(cfg.imagem).composite([{ input: Buffer.from(svg) }]).png().toBuffer()).resize(W * 2).toFile(debug);
}
