#!/usr/bin/env node
/**
 * Prepara os retratos das Filhas do Maestro a partir das imagens que o Mestre mandou.
 * Uso: node scripts/filhas.mjs <pasta-com-as-imagens> [saida=public/recortes/filhas]
 *
 * Três tratamentos:
 *  - silhueta: silhueta preta em fundo claro (com ou sem contorno colorido). Vira tinta pura
 *    com alfa; o contorno é desenhado pelo site (luz fria atrás, ciano quando em foco).
 *  - fundo: retrato em fundo liso (cinza, gradiente). Recorte a partir das bordas e só a
 *    maior mancha fica (some assinatura solta no fundo).
 *  - luz: pintura escura em fundo claro/colorido. Fica o que é escuro ou vermelho, as bordas
 *    da tela se desfazem e os olhos vermelhos saem numa camada própria (<id>-brilho.webp).
 *
 * Saída: <id>.webp em tela fixa (LARGURA × ALTURA), figura apoiada no chão e centralizada,
 * para todas ficarem na mesma escala no retrato de família.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [, , srcDir, outArg] = process.argv;
if (!srcDir) {
  console.error('uso: node scripts/filhas.mjs <pasta-com-as-imagens> [saida]');
  process.exit(1);
}
const outDir = outArg ?? 'public/recortes/filhas';
const LARGURA = 1050;
const ALTURA = 1400;

/** ordem do Mestre: Filha 1..5 ainda sem nome ocupam da terceira à sétima nota */
const FILHAS = [
  { id: 'sonata', arquivo: 'Sonata.jpeg', modo: 'fundo' },
  {
    id: 'resonance',
    arquivo: 'Resonance.jpeg',
    modo: 'luz',
    // rosto e cabelo, cabelo descendo, mão
    protege: [
      [0.505, 0.27, 0.13, 0.12],
      [0.45, 0.42, 0.1, 0.15],
      [0.575, 0.44, 0.045, 0.04],
    ],
  },
  { id: 'filha-3', arquivo: 'Filha 1.jpeg', modo: 'silhueta', escala: 0.95 },
  { id: 'filha-4', arquivo: 'Filha 2.jpeg', modo: 'silhueta' },
  { id: 'filha-5', arquivo: 'Filha 3.jpeg', modo: 'silhueta' },
  { id: 'filha-6', arquivo: 'Filha 4.jpeg', modo: 'silhueta' },
  { id: 'filha-7', arquivo: 'Filha 5.jpeg', modo: 'silhueta', escala: 0.97 },
];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

async function load(file) {
  const { data, info } = await sharp(file).rotate().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { rgb: data, w: info.width, h: info.height };
}

/** silhueta preta: alfa pela escuridão (preto fica, branco e contorno dourado somem) */
function silhueta({ rgb, w, h }) {
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const m = Math.max(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
    const a = 1 - smooth(48, 132, m);
    out[i * 4] = 6;
    out[i * 4 + 1] = 6;
    out[i * 4 + 2] = 8;
    out[i * 4 + 3] = Math.round(a * 255);
  }
  return limparManchas(out, w, h, 0.002);
}

/**
 * fundo liso: o gradiente do fundo é modelado por uma superfície quadrática ajustada nas
 * bordas; é fundo o que está perto dela e ligado às bordas. Tecidos frios (azulados) contam
 * como figura mesmo quando o cinza é parecido.
 */
