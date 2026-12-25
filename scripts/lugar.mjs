#!/usr/bin/env node
/**
 * Transforma a arte de um lugar (vault) numa sala em 3D onde a câmera entra: /lugares/<id>.
 * Uso: node scripts/lugar.mjs <id> [--debug <png>]
 *
 * Saída em public/lugares/<id>/:
 *  - cor.webp   a arte em tinta e aguada: ampliada, alisada em manchas e com as linhas refeitas a nanquim.
 *               É o que deixa imagem pequena (736 px) aguentar tela cheia, e todo lugar com a mesma mão.
 *  - malha.bin  a profundidade da cena, medida à mão em LUGARES: o ponto de fuga, as paredes, o chão, o teto e as peças
 *               soltas (o órgão, a escada). Cabeçalho de 8 Uint16 (ver gravarMalha) e, por vértice, 1/z em Uint16.
 *  - parede-N.webp e malha-N.bin   o que se vê ao virar para a direita (1), para trás (2) e para a esquerda (3).
 *  - os objetos da cena (recortes de outras artes do vault), quando o lugar tem.
 *
 * A sala vale para quem olha do ponto de vista do pintor: z = 1 é a borda da imagem. Para os lados a arte se repete espelhada.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import * as compor from './lib/paredes.mjs';
import { A as ALTO, L as LARGO, skrarag } from './lib/skrarag.mjs';

const MESA = 'vault/Imagens/Mesa/';
/** medidas em pixels da arte original */
const LUGARES = {
  igreja: {
    arte: 'A igreja de solis.jpg',
    fuga: [368, 677],
    /** meia largura da nave na borda da imagem, altura do teto, z do fundo; chão: [y, z] num ponto conhecido */
    parede: 368,
    teto: 1280,
    fundo: 2.7,
    chao: [850, 1.6],
    pecas: [
      // o órgão, pendurado no meio da nave
      { z: 2.05, borda: 10, pontos: [[368, 284], [392, 318], [425, 372], [440, 412], [462, 440], [464, 566], [414, 562], [404, 512], [330, 512], [312, 560], [270, 562], [270, 440], [288, 408], [310, 372], [344, 318]] },
      // o altar e as cortinas
      { z: 2.3, borda: 14, pontos: [[262, 652], [474, 652], [470, 690], [446, 760], [440, 796], [296, 796], [288, 760], [266, 690]] },
      // os pilares da escada e os bancos da frente
      { z: 1.36, borda: 6, pontos: [[232, 806], [276, 806], [282, 920], [226, 920]] },
      { z: 1.36, borda: 6, pontos: [[468, 806], [506, 806], [512, 920], [462, 920]] },
      // os balcões, que avançam sobre a nave
      { z: 0.92, borda: 26, pontos: [[-80, 52], [0, 56], [70, 72], [104, 120], [96, 172], [0, 176], [-80, 180]] },
      { z: 1.3, borda: 22, pontos: [[60, 188], [130, 200], [148, 262], [110, 300], [50, 288]] },
      { z: 0.92, borda: 26, pontos: [[816, 34], [736, 40], [660, 84], [622, 130], [640, 184], [736, 176], [816, 180]] },
      { z: 1.3, borda: 22, pontos: [[676, 190], [606, 206], [584, 262], [628, 306], [690, 284]] },
    ],
    vulto: true,
    /** o que se vê ao virar: à direita, atrás e à esquerda (scripts/lib/paredes.mjs) */
    paredes: [{ tipo: 'vitral', janela: 'A cupula do sol.jpg' }, { tipo: 'porta', janela: 'A cupula do sol.jpg' }, { tipo: 'altar' }],
    objetos: [
      { id: 'orbe', arte: 'Orbe verde.png', largura: 360, circulo: [271, 282, 198] },
      { id: 'pedra', arte: 'Fragmento do Tenebriun.jpg', largura: 300, pontos: [[280, 30], [292, 60], [330, 150], [372, 238], [414, 306], [416, 344], [388, 392], [318, 486], [292, 513], [272, 512], [236, 462], [188, 400], [146, 330], [150, 310], [180, 262], [206, 200], [246, 100], [268, 42]] },
      { id: 'lampiao', arte: 'Lampião com almas.png', largura: 420, pontos: [[318, 104], [327, 40], [336, 104], [343, 42], [351, 106], [364, 38], [375, 104], [392, 92], [388, 72], [402, 50], [412, 62], [406, 84], [440, 86], [446, 44], [437, 38], [440, 28], [467, 40], [462, 84], [466, 122], [503, 76], [486, 126], [530, 84], [540, 90], [514, 142], [507, 152], [508, 182], [499, 192], [494, 250], [486, 372], [540, 376], [520, 394], [490, 404], [438, 405], [433, 438], [410, 447], [378, 440], [364, 448], [356, 480], [346, 480], [338, 512], [324, 514], [325, 474], [317, 438], [300, 428], [290, 404], [268, 414], [263, 380], [271, 362], [240, 350], [207, 320], [212, 306], [270, 330], [276, 300], [282, 240], [299, 204], [312, 160], [308, 148], [314, 132], [309, 112]] },
    ],
  },
};

