#!/usr/bin/env node
/**
 * Gera a planta da cratera da grande explosão (mapa /mapa?cidade=cratera), do zero e sem sorteio: rodar de novo dá os mesmos arquivos.
 * Uso: node scripts/cratera.mjs
 *
 * Gera em public/mapas/ (versionado), tudo em 1280×720:
 *   cratera.webp         a arte "de antes": nanquim com aguada sobre pergaminho (campos, bosque, estrada, arquibancada e a mancha)
 *   cratera-limpo.webp   o chão depois que o relevo sobe: terra queimada, estratos nas paredes, veios em brasa
 *   cratera-chao.webp    máscaras: R água (nenhuma), G estrada, B 0
 *   cratera-relevo.webp  altura em 16 bits (ver scripts/lib/relevo.mjs)
 *   cratera.json         plantas [x, y, raio, tipo] (0 copa, 1 pinheiro, 2 morta, 3 arbusto, 4 pedra)
 */
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { gravarRelevo } from './lib/relevo.mjs';

const t0 = Date.now();
const W = 1280;
const H = 720;
const N = W * H;
const SAIDA = 'public/mapas';

// ------------------------------------------------ geometria do lugar
const C = { x: 640, y: 340, rx: 300, ry: 215 };
const PILAR = { x: 812, y: 300, r: 34, alt: 0.08 };
const WEISEL = { x: 566, y: 452 };
const ARENA = { x: 250, y: 560 };
const DIRIGIVEL = { x: 1040, y: 520 };
/** a estrada de antes: cruzava onde hoje é a cratera */
const ESTRADA = [[-20, 610], [110, 592], [200, 618], [330, 606], [450, 560], [560, 520], [700, 480], [820, 500], [930, 535], [1040, 548], [1150, 515], [1300, 478]];