function fundo({ rgb, w, h }, TOL = 19) {
  const model = ajustarFundo(rgb, w, h);
  const score = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const m = model(x, y);
      const r = rgb[i * 3];
      const g = rgb[i * 3 + 1];
      const b = rgb[i * 3 + 2];
      const frio = Math.max(0, b - r - (m[2] - m[0])) * 2.2;
      score[i] = Math.hypot(r - m[0], g - m[1], b - m[2]) + frio;
    }
  }
  const bg = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let qh = 0;
  let qt = 0;
  const seed = (i) => {
    if (!bg[i] && score[i] < TOL) {
      bg[i] = 1;
      queue[qt++] = i;
    }
  };
  for (let x = 0; x < w; x++) seed(x), seed((h - 1) * w + x);
  for (let y = 0; y < h; y++) seed(y * w), seed(y * w + w - 1);
  while (qh < qt) {
    const i = queue[qh++];
    const x = i % w;
    const y = (i / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (!bg[j] && score[j] < TOL) {
        bg[j] = 1;
        queue[qt++] = j;
      }
    }
  }
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    out[i * 4] = rgb[i * 3];
    out[i * 4 + 1] = rgb[i * 3 + 1];
    out[i * 4 + 2] = rgb[i * 3 + 2];
    out[i * 4 + 3] = bg[i] ? 0 : 255;
  }
  // vãos fechados (entre braço, chapéu e capa): fundo que não toca a borda
  const vazio = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) vazio[i * 4 + 3] = !bg[i] && score[i] < TOL ? 255 : 0;
  const { label, sizes } = componentes(vazio, w, h, 128);
  for (let i = 0; i < w * h; i++) if (label[i] && sizes[label[i]] > w * h * 0.0015) bg[i] = 1, (out[i * 4 + 3] = 0);
  // franja: até 3px da borda, o alfa segue a distância até o fundo (tira o halo cinza)
  let anel = bg;
  for (let passo = 0; passo < 3; passo++) {
    const prox = new Uint8Array(anel);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (anel[i]) continue;
        if (anel[i - 1] || anel[i + 1] || anel[i - w] || anel[i + w]) {
          prox[i] = 1;
          out[i * 4 + 3] = Math.min(out[i * 4 + 3], Math.round(255 * smooth(TOL * 0.9, TOL * 2.6, score[i])));
        }
      }
    }
    anel = prox;
  }
  const limpo = maiorMancha(out, w, h);
  return suavizarBorda(limpo, w, h);
}

/** superfície quadrática (por canal) ajustada nas faixas da borda, descartando o que destoa */
function ajustarFundo(rgb, w, h) {
  const pts = [];
  const faixa = 6;
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      if (x < faixa || y < faixa || x >= w - faixa || y >= h - faixa) pts.push([x / w, y / h, (y * w + x) * 3]);
    }
  }
  const termos = (u, v) => [1, u, v, u * u, u * v, v * v];
  let usar = pts;
  let coef = [];
  for (let it = 0; it < 3; it++) {
    coef = [0, 1, 2].map((c) => minimosQuadrados(usar.map(([u, v]) => termos(u, v)), usar.map((p) => rgb[p[2] + c])));
    const res = usar.map(([u, v, k]) => {
      const t = termos(u, v);
      return Math.hypot(...[0, 1, 2].map((c) => rgb[k + c] - t.reduce((s, a, j) => s + a * coef[c][j], 0)));
    });
    const sd = Math.sqrt(res.reduce((s, r) => s + r * r, 0) / res.length);
    usar = usar.filter((_, i) => res[i] < Math.max(6, sd * 2));
  }
  return (x, y) => {
    const t = termos(x / w, y / h);
    return [0, 1, 2].map((c) => t.reduce((s, a, j) => s + a * coef[c][j], 0));
  };
}

function minimosQuadrados(A, b) {
  const n = A[0].length;
  const M = Array.from({ length: n }, () => new Array(n + 1).fill(0));
  for (let r = 0; r < A.length; r++) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) M[i][j] += A[r][i] * A[r][j];
      M[i][n] += A[r][i] * b[r];
    }
  }
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    [M[i], M[p]] = [M[p], M[i]];
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const f = M[k][i] / M[i][i];
      for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/**
 * pintura escura: fica o escuro e o vermelho; o dourado some; as bordas da tela se desfazem
 * num retângulo arredondado. `protege` = elipses (u, v, rx, ry em fração da imagem) onde
 * o claro também fica (rosto, cabelo, mãos), menos o dourado.
 */
function luz({ rgb, w, h }, protege = []) {
  const out = Buffer.alloc(w * h * 4);
  const brilho = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const r = rgb[i * 3];
      const g = rgb[i * 3 + 1];
      const b = rgb[i * 3 + 2];
      const u = x / w;
      const v = y / h;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const vermelho = clamp((r - Math.max(g, b) * 1.6 - 30) / 90);
      const dourado = smooth(40, 90, Math.min(r, g) - b) * smooth(90, 150, r);
      let p = 0;
      for (const [cu, cv, ru, rv] of protege) {
        const d = Math.hypot((u - cu) / ru, (v - cv) / rv);
        p = Math.max(p, 1 - smooth(0.7, 1, d));
      }
      let a = Math.max(1 - smooth(46, 104, lum), vermelho, p * (1 - dourado));
      // borda: retângulo arredondado que vira névoa
      const q = Math.pow(Math.pow(Math.abs(2 * u - 1), 4) + Math.pow(Math.abs(2 * v - 1.04), 4), 0.25);
      const borda = 1 - smooth(0.58, 0.98, q);
      a *= borda;
      out[i * 4] = r;
      out[i * 4 + 1] = g;
      out[i * 4 + 2] = b;
      out[i * 4 + 3] = Math.round(a * 255);
      // camada de brilho: só os olhos
      const e = vermelho * borda;
      brilho[i * 4] = 255;
      brilho[i * 4 + 1] = Math.round(36 + 40 * e);
      brilho[i * 4 + 2] = 48;
      brilho[i * 4 + 3] = Math.round(clamp(e * 1.4) * 255);
    }
  }
  return { out, brilho };
}