const [, , id, ...resto] = process.argv;
const L = LUGARES[id];
if (!L) {
  console.error(`uso: node scripts/lugar.mjs <${Object.keys(LUGARES).join('|')}> [--debug <png>]`);
  process.exit(1);
}
const saida = `public/lugares/${id}`;
await fs.mkdir(saida, { recursive: true });

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const { width: W, height: H } = await sharp(MESA + L.arte).metadata();

// ---------------------------------------------------------------- a arte em tinta
/** Kuwahara: cada ponto vira a média do quadrante mais liso em volta. Some o ruído, ficam manchas de aguada. */
function manchas(rgb, w, h, r) {
  const n = (w + 1) * (h + 1);
  const somas = [0, 1, 2, 3].map(() => new Float64Array(n)); // r, g, b, luz²
  const luz = [new Float64Array(n)];
  for (let y = 0; y < h; y++) {
    const linha = [0, 0, 0, 0, 0];
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const l = rgb[i] * 0.3 + rgb[i + 1] * 0.59 + rgb[i + 2] * 0.11;
      linha[0] += rgb[i];
      linha[1] += rgb[i + 1];
      linha[2] += rgb[i + 2];
      linha[3] += l * l;
      linha[4] += l;
      const k = (y + 1) * (w + 1) + x + 1;
      for (let c = 0; c < 4; c++) somas[c][k] = somas[c][k - w - 1] + linha[c];
      luz[0][k] = luz[0][k - w - 1] + linha[4];
    }
  }
  const area = (s, x0, y0, x1, y1) => s[y1 * (w + 1) + x1] - s[y0 * (w + 1) + x1] - s[y1 * (w + 1) + x0] + s[y0 * (w + 1) + x0];
  const out = new Uint8ClampedArray(rgb.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let [pr, pg, pb, pt] = [0, 0, 0, 0];
      for (let q = 0; q < 4; q++) {
        const x0 = Math.max(0, q & 1 ? x : x - r);
        const x1 = Math.min(w, (q & 1 ? x + r : x) + 1);
        const y0 = Math.max(0, q & 2 ? y : y - r);
        const y1 = Math.min(h, (q & 2 ? y + r : y) + 1);
        const a = (x1 - x0) * (y1 - y0);
        const m = area(luz[0], x0, y0, x1, y1) / a;
        const v = Math.max(0, area(somas[3], x0, y0, x1, y1) / a - m * m);
        // peso pela lisura, em vez de escolher um só: sem isso as manchas ficam quadradas
        const peso = 1 / (1 + v * v * 0.02);
        pr += (area(somas[0], x0, y0, x1, y1) / a) * peso;
        pg += (area(somas[1], x0, y0, x1, y1) / a) * peso;
        pb += (area(somas[2], x0, y0, x1, y1) / a) * peso;
        pt += peso;
      }
      const i = (y * w + x) * 3;
      out[i] = pr / pt;
      out[i + 1] = pg / pt;
      out[i + 2] = pb / pt;
    }
  return out;
}

/** Nanquim: diferença de dois desfoques (XDoG). 1 = papel, 0 = traço. */
async function traco(cinza, w, h, sigma, forca, corte) {
  const des = (s) => sharp(Buffer.from(cinza), { raw: { width: w, height: h, channels: 1 } }).blur(s).toColourspace('b-w').raw().toBuffer();
  const [a, b] = await Promise.all([des(sigma), des(sigma * 1.6)]);
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) {
    const d = (a[i] - b[i]) / 255;
    out[i] = d > -corte ? 1 : 1 + Math.tanh((d + corte) * forca);
  }
  return out;
}