// ------------------------------------------------ ruído (sem sorteio de verdade)
/** hash inteiro: bem mais rápido que seno, e igual em toda máquina */
const hash = (x, y) => {
  let h = (Math.imul(Math.floor(x), 374761393) + Math.imul(Math.floor(y), 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
const ruido = (x, y) => {
  const [xi, yi] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - xi, y - yi];
  const [u, w] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  return (hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u) * (1 - w) + (hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u) * w;
};
const fbm = (x, y) => ruido(x, y) * 0.5 + ruido(x * 2.1 + 9, y * 2.1) * 0.27 + ruido(x * 4.3, y * 4.3 + 5) * 0.15 + ruido(x * 8.7, y * 8.7) * 0.08;
const crista = (x, y) => 1 - Math.abs(2 * fbm(x, y) - 1);
const semente = (s) => {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const liso = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const limitar = (x, a, b) => Math.min(b, Math.max(a, x));

const curva = (pts, passos) => {
  // Catmull-Rom
  const r = [];
  const p = [pts[0], ...pts, pts[pts.length - 1]];
  for (let i = 1; i < p.length - 2; i++) {
    for (let t = 0; t < passos; t++) {
      const f = t / passos;
      const [f2, f3] = [f * f, f * f * f];
      r.push([0, 1].map((c) => 0.5 * (2 * p[i][c] + (-p[i - 1][c] + p[i + 1][c]) * f + (2 * p[i - 1][c] - 5 * p[i][c] + 4 * p[i + 1][c] - p[i + 2][c]) * f2 + (-p[i - 1][c] + 3 * p[i][c] - 3 * p[i + 1][c] + p[i + 2][c]) * f3)));
    }
  }
  r.push(pts[pts.length - 1]);
  return r;
};
// ------------------------------------------------ o contorno: dentado como a mancha da arte
/** raio relativo do contorno em cada ângulo (periódico) */
const fase = [1.3, 4.1, 2.6, 5.5, 0.7];
const dente = (a) => {
  // 14 raios de comprimento desigual
  const t = (a / (Math.PI * 2) + 1) * 14;
  const i = Math.floor(t);
  const altura = 0.55 + 0.9 * hash(i % 14, 3.3);
  const f = Math.abs(t - i - 0.5) * 2; // 1 na beira, 0 no meio de cada dente
  return (1 - f) * altura;
};
const contorno = (a) => 0.93 + 0.05 * Math.sin(3 * a + fase[0]) + 0.04 * Math.sin(5 * a + fase[1]) + 0.03 * Math.sin(9 * a + fase[2]) + 0.075 * dente(a);
const raios = (a) => {
  // 19 raios da terra revirada, uns longos, uns curtos
  const t = (a / (Math.PI * 2) + 1) * 19 + 0.5 * Math.sin(2 * a + 2) + 0.3 * Math.sin(5 * a);
  const i = Math.floor(t);
  const f = Math.abs(t - i - 0.5) * 2;
  return (1 - f ** 1.4) * (0.25 + 0.75 * hash(i % 19, 7.7));
};

// ------------------------------------------------ campos por pixel (calculados uma vez)
const D = new Float32Array(N); // distância normalizada ao centro (1 = a borda dentada)
const ANG = new Float32Array(N);
const RAIO = new Float32Array(N);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const [dx, dy] = [(x - C.x) / C.rx, (y - C.y) / C.ry];
    const a = Math.atan2(dy, dx);
    const r = contorno(a) + 0.09 * (fbm(x / 34, y / 34) - 0.5);
    D[i] = Math.hypot(dx, dy) / r;
    ANG[i] = a;
    RAIO[i] = raios(a);
  }
}

// ------------------------------------------------ relevo
const FUNDO_Z = -2.0;
const PATAMARES = 5;
const alt = new Float32Array(N);
const desmoronamentos = [
  [0.4, 0.3], [1.9, 0.26], [2.9, 0.32], [4.0, 0.24], [5.3, 0.3], [-0.9, 0.2],
];
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const d = D[i];
    const a = ANG[i];
    const borda = Math.min(x, W - 1 - x, y, H - 1 - y);
    const margem = liso(0, 64, borda);
    let h = (0.03 * (fbm(x / 40, y / 40) - 0.5) + 0.012 * (fbm(x / 9, y / 9) - 0.5)) * margem;
    if (d < 1) {
      const piso = 0.36 + 0.07 * fbm(x / 28 + 3, y / 28);
      const g = limitar((d - piso) / (1 - piso) + 0.1 * (fbm(x / 30, y / 30 + 4) - 0.5), 0, 1);
      const s = g * PATAMARES;
      const k = Math.min(PATAMARES - 1, Math.floor(s));
      const f = s - k;
      // a parede desce em degraus quebrados: o corte de cada degrau muda de lugar com o ruído
      const q = 0.18 * (fbm(x / 21 + k * 7, y / 21) - 0.5);
      const degrau = liso(0.5 + q, 0.7 + q, f);
      const nivel = k + degrau;
      let parede = FUNDO_Z + (2.32 * nivel) / PATAMARES + 0.05 * f * (1 - degrau);
      // desmoronamentos: o degrau virou rampa de entulho
      let col = 0;
      for (const [ac, lg] of desmoronamentos) {
        const da = Math.atan2(Math.sin(a - ac), Math.cos(a - ac));
        col = Math.max(col, Math.exp(-((da / lg) ** 2)) * liso(0.3, 0.55, d) * liso(1, 0.9, d + 0.05));
      }
      const rampa = FUNDO_Z + 2.32 * g ** 1.25 + 0.11 * crista(x / 8, y / 8) * Math.min(1, g * 3);
      parede = mix(parede, rampa, col * 0.85);
      // pedra caída no pé das paredes
      parede += 0.055 * crista(x / 6, y / 6) * liso(0.2, 0.5, d) * liso(1, 0.7, d) * (0.4 + col);
      h = mix(h, parede, 1);
      // o fundo: um poço mais fundo em volta da mão e entulho espalhado
      if (g < 0.02) h += 0.035 * (crista(x / 11, y / 11) - 0.4);
      const dm = Math.hypot(x - C.x, y - C.y);
      h -= 0.1 * liso(46, 12, dm);
      h += 0.07 * liso(70, 50, dm) * liso(30, 46, dm);
    } else {
      // borda levantada e terra revirada em raios que morrem antes da margem da arte
      const e = d - 1;
      const cume = 0.12 + 0.3 * (0.55 + 0.6 * RAIO[i]);
      let ej = cume * Math.exp(-e * 5.2) + 0.22 * RAIO[i] ** 1.5 * Math.exp(-e * 1.3) * liso(1.9, 0.3, e);
      ej += 0.07 * (crista(x / 11, y / 11) - 0.35) * liso(1.4, 0.1, e) * (0.4 + RAIO[i]);
      h += ej * margem * liso(0, 0.04, e);
      h += 0.0;
    }
    alt[i] = h;
  }
}
/** achata o chão perto de um ponto: raio r e uma beira de transição */
const nivelar = (px, py, r, beira, nivel, firme = 1) => {
  for (let y = Math.max(0, Math.floor(py - r - beira)); y < Math.min(H, py + r + beira); y++) {
    for (let x = Math.max(0, Math.floor(px - r - beira)); x < Math.min(W, px + r + beira); x++) {
      const dd = Math.hypot(x - px, y - py);
      const t = liso(r + beira, r, dd) * firme;
      alt[y * W + x] = mix(alt[y * W + x], nivel + 0.008 * (fbm(x / 7, y / 7) - 0.5), t);
    }
  }
};
// o patamar baixo e plano de Weisel
nivelar(WEISEL.x, WEISEL.y, 26, 22, -1.86);
// o pilar de chão intacto, na altura de antes, com paredes verticais; ao redor, um degrau de entulho
nivelar(PILAR.x, PILAR.y, PILAR.r + 20, 26, -1.1, 0.95);
for (let y = PILAR.y - 70; y <= PILAR.y + 70; y++) {
  for (let x = PILAR.x - 70; x <= PILAR.x + 70; x++) {
    const i = y * W + x;
    const [dx, dy] = [x - PILAR.x, y - PILAR.y];
    const a = Math.atan2(dy, dx);
    const raio = PILAR.r * (0.9 + 0.07 * Math.sin(3 * a + 1.1) + 0.05 * Math.sin(5 * a + 2.3) + 0.04 * Math.sin(8 * a + 0.4));
    const dd = Math.hypot(dx, dy);
    const sobre = liso(raio + 1.6, raio - 1.6, dd);
    if (sobre > 0) alt[i] = mix(alt[i], PILAR.alt + 0.012 * (fbm(x / 6, y / 6) - 0.5), sobre);
    else if (dd < raio + 16) alt[i] += 0.05 * crista(x / 5, y / 5) * liso(raio + 16, raio + 2, dd);
  }
}
await gravarRelevo(alt, W, H, `${SAIDA}/cratera-relevo.webp`);
if (process.argv[2] === '--debug') {
  // sombreado do relevo para conferir a olho: node scripts/cratera.mjs --debug /tmp/cratera/relevo.png
  const o = Buffer.alloc(N);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) o[y * W + x] = limitar(Math.round(128 + 700 * (alt[y * W + x - 1] - alt[y * W + x + 1] + alt[y * W + x - W] - alt[y * W + x + W]) + 20 * alt[y * W + x]), 0, 255);
  await sharp(o, { raw: { width: W, height: H, channels: 1 } }).png().toFile(process.argv[3] ?? '/tmp/relevo.png');
}