/** remove manchas pequenas (ruído do JPEG) que não tocam a figura principal */
function limparManchas(buf, w, h, frac) {
  const { label, sizes } = componentes(buf, w, h, 24);
  const min = w * h * frac;
  for (let i = 0; i < w * h; i++) if (label[i] && sizes[label[i]] < min) buf[i * 4 + 3] = 0;
  return buf;
}

function maiorMancha(buf, w, h) {
  const { label, sizes } = componentes(buf, w, h, 128);
  let best = 1;
  for (let k = 1; k < sizes.length; k++) if (sizes[k] > sizes[best]) best = k;
  for (let i = 0; i < w * h; i++) if (label[i] !== best) buf[i * 4 + 3] = 0;
  return buf;
}

function componentes(buf, w, h, thr) {
  const label = new Int32Array(w * h);
  const sizes = [0];
  const stack = new Int32Array(w * h);
  let n = 0;
  for (let s = 0; s < w * h; s++) {
    if (label[s] || buf[s * 4 + 3] < thr) continue;
    n++;
    let sp = 0;
    let size = 0;
    stack[sp++] = s;
    label[s] = n;
    while (sp) {
      const i = stack[--sp];
      size++;
      const x = i % w;
      const y = (i / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (label[j] || buf[j * 4 + 3] < thr) continue;
        label[j] = n;
        stack[sp++] = j;
      }
    }
    sizes.push(size);
  }
  return { label, sizes };
}

/** borda de 1px meio transparente, para não serrilhar */
function suavizarBorda(buf, w, h) {
  const a = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = buf[i * 4 + 3];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!a[i]) continue;
      let n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || !a[ny * w + nx]) n++;
      }
      if (n) buf[i * 4 + 3] = Math.round(255 * (1 - n * 0.22));
    }
  }
  return buf;
}

function caixa(buf, w, h) {
  let x0 = w;
  let y0 = h;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (buf[(y * w + x) * 4 + 3] > 10) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** recorta na caixa da figura e assenta no chão de uma tela fixa */
async function assentar(buf, w, h, box, escala, nitidez, qualidade = 82) {
  const alvoH = Math.round(ALTURA * 0.985 * escala);
  const s = Math.min(alvoH / box.height, (LARGURA * 0.99) / box.width);
  const fw = Math.round(box.width * s);
  const fh = Math.round(box.height * s);
  let img = sharp(buf, { raw: { width: w, height: h, channels: 4 } })
    .extract(box)
    .resize(fw, fh, { kernel: 'lanczos3' });
  if (nitidez && s > 1.2) img = img.sharpen({ sigma: 0.7 });
  const fig = await img.png().toBuffer();
  return sharp({ create: { width: LARGURA, height: ALTURA, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: fig, left: Math.round((LARGURA - fw) / 2), top: ALTURA - fh }])
    .webp({ quality: qualidade, alphaQuality: 90, effort: 6 });
}

await fs.mkdir(outDir, { recursive: true });
for (const f of FILHAS) {
  const file = path.join(srcDir, f.arquivo);
  const src = await load(file);
  const { w, h } = src;
  let buf;
  let brilho = null;
  if (f.modo === 'silhueta') buf = silhueta(src);
  else if (f.modo === 'fundo') buf = fundo(src);
  else ({ out: buf, brilho } = luz(src, f.protege));
  const box = caixa(buf, w, h);
  const escala = f.escala ?? 1;
  const nitidez = f.modo !== 'silhueta';
  // pintura tem ruído e pesa: qualidade menor não aparece no tamanho em que é vista
  const qualidade = f.modo === 'luz' ? 72 : 82;
  await (await assentar(buf, w, h, box, escala, nitidez, qualidade)).toFile(path.join(outDir, `${f.id}.webp`));
  if (brilho) {
    await (await assentar(brilho, w, h, box, escala, false)).toFile(path.join(outDir, `${f.id}-brilho.webp`));
  }
  console.log(`${f.id.padEnd(10)} ${f.modo.padEnd(9)} ${w}×${h} → figura ${box.width}×${box.height} (${(box.width / box.height).toFixed(2)})`);
}