async function tinta(arquivo, w, h, { cor = 0.8 } = {}) {
  const { data } = await sharp(arquivo).removeAlpha().resize(w, h, { kernel: 'lanczos3', fit: 'fill' }).sharpen({ sigma: 1.4 }).raw().toBuffer({ resolveWithObject: true });
  const m = manchas(data, w, h, 3);
  const cinza = new Uint8Array(w * h);
  for (let i = 0; i < cinza.length; i++) cinza[i] = m[i * 3] * 0.3 + m[i * 3 + 1] * 0.59 + m[i * 3 + 2] * 0.11;
  const [fino, grosso] = await Promise.all([traco(cinza, w, h, 0.9, 26, 0.012), traco(cinza, w, h, 2.4, 18, 0.03)]);
  const out = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const l = cinza[i] / 255;
    // a linha pesa mais nos meios-tons; na luz forte ela some, como tinta sobre papel queimado de sol
    const t = 1 - (1 - Math.min(fino[i] * 0.55 + 0.45, grosso[i])) * (0.85 - 0.6 * smooth(0.6, 0.95, l));
    // o detalhe original volta um pouco por cima das manchas
    for (let c = 0; c < 3; c++) {
      const v = m[i * 3 + c] * 0.62 + data[i * 3 + c] * 0.38;
      out[i * 3 + c] = clamp((cinza[i] + (v - cinza[i]) * cor) * t, 0, 255);
    }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 3 } });
}

const ESCALA = Math.min(2, 1472 / W);
const [cw, ch] = [Math.round(W * ESCALA), Math.round(H * ESCALA)];
const cor = await tinta(MESA + L.arte, cw, ch);
await cor.clone().webp({ quality: 82, smartSubsample: true }).toFile(`${saida}/cor.webp`);

// ---------------------------------------------------------------- a sala
const PASSO = 5;
const MARGEM = Math.round((W * 0.75) / PASSO) * PASSO; // quanto a sala continua para cada lado, espelhada

/** distância com sinal até um polígono (positiva dentro) */
function dentro(pts, x, y) {
  let d = Infinity;
  let sim = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) sim = !sim;
    const [ex, ey, wx, wy] = [xj - xi, yj - yi, x - xi, y - yi];
    const k = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
    d = Math.min(d, Math.hypot(wx - ex * k, wy - ey * k));
  }
  return sim ? d : -d;
}
const chaoK = L.chao[1] * (L.chao[0] - L.fuga[1]);
/** 1/z da sala vazia: paredes, chão, teto e fundo, com os cantos arredondados como numa abóbada */
function sala(x, y) {
  const lado = Math.abs(x - L.fuga[0]) / L.parede;
  const alto = y < L.fuga[1] ? (L.fuga[1] - y) / L.teto : (y - L.fuga[1]) / chaoK;
  const p = y < L.fuga[1] ? 5 : 12;
  return (lado ** p + alto ** p + (1 / L.fundo) ** p) ** (1 / p);
}
/** 1/z num ponto da arte, com as peças soltas */
function campo(x, y) {
  let d = sala(x, y);
  // as peças também se repetem no espelho, com a mesma folga em relação à parede
  const ex = x < 0 ? -x : x > W ? 2 * W - x : x;
  for (const p of L.pecas) {
    const k = smooth(0, p.borda, dentro(p.pontos, ex, y));
    if (!k) continue;
    const alvo = ex === x ? 1 / p.z : (d * (1 / p.z)) / sala(ex, y);
    d += (Math.max(d, alvo) - d) * k;
  }
  return d;
}
/** Cabeçalho: colunas, linhas, passo, margem, largura e altura da arte, ponto de fuga. Depois, 1/z por vértice. */
async function gravarMalha(arquivo, { w, h, fx, fy, passo }, fundo) {
  const nx = Math.round((w + MARGEM * 2) / passo) + 1;
  const ny = Math.round(h / passo) + 1;
  const malha = new Uint16Array(8 + nx * ny);
  malha.set([nx, ny, passo, MARGEM, w, h, fx, fy]);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) malha[8 + j * nx + i] = Math.round(clamp(fundo(i * passo - MARGEM, j * passo) / 4) * 65535);
  await fs.writeFile(`${saida}/${arquivo}`, Buffer.from(malha.buffer));
  return { malha, nx, ny };
}
const { malha, nx, ny } = await gravarMalha('malha.bin', { w: W, h: H, fx: L.fuga[0], fy: L.fuga[1], passo: PASSO }, campo);

