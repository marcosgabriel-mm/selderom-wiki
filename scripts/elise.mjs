#!/usr/bin/env node
/**
 * Elise em tinta. A única imagem dela no vault tem 116×343 px: ampliada, vira borrão.
 * Aqui ela é ampliada, separada do fundo e reduzida a cinco tons com borda macia, como nanquim chapado.
 * Uso: node scripts/elise.mjs      → public/recortes/elise/figura.webp (da cabeça à barra da saia)
 * Quando houver arte nova, troque o arquivo e apague este script.
 */
import fs from 'node:fs';
import sharp from 'sharp';

const K = 8;
const origem = 'vault/Imagens/Mesa/Elise.png';
const { width: w0, height: h0 } = await sharp(origem).metadata();
const W = w0 * K;
const H = h0 * K;
const { data: rgb } = await sharp(origem).removeAlpha().resize(W, H, { kernel: 'lanczos3' }).blur(K * 0.42).raw().toBuffer({ resolveWithObject: true });

const suave = (v, a, b) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// fundo: tudo que é da cor do canto e se liga a ele, mais o vão do braço (o pescoço tem a mesma cor e fica)
const canto = [0, 1, 2].map((c) => rgb[(4 * W + 4) * 3 + c]);
const longe = (i) => Math.hypot(rgb[i * 3] - canto[0], rgb[i * 3 + 1] - canto[1], rgb[i * 3 + 2] - canto[2]);
const fundo = new Uint8Array(W * H);
const sementes = [
  [4, 4],
  [W - 4, 4],
  [4, H - 4],
  [W - 4, H - 4],
  [Math.round(W * 0.635), Math.round(H * 0.352)],
];
const fila = sementes.map(([x, y]) => y * W + x);
while (fila.length) {
  const i = fila.pop();
  if (fundo[i] || longe(i) > 30) continue;
  fundo[i] = 1;
  const x = i % W;
  if (x > 0) fila.push(i - 1);
  if (x < W - 1) fila.push(i + 1);
  if (i >= W) fila.push(i - W);
  if (i < W * (H - 1)) fila.push(i + W);
}
const { data: borda } = await sharp(Buffer.from(fundo.map((v) => (v ? 0 : 255))), { raw: { width: W, height: H, channels: 1 } })
  .blur(K * 0.55)
  .toColourspace('b-w')
  .raw()
  .toBuffer({ resolveWithObject: true });

// [valor na imagem, tom de tinta]
const NIVEIS = [
  [0, 10],
  [58, 38],
  [112, 104],
  [182, 196],
  [232, 236],
];
const saida = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H; i++) {
  const v = rgb[i * 3] * 0.3 + rgb[i * 3 + 1] * 0.59 + rgb[i * 3 + 2] * 0.11;
  let t = NIVEIS[0][1];
  for (let n = 1; n < NIVEIS.length; n++) {
    const meio = (NIVEIS[n - 1][0] + NIVEIS[n][0]) / 2;
    t += (NIVEIS[n][1] - NIVEIS[n - 1][1]) * suave(v, meio - 13, meio + 13);
  }
  // osso, não cinza: o branco dela puxa para o papel do site
  saida[i * 4] = t;
  saida[i * 4 + 1] = t * 0.982;
  saida[i * 4 + 2] = t * 0.945;
  saida[i * 4 + 3] = 255 * suave(borda[i], 128, 214);
}
fs.mkdirSync('public/recortes/elise', { recursive: true });
await sharp(saida, { raw: { width: W, height: H, channels: 4 } })
  .extract({ left: 0, top: Math.round(H * 0.02), width: Math.round(W * 0.94), height: Math.round(H * 0.5) })
  .webp({ quality: 90, alphaQuality: 95 })
  .toFile('public/recortes/elise/figura.webp');
console.log('public/recortes/elise/figura.webp');
