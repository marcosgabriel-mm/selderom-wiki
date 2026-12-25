#!/usr/bin/env node
/**
 * Prepara as silhuetas das Filhas do Maestro ainda não reveladas, a partir das imagens que o Mestre mandou.
 * Uso: node scripts/filhas.mjs <pasta-com-as-imagens> [saida=public/recortes/filhas]
 * A imagem é uma silhueta preta em fundo claro (com ou sem contorno colorido): vira tinta pura com alfa.
 * O contorno claro é desenhado depois, por scripts/lib/assar.ts. Sonata e Resonance têm arte própria: scripts/nanquim.mjs.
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
  { id: 'filha-3', arquivo: 'Filha 1.jpeg', escala: 0.95 },
  { id: 'filha-4', arquivo: 'Filha 2.jpeg' },
  { id: 'filha-5', arquivo: 'Filha 3.jpeg' },
  { id: 'filha-6', arquivo: 'Filha 4.jpeg' },
  { id: 'filha-7', arquivo: 'Filha 5.jpeg', escala: 0.97 },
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

/** remove manchas pequenas (ruído do JPEG) que não tocam a figura principal */
function limparManchas(buf, w, h, frac) {
  const { label, sizes } = componentes(buf, w, h, 24);
  const min = w * h * frac;
  for (let i = 0; i < w * h; i++) if (label[i] && sizes[label[i]] < min) buf[i * 4 + 3] = 0;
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
async function assentar(buf, w, h, box, escala) {
  const s = Math.min((ALTURA * 0.985 * escala) / box.height, (LARGURA * 0.99) / box.width);
  const fw = Math.round(box.width * s);
  const fh = Math.round(box.height * s);
  const fig = await sharp(buf, { raw: { width: w, height: h, channels: 4 } }).extract(box).resize(fw, fh, { kernel: 'lanczos3' }).png().toBuffer();
  return sharp({ create: { width: LARGURA, height: ALTURA, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: fig, left: Math.round((LARGURA - fw) / 2), top: ALTURA - fh }])
    .webp({ quality: 82, alphaQuality: 90, effort: 6 });
}

await fs.mkdir(outDir, { recursive: true });
for (const f of FILHAS) {
  const src = await load(path.join(srcDir, f.arquivo));
  const { w, h } = src;
  const buf = silhueta(src);
  const box = caixa(buf, w, h);
  await (await assentar(buf, w, h, box, f.escala ?? 1)).toFile(path.join(outDir, `${f.id}.webp`));
  console.log(`${f.id.padEnd(10)} ${w}×${h} → figura ${box.width}×${box.height} (${(box.width / box.height).toFixed(2)})`);
}