// ---------------------------------------------------------------- as paredes em volta: 1 à direita, 2 atrás, 3 à esquerda
await Promise.all(
  (L.paredes ?? []).map(async (p, i) => {
    const c = await compor[p.tipo](MESA + L.arte, p.janela && MESA + p.janela, cw, L.fuga[1]);
    const mapa = await tinta(c.png, c.w, c.h);
    await mapa.webp({ quality: 80, smartSubsample: true }).toFile(`${saida}/parede-${i + 1}.webp`);
    // a parede é a arte dobrada: a profundidade de cada ponto é a do lugar de onde ele veio
    const k = (c.k * W) / cw;
    const [w, h, fy] = [W, Math.round((c.h * W) / cw), Math.round((c.horizonte * W) / cw)];
    await gravarMalha(`malha-${i + 1}.bin`, { w, h, fx: w / 2, fy, passo: 8 }, (x, y) => {
      const d = campo(c.dobra + (c.sinal * Math.abs(x - w / 2)) / k, y / k);
      if (!c.painel) return d;
      // o arco do fundo fica de pé, num plano só
      const [meia, topo, base] = c.painel.map((v) => (v * W) / cw);
      const t = smooth(0, 14, Math.min(meia - Math.abs(x - w / 2), y - topo, base - y));
      return d + (1 / 2.35 - d) * t;
    });
  }),
);

// ---------------------------------------------------------------- os objetos
for (const o of L.objetos ?? []) {
  const { width: ow, height: oh } = await sharp(MESA + o.arte).metadata();
  const forma = o.circulo ? `<circle cx="${o.circulo[0]}" cy="${o.circulo[1]}" r="${o.circulo[2]}" fill="#fff"/>` : `<polygon points="${o.pontos.map((p) => p.join(',')).join(' ')}" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>`;
  const mascara = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${ow}" height="${oh}">${forma}</svg>`)).blur(0.8).extractChannel(3).toBuffer();
  const base = await (await tinta(MESA + o.arte, ow, oh, { cor: 0.95 })).png().toBuffer();
  const junto = await sharp(base).joinChannel(mascara).png().toBuffer();
  await sharp(junto).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).resize({ width: o.largura, withoutEnlargement: true }).webp({ quality: 86 }).toFile(`${saida}/${o.id}.webp`);
}

// ---------------------------------------------------------------- quem estava lá dentro
if (L.vulto) {
  // vermelho = mapa de luz, verde = olhos, alfa = silhueta. O leve borrão de aguada junta as peças
  const d = skrarag();
  const canal = (svg, borra) => sharp(svg).blur(borra).extractChannel(3).raw().toBuffer();
  const [figura, corpo, olhos] = await Promise.all([sharp(d.figura).flatten({ background: '#000' }).blur(0.7).removeAlpha().extractChannel(0).raw().toBuffer(), canal(d.corpo, 0.8), canal(d.olhos, 1)]);
  const px = Buffer.alloc(LARGO * ALTO * 4);
  for (let i = 0; i < LARGO * ALTO; i++) {
    px[i * 4] = figura[i];
    px[i * 4 + 1] = olhos[i];
    px[i * 4 + 3] = corpo[i];
  }
  await sharp(px, { raw: { width: LARGO, height: ALTO, channels: 4 } }).resize({ width: 640 }).webp({ quality: 84, alphaQuality: 90, exact: true }).toFile(`${saida}/vulto.webp`);
}

const iDebug = resto.indexOf('--debug');
if (iDebug >= 0) {
  const px = Buffer.alloc(nx * ny);
  for (let k = 0; k < px.length; k++) px[k] = clamp((malha[8 + k] / 65535) * 4 * 0.6) * 255;
  const prof = await sharp(px, { raw: { width: nx, height: ny, channels: 1 } }).resize(nx * 3, ny * 3).toColourspace('srgb').png().toBuffer();
  const obj = await Promise.all((L.objetos ?? []).map(async (o, i) => ({ input: await sharp(`${saida}/${o.id}.webp`).resize(190, 190, { fit: 'inside' }).png().toBuffer(), left: 20 + i * 200, top: ny * 3 + 10 })));
  await sharp({ create: { width: nx * 3 + 900, height: ny * 3 + 200, channels: 3, background: '#6b6760' } })
    .composite([{ input: prof, left: 0, top: 0 }, { input: await cor.clone().png().toBuffer().then((b) => sharp(b).resize({ height: ny * 3 + 200, width: 900, fit: 'inside' }).toBuffer()), left: nx * 3, top: 0 }, ...obj])
    .jpeg({ quality: 90 })
    .toFile(path.resolve(resto[iDebug + 1]));
}
for (const f of await fs.readdir(saida)) console.log(f, Math.round((await fs.stat(`${saida}/${f}`)).size / 1024) + ' KB');