// declive para pintar as paredes (por pixel, em unidades por px)
const DECL = new Float32Array(N);
for (let y = 1; y < H - 1; y++) {
  for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    DECL[i] = Math.hypot(alt[i + 1] - alt[i - 1], alt[i + W] - alt[i - W]) / 2;
  }
}

// ------------------------------------------------ o chão depois que o relevo sobe
const limpo = Buffer.alloc(N * 3);
const mistura = (c1, c2, t) => [mix(c1[0], c2[0], t), mix(c1[1], c2[1], t), mix(c1[2], c2[2], t)];
const ESTRATOS = [
  [150, 118, 92], [124, 98, 78], [162, 128, 98], [108, 86, 70], [138, 110, 86],
];
const CAMPO = [128, 112, 82];
const QUEIMADO = [96, 76, 62];
const BRASA = [176, 40, 46];
// rachaduras: poucas linhas tortas saindo do centro, brilhando
const racha = [];
for (let k = 0; k < 11; k++) {
  const a0 = (k / 11) * Math.PI * 2 + 0.35 * hash(k, 1.1);
  const pts = [[C.x, C.y]];
  let [px, py, a] = [C.x, C.y, a0];
  const n = 5 + Math.floor(5 * hash(k, 2.2));
  for (let s = 0; s < n; s++) {
    a += (hash(k, s + 3) - 0.5) * 0.9;
    const l = 9 + 12 * hash(k, s + 9);
    px += Math.cos(a) * l * 1.2;
    py += Math.sin(a) * l * 0.85;
    pts.push([px, py]);
  }
  racha.push(pts);
}
const distSeg = (x, y, [x0, y0], [x1, y1]) => {
  const [vx, vy] = [x1 - x0, y1 - y0];
  const t = limitar(((x - x0) * vx + (y - y0) * vy) / (vx * vx + vy * vy || 1), 0, 1);
  return Math.hypot(x - x0 - vx * t, y - y0 - vy * t);
};
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const [h, d, decl] = [alt[i], D[i], DECL[i]];
    const grao = 0.88 + 0.24 * fbm(x / 3.1, y / 3.1);
    let cor;
    if (d >= 1 || (Math.hypot(x - PILAR.x, y - PILAR.y) < PILAR.r + 6 && h > -0.3)) {
      // fora: campo queimado em raios (faixas duras, como a terra foi atirada)
      const t = (ANG[i] / (Math.PI * 2) + 0.5) * 64 + 0.8 * (ruido(d * 5, 3) - 0.5);
      const [bin, fb] = [Math.floor(t), t - Math.floor(t)];
      const comp = 1.25 + 1.5 * hash(((bin % 64) + 64) % 64, 9);
      const faixa = liso(0.5, 0.22, Math.abs(fb - 0.5)) * (hash(((bin % 64) + 64) % 64, 4) > 0.35 ? 1 : 0.25) * liso(comp, 1.0, d);
      const alcance = liso(2.6, 1.0, d + 0.35 * RAIO[i] - 0.25 * fbm(x / 70, y / 70));
      const queima = Math.min(1, alcance * 0.55 + faixa * 0.7) * liso(0, 60, Math.min(x, W - 1 - x, y, H - 1 - y) + 20);
      const retalho = 0.9 + 0.2 * fbm(x / 90 + 9, y / 90);
      const verde = liso(0.5, 0.75, fbm(x / 45 + 30, y / 45)) * (1 - alcance);
      cor = mistura(mistura(CAMPO, [112, 112, 76], verde * 0.6).map((v) => v * retalho), QUEIMADO, queima);
      cor = cor.map((v) => v * (1 - 0.3 * liso(0.45, 1, RAIO[i]) * alcance) * (1 - 0.18 * liso(0.12, 0.38, h)));
      if (d < 1.08 && d >= 1) cor = mistura(cor, [118, 96, 78], liso(1.08, 1, d) * 0.5);
      // a parte do pilar: capim vivo
      if (Math.hypot(x - PILAR.x, y - PILAR.y) < PILAR.r + 4 && h > -0.3) cor = mistura([108, 112, 68], CAMPO, 0.35 + 0.4 * fbm(x / 9, y / 9));
    } else {
      // dentro: estratos acompanhando a altura
      const faixa = Math.floor(h * 4.6 + 3.2 * fbm(x / 60, y / 60) + 1.2 * fbm(x / 14, y / 14 + 3) + 20);
      const estrato = ESTRATOS[((faixa % 5) + 5) % 5];
      const fundo = liso(-0.8, -1.95, h);
      const ladeira = liso(0.015, 0.06, decl);
      const piso = mistura(estrato.map((v) => v * 0.78 * (0.9 + 0.25 * fbm(x / 11, y / 11))), [112, 98, 88], 0.4);
      cor = mistura(piso, estrato.map((v) => v * (0.9 + 0.3 * fbm(x / 5, y / 16))), ladeira);
      cor = mistura(cor, [88, 68, 58], fundo * 0.6);
      // fuligem escorrendo das bordas para baixo
      const fu = fbm(x / 7, y / 48 + 5) * (0.5 + 0.5 * liso(0.5, 1, d));
      cor = cor.map((v) => v * (1 - 0.3 * liso(0.45, 0.75, fu)));
      // veios em brasa: linhas onde um ruído suave cruza o meio; só no fundo e nas paredes baixas
      const [vx, vy] = [x + 16 * (ruido(x / 37, y / 37 + 7) - 0.5), y + 16 * (ruido(x / 31 + 5, y / 31) - 0.5)];
      const l = Math.abs(ruido(vx / 34, vy / 26) * 0.65 + ruido(vx / 15 + 4, vy / 13) * 0.35 - 0.5);
      const forca = liso(-0.5, -1.7, h) * (0.55 + 0.45 * liso(0.6, 0.2, d));
      const nucleo = (1 - liso(0, 0.02, l)) * forca;
      const halo = (1 - liso(0, 0.09, l)) * forca;
      cor = cor.map((v, c) => v * (1 + 0.25 * halo * (c === 0 ? 1 : -0.55)));
      cor = mistura(cor, BRASA, nucleo * 0.85);
      // rachaduras escuras e finas pelas paredes
      const r2 = Math.abs(ruido(x / 9 + 11, y / 9) * 0.6 + ruido(x / 4, y / 4) * 0.4 - 0.5);
      cor = cor.map((v) => v * (1 - 0.4 * (1 - liso(0, 0.014, r2)) * liso(0.01, 0.04, decl + 0.02)));
    }
    // fendas que saem do centro
    if (Math.hypot(x - C.x, y - C.y) < 150) {
      let m = 999;
      for (const pts of racha) for (let k = 0; k < pts.length - 1; k++) m = Math.min(m, distSeg(x, y, pts[k], pts[k + 1]));
      const e = 1 - liso(0.5, 1.9 + 0.9 * fbm(x / 8, y / 8), m);
      const forca = liso(150, 20, Math.hypot(x - C.x, y - C.y));
      cor = mistura(cor, BRASA, e * (0.3 + 0.55 * forca));
      cor = mistura(cor, [200, 62, 54], e * liso(0.8, 0, m) * forca * 0.45);
    }
    // nunca preto chapado: a cena é de noite e só o lampião ilumina
    const o = i * 3;
    limpo[o] = limitar(Math.round(cor[0] * grao), 68, 230);
    limpo[o + 1] = limitar(Math.round(cor[1] * grao), 52, 224);
    limpo[o + 2] = limitar(Math.round(cor[2] * grao), 46, 200);
  }
}
await sharp(limpo, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 88 }).toFile(`${SAIDA}/cratera-limpo.webp`);

