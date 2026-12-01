#!/usr/bin/env node
/**
 * Remove fundo liso (branco, cinza, gradiente suave) de um retrato, a partir das bordas.
 * Uso: node scripts/recortar.mjs <imagem> <saida.webp> [tolerancia=34]
 * Ex.:  node scripts/recortar.mjs "vault/Imagens/Mesa/kael Capuz serio.png" public/recortes/kael.webp
 * Serve para fundos lisos; para fundos complexos, gere a imagem já com transparência.
 */
import sharp from 'sharp';

const [, , input, output, tolArg] = process.argv;
if (!input || !output) {
  console.error('uso: node scripts/recortar.mjs <imagem> <saida.webp> [tolerancia]');
  process.exit(1);
}
const TOL = Number(tolArg ?? 34); // distância máxima até a cor de fundo das bordas
const STEP = 9; // diferença máxima entre vizinhos (acompanha gradientes)

const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;
const px = (i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// cor de fundo = mediana das bordas
const border = [];
for (let x = 0; x < w; x += 2) border.push(px(x), px((h - 1) * w + x));
for (let y = 0; y < h; y += 2) border.push(px(y * w), px(y * w + w - 1));
const med = [0, 1, 2].map((c) => border.map((p) => p[c]).sort((a, b) => a - b)[border.length >> 1]);

const bg = new Uint8Array(w * h);
const queue = new Int32Array(w * h);
let qh = 0;
let qt = 0;
const seed = (i) => {
  if (!bg[i] && dist(px(i), med) < TOL) {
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
  const c = px(i);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    const j = ny * w + nx;
    if (bg[j]) continue;
    const p = px(j);
    if (dist(p, c) < STEP && dist(p, med) < TOL * 1.6) {
      bg[j] = 1;
      queue[qt++] = j;
    }
  }
}

// alfa com borda suave (1px de transição)
const out = Buffer.from(data);
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (bg[i]) {
      out[i * 4 + 3] = 0;
      continue;
    }
    let n = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && bg[ny * w + nx]) n++;
    }
    if (n) out[i * 4 + 3] = Math.round(255 * (1 - n * 0.2));
  }
}
await sharp(out, { raw: { width: w, height: h, channels: 4 } })
  .resize({ height: Math.min(h, 1600), withoutEnlargement: true })
  .webp({ quality: 88, alphaQuality: 90 })
  .toFile(output);
console.log(`recorte → ${output} (fundo ${med.join(',')}, ${((qt / (w * h)) * 100).toFixed(0)}% removido)`);