// ------------------------------------------------ máscaras: R água (nenhuma), G estrada
const eixo = curva(ESTRADA, 24);
const chao = Buffer.alloc(N * 3);
const estrada = new Float32Array(N);
for (const [px, py] of eixo) {
  const [fx, fy] = [Math.floor(px), Math.floor(py)];
  for (let y = fy - 5; y <= fy + 5; y++) {
    for (let x = fx - 5; x <= fx + 5; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const dd = Math.hypot(x - px, y - py);
      estrada[y * W + x] = Math.max(estrada[y * W + x], liso(4.6, 2.6, dd));
    }
  }
}
for (let i = 0; i < N; i++) {
  // a estrada acaba na beira da cratera, como quem foi cortado
  const corta = liso(1.12, 1.2, D[i]);
  chao[i * 3 + 1] = Math.round(255 * estrada[i] * corta * (0.85 + 0.15 * hash(i % W, (i / W) | 0)));
}
await sharp(chao, { raw: { width: W, height: H, channels: 3 } }).webp({ lossless: true }).toFile(`${SAIDA}/cratera-chao.webp`);

// ------------------------------------------------ plantas
const rnd = semente(21);
const arvores = [];
const longeDe = (x, y, lugares, folga) => lugares.every(([lx, ly, r]) => Math.hypot(x - lx, y - ly) > r + folga);
const reservas = [[ARENA.x, ARENA.y, 80], [DIRIGIVEL.x, DIRIGIVEL.y, 62]];
const naEstrada = (x, y) => eixo.some(([ex, ey]) => Math.abs(ex - x) < 14 && Math.abs(ey - y) < 14 && Math.hypot(ex - x, ey - y) < 12);
const dn = (x, y) => D[limitar(Math.round(y), 0, H - 1) * W + limitar(Math.round(x), 0, W - 1)];
const margemOk = (x, y) => x > 80 && x < W - 80 && y > 70 && y < H - 70;
// mortas, caídas pela borda
for (let t = 0, n = 0; n < 150 && t < 20000; t++) {
  const [x, y] = [rnd() * W, rnd() * H];
  const d = dn(x, y);
  if (d < 1.06 || d > 1.7 || !margemOk(x, y) || !longeDe(x, y, reservas, 6) || naEstrada(x, y)) continue;
  if (rnd() > 0.35 + 0.65 * liso(1.7, 1.1, d)) continue;
  arvores.push([+x.toFixed(1), +y.toFixed(1), +(5 + rnd() * 3).toFixed(1), 2]);
  n++;
}
// copas, longe, e o bosque que o desenho mostra a noroeste
for (let t = 0, n = 0; n < 90 && t < 20000; t++) {
  const [x, y] = [rnd() * W, rnd() * H];
  const d = dn(x, y);
  const bosque = Math.hypot(x - 180, y - 170) < 130;
  if (d < (bosque ? 1.6 : 1.95) || !margemOk(x, y) || !longeDe(x, y, reservas, 8) || naEstrada(x, y)) continue;
  if (!bosque && rnd() > 0.28) continue;
  arvores.push([+x.toFixed(1), +y.toFixed(1), +(5.5 + rnd() * 3).toFixed(1), rnd() < 0.18 ? 1 : 0]);
  n++;
}
for (let t = 0, n = 0; n < 70 && t < 20000; t++) {
  const [x, y] = [rnd() * W, rnd() * H];
  const d = dn(x, y);
  if (d < 1.1 || !margemOk(x, y) || !longeDe(x, y, reservas, 4) || naEstrada(x, y)) continue;
  arvores.push([+x.toFixed(1), +y.toFixed(1), +(3 + rnd() * 2).toFixed(1), 3]);
  n++;
}
// pedras: espalhadas, mais cheias na borda e no entulho das paredes
for (let t = 0, n = 0; n < 920 && t < 60000; t++) {
  const [x, y] = [rnd() * W, rnd() * H];
  const d = dn(x, y);
  if (!margemOk(x, y) || naEstrada(x, y) || !longeDe(x, y, reservas, 2)) continue;
  if (Math.hypot(x - PILAR.x, y - PILAR.y) < PILAR.r + 3 && Math.hypot(x - PILAR.x, y - PILAR.y) > PILAR.r - 3) continue;
  if (Math.hypot(x - C.x, y - C.y) < 38 || Math.hypot(x - WEISEL.x, y - WEISEL.y) < 26) continue;
  const peso = d < 1 ? 0.5 + 0.5 * liso(0.3, 0.95, d) : 0.2 + 0.8 * liso(2, 1, d);
  if (rnd() > peso * 0.9) continue;
  const grande = rnd() < 0.08;
  arvores.push([+x.toFixed(1), +y.toFixed(1), +(grande ? 4.5 + rnd() * 3 : 1.3 + rnd() * 2.2).toFixed(1), 4]);
  n++;
}
// copas vivas em cima do pilar que sobrou
for (const [dx, dy, r] of [[-12, -10, 8], [15, -14, 7], [-18, 14, 6.5], [6, 16, 7.5]]) arvores.push([PILAR.x + dx, PILAR.y + dy, r, 0]);
// capim em tufos (arbustos) no pilar
for (const [dx, dy, r] of [[-4, 2, 3.2], [20, 2, 3], [-22, -2, 2.8]]) arvores.push([PILAR.x + dx, PILAR.y + dy, r, 3]);
if (arvores.length > 1500) throw new Error(`árvores demais: ${arvores.length}`);
await fs.writeFile(`${SAIDA}/cratera.json`, JSON.stringify({ w: W, h: H, casas: [], arvores, paredes: [], ruas: [], trilhos: null }));

// ------------------------------------------------ a arte de antes: nanquim com aguada sobre pergaminho
/** pergaminho entre rgb(216,197,165) e rgb(236,222,192), sem escurecer nas bordas */
const papel = Buffer.alloc(N * 3);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const t = 0.5 + 0.38 * (fbm(x / 160, y / 160) - 0.5) * 2 + 0.16 * (fbm(x / 22, y / 22) - 0.5) + 0.06 * (hash(x, y) - 0.5);
    const mancha = liso(0.62, 0.78, fbm(x / 70 + 20, y / 70)) * 0.18;
    const k = limitar(t - mancha, 0, 1);
    const o = (y * W + x) * 3;
    papel[o] = Math.round(mix(216, 236, k));
    papel[o + 1] = Math.round(mix(197, 222, k));
    papel[o + 2] = Math.round(mix(165, 192, k));
  }
}
const r1 = (v) => v.toFixed(1);
const rab = semente(77);
/** linha à mão: segue os pontos com um tremor */
const tremer = (pts, amp = 1.2, passo = 7) => {
  const o = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [[x0, y0], [x1, y1]] = [pts[i], pts[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / passo));
    for (let k = 0; k < n; k++) {
      const f = k / n;
      o.push([x0 + (x1 - x0) * f + (rab() - 0.5) * amp * 2, y0 + (y1 - y0) * f + (rab() - 0.5) * amp * 2]);
    }
  }
  o.push(pts[pts.length - 1]);
  return o;
};
const caminho = (pts, fecha = false) => `M${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}${fecha ? 'Z' : ''}`;
const traco = (pts, largura, cor, op = 1, extra = '') => `<path d="${caminho(pts)}" fill="none" stroke="${cor}" stroke-width="${largura}" stroke-opacity="${op}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const TINTA = '#2a2018';
const ink = [];
const lavagens = [];
const campos = [];
const defs = [];

// os campos desviam da estrada
const daEstrada = (x, y) => {
  let m = 999;
  for (let i = 0; i < eixo.length; i += 3) m = Math.min(m, Math.hypot(eixo[i][0] - x, eixo[i][1] - y));
  return m;
};
// campos: retalhos de seis a oito pontas, cada um com seu sulco
const AGUADAS = [['#b9a56a', 0.5], ['#9a9a64', 0.45], ['#cdb27a', 0.55], ['#8f9468', 0.4], ['#b8a07a', 0.42]];
const evitar = (x, y, r) => {
  const dc = Math.hypot((x - C.x) / (C.rx * 0.6), (y - C.y) / (C.ry * 0.6));
  return dc < 1 || Math.hypot(x - ARENA.x, y - ARENA.y) < 80 + r || Math.hypot(x - 180, y - 170) < 125 + r * 0.4 || Math.hypot(x - DIRIGIVEL.x, y - DIRIGIVEL.y) < 60 + r || daEstrada(x, y) < 22 + r;
};
for (let k = 0, feitos = 0; k < 400 && feitos < 15; k++) {
  const [cx, cy] = [90 + hash(k, 1) * (W - 180), 90 + hash(k, 2) * (H - 180)];
  const raio = 48 + 46 * hash(k, 3);
  if (evitar(cx, cy, raio * 0.8)) continue;
  if (campos.some(([ox, oy, or]) => Math.hypot(ox - cx, oy - cy) < or + raio + 8)) continue;
  campos.push([cx, cy, raio]);
  feitos++;
  const n = 6 + Math.floor(3 * hash(k, 4));
  const giro = hash(k, 5) * Math.PI;
  const q = Array.from({ length: n }, (_, j) => {
    const a = (j / n) * Math.PI * 2 + giro + (hash(k, j + 9) - 0.5) * 0.4;
    const r = raio * (0.78 + 0.3 * hash(k, j + 30));
    return [cx + Math.cos(a) * r * 1.2, cy + Math.sin(a) * r * 0.85];
  });
  const [cor, op] = AGUADAS[Math.floor(hash(k, 6) * AGUADAS.length)];
  lavagens.push(`<path d="${caminho(q, true)}" fill="${cor}" fill-opacity="${op}"/>`);
  ink.push(traco(tremer([...q, q[0]], 1.0, 9), 1.15, TINTA, 0.85));
  const recorte = `c${k}`;
  defs.push(`<clipPath id="${recorte}"><path d="${caminho(q, true)}"/></clipPath>`);
  const sulcosDeste = [];
  // sulcos numa direção só, cortados pelo contorno (aproximado pelo raio)
  const ang = hash(k, 7) * Math.PI;
  const [c, sn] = [Math.cos(ang), Math.sin(ang)];
  const passo = 6 + 3 * hash(k, 8);
  if (hash(k, 10) < 0.8) {
    for (let t = -raio * 1.0; t <= raio * 1.0; t += passo) {
      const meio = raio * 1.3;
      sulcosDeste.push(traco(tremer([[cx - sn * t - c * meio, cy + c * t - sn * meio], [cx - sn * t + c * meio, cy + c * t + sn * meio]], 0.8, 14), 0.7, TINTA, 0.5));
    }
  }
  ink.push(`<g clip-path="url(#${recorte})">${sulcosDeste.join('')}</g>`);
}
// tufos de capim e pedrinhas pelo chão vazio
for (let k = 0; k < 340; k++) {
  const [x, y] = [70 + rab() * (W - 140), 60 + rab() * (H - 120)];
  if (campos.some(([ox, oy, or]) => Math.hypot(ox - x, oy - y) < or) || Math.hypot((x - C.x) / (C.rx * 0.55), (y - C.y) / (C.ry * 0.55)) < 1 || daEstrada(x, y) < 12) continue;
  ink.push(traco([[x - 2.5, y], [x - 0.8, y - 3.2], [x, y]], 0.7, TINTA, 0.55), traco([[x, y], [x + 1.6, y - 3.6], [x + 3, y - 0.3]], 0.7, TINTA, 0.55));
}

// o bosque a noroeste: copas de contorno ondulado
const copa = (x, y, r) => {
  const n = 9;
  const pts = Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    return [x + Math.cos(a) * r * (0.9 + 0.2 * rab()), y + Math.sin(a) * r * (0.85 + 0.2 * rab())];
  });
  const arcos = pts.map(([px, py], k) => {
    const [qx, qy] = pts[(k + 1) % n];
    const [mx, my] = [(px + qx) / 2 + (px + qx - 2 * x) * 0.12, (py + qy) / 2 + (py + qy - 2 * y) * 0.12];
    return `Q${r1(mx)} ${r1(my)} ${r1(qx)} ${r1(qy)}`;
  });
  const d = `M${r1(pts[0][0])} ${r1(pts[0][1])}${arcos.join('')}Z`;
  lavagens.push(`<path d="${d}" fill="#6f8556" fill-opacity="0.62"/>`);
  ink.push(`<path d="${d}" fill="none" stroke="${TINTA}" stroke-width="1.1" stroke-opacity="0.9"/>`);
  ink.push(traco([[x - r * 0.3, y + r * 0.1], [x - r * 0.1, y - r * 0.35]], 0.8, TINTA, 0.6));
  ink.push(traco([[x + r * 0.15, y + r * 0.35], [x + r * 0.45, y + r * 0.05]], 0.8, TINTA, 0.6));
};
for (let k = 0; k < 44; k++) {
  const a = rab() * Math.PI * 2;
  const rr = 112 * Math.sqrt(rab());
  copa(180 + Math.cos(a) * rr, 170 + Math.sin(a) * rr * 0.85, 9 + rab() * 6);
}
// árvores soltas ao longo das divisas
for (let k = 0; k < 18; k++) {
  const [x, y] = [rab() * W, rab() * H];
  if (evitar(x, y, 20) || Math.hypot(x - 180, y - 170) < 130 || campos.some(([ox, oy, or]) => Math.hypot(ox - x, oy - y) < or + 6)) continue;
  copa(x, y, 6 + rab() * 3);
}

// a estrada, em duas linhas com a faixa de terra batida no meio
const lado = (s) =>
  eixo.map(([x, y], i) => {
    const [ax, ay] = eixo[Math.max(0, i - 1)];
    const [bx, by] = eixo[Math.min(eixo.length - 1, i + 1)];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    return [x - ((by - ay) / l) * s, y + ((bx - ax) / l) * s];
  });
lavagens.push(`<path d="${caminho(eixo)}" fill="none" stroke="#c8ab78" stroke-opacity="0.8" stroke-width="12" stroke-linecap="round"/>`);
ink.push(traco(tremer(lado(6.2).filter((_, i) => i % 3 === 0), 0.6, 1), 1.2, TINTA, 0.85), traco(tremer(lado(-6.2).filter((_, i) => i % 3 === 0), 0.6, 1), 1.2, TINTA, 0.85));
for (let i = 4; i < eixo.length - 4; i += 11) ink.push(traco([[eixo[i][0], eixo[i][1] + 1], [eixo[i + 3][0], eixo[i + 3][1] + 1.5]], 0.9, TINTA, 0.45));

// a arquibancada do torneio: meia-lua de degraus, voltada para o leste, e o campo de luta
{
  const [ax, ay] = [ARENA.x + 16, ARENA.y];
  lavagens.push(`<ellipse cx="${ax}" cy="${ay}" rx="26" ry="19" fill="#c4a86e" fill-opacity="0.65"/>`);
  ink.push(`<ellipse cx="${ax}" cy="${ay}" rx="26" ry="19" fill="none" stroke="${TINTA}" stroke-width="1.1"/>`);
  ink.push(`<ellipse cx="${ax}" cy="${ay}" rx="18" ry="12" fill="none" stroke="${TINTA}" stroke-width="0.8" stroke-opacity="0.6" stroke-dasharray="3 2.5"/>`);
  for (const rr of [34, 42, 50, 58]) {
    const pts = Array.from({ length: 22 }, (_, k) => {
      const t = Math.PI * (0.5 + (k / 21) * 1.0);
      return [ax + Math.cos(t) * rr * 1.04, ay + Math.sin(t) * rr * 0.82];
    });
    ink.push(traco(tremer(pts, 0.4, 2), 1.3, TINTA, 0.92));
  }
  for (let k = 0; k <= 16; k++) {
    const t = Math.PI * (0.5 + (k / 16) * 1.0);
    ink.push(traco([[ax + Math.cos(t) * 34 * 1.04, ay + Math.sin(t) * 34 * 0.82], [ax + Math.cos(t) * 58 * 1.04, ay + Math.sin(t) * 58 * 0.82]], 0.8, TINTA, 0.8));
  }
  lavagens.push(`<path d="M${ax} ${ay - 48}A60 48 0 0 0 ${ax} ${ay + 48}L${ax} ${ay + 34}A44 34 0 0 1 ${ax} ${ay - 34}Z" fill="#8a6a46" fill-opacity="0.5"/>`);
  // bandeirolas no alto
  for (const [dx, dy] of [[-4, -50], [-46, -30], [-58, 0], [-46, 30], [-4, 50]]) {
    ink.push(traco([[ax + dx, ay + dy], [ax + dx, ay + dy - 9]], 0.9, TINTA, 0.9), `<path d="M${ax + dx} ${ay + dy - 9}l8 2.5l-8 2.5z" fill="#9a3a34" fill-opacity="0.85" stroke="${TINTA}" stroke-width="0.6"/>`);
  }
}

// a mancha: tinta escura espinhosa, com raios dentados
{
  const pts = [];
  const n = 84;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const espinho = k % 2 ? 1 : 0.55 + 0.25 * hash(k, 3);
    const longo = hash(k, 5) > 0.82 ? 1.5 + 1.1 * hash(k, 6) : 1;
    const r = (62 + 28 * fbm(Math.cos(a) * 2 + 3, Math.sin(a) * 2)) * (0.72 + 0.65 * espinho * longo);
    pts.push([C.x + Math.cos(a) * r * 1.22, C.y + Math.sin(a) * r * 0.92]);
  }
  lavagens.push(`<path d="${caminho(pts, true)}" fill="#3a2a20" fill-opacity="0.5" filter="url(#borra)"/>`);
  ink.push(`<path d="${caminho(pts, true)}" fill="#1c1510" fill-opacity="0.96" stroke="#120d09" stroke-width="1.6" stroke-linejoin="miter"/>`);
  // raios longos e finos que saem da mancha, cada um uma lasca de tinta
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * Math.PI * 2 + 0.2 * hash(k, 8);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [r0, r1l] = [70 + 15 * hash(k, 1), 150 + 190 * hash(k, 2) ** 1.4];
    const larg = 3 + 4 * hash(k, 4);
    const quebra = tremer([[C.x + c * r0 * 1.22, C.y + s * r0 * 0.92], [C.x + c * r1l * 1.22, C.y + s * r1l * 0.92]], 2.5, 18);
    const fio = quebra.map(([x, y], i) => {
      const f = i / (quebra.length - 1);
      return [x - s * larg * (1 - f) * 0.5, y + c * larg * (1 - f) * 0.5];
    });
    const fio2 = quebra.map(([x, y], i) => {
      const f = i / (quebra.length - 1);
      return [x + s * larg * (1 - f) * 0.5, y - c * larg * (1 - f) * 0.5];
    });
    ink.push(`<path d="${caminho([...fio, ...fio2.reverse()], true)}" fill="#1c1510" fill-opacity="0.9"/>`);
  }
  // salpicos
  for (let k = 0; k < 120; k++) {
    const a = rab() * Math.PI * 2;
    const rr = 120 + 220 * rab() ** 1.6;
    ink.push(`<circle cx="${r1(C.x + Math.cos(a) * rr * 1.2)}" cy="${r1(C.y + Math.sin(a) * rr * 0.9)}" r="${r1(0.6 + 2 * rab() ** 2)}" fill="#1c1510" fill-opacity="0.85"/>`);
  }
  // o rasgo do véu no meio: um corte de papel e uma sombra vermelha, quase nada
  const rasgo = [[C.x - 5, C.y - 36], [C.x + 3, C.y - 14], [C.x - 2, C.y + 6], [C.x + 6, C.y + 34], [C.x - 3, C.y + 12], [C.x + 1, C.y - 12]];
  ink.push(`<path d="${caminho(rasgo, true)}" fill="#8a2a2a" fill-opacity="0.75" filter="url(#borra1)"/>`);
}

// rosa dos ventos no canto
{
  const [cx, cy, r] = [1168, 112, 34];
  ink.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${TINTA}" stroke-width="1"/><circle cx="${cx}" cy="${cy}" r="${r * 0.7}" fill="none" stroke="${TINTA}" stroke-width="0.6" stroke-opacity="0.7"/>`);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
    const l = k % 2 ? r * 0.62 : r * 1.3;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [px, py] = [-s * 4, c * 4];
    ink.push(`<path d="M${r1(cx + px)} ${r1(cy + py)}L${r1(cx + c * l)} ${r1(cy + s * l)}L${r1(cx - px)} ${r1(cy - py)}Z" fill="${k % 4 === 0 ? TINTA : '#d8c8a0'}" fill-opacity="0.9" stroke="${TINTA}" stroke-width="0.8"/>`);
  }
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  ${defs.join('')}
  <filter id="borra" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
  <filter id="borra1"><feGaussianBlur stdDeviation="3"/></filter>
  <filter id="mao" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="r"/><feDisplacementMap in="SourceGraphic" in2="r" scale="3.2" xChannelSelector="R" yChannelSelector="G"/></filter>
  <filter id="fade" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="20"/></filter>
  <mask id="miolo" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect x="0" y="0" width="${W}" height="${H}" fill="black"/><rect x="62" y="56" width="${W - 124}" height="${H - 112}" fill="white" filter="url(#fade)"/></mask>
</defs>
<g mask="url(#miolo)"><g filter="url(#mao)">
${lavagens.join('\n')}
${ink.join('\n')}
</g></g></svg>`;
const camada = await sharp(Buffer.from(svg), { density: 72 }).png().toBuffer();
await sharp(papel, { raw: { width: W, height: H, channels: 3 } })
  .composite([{ input: camada, blend: 'multiply' }])
  .webp({ quality: 90 })
  .toFile(`${SAIDA}/cratera.webp`);

console.log(`cratera: ${arvores.length} plantas, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
