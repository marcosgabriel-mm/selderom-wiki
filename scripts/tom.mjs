#!/usr/bin/env node
/**
 * Iguala o tom de um recorte: tira a névoa cinza que alguns retratos trazem da geração
 * (preto lavado, pouca cor), para todos os jogadores parecerem da mesma mão.
 * Uso: node scripts/tom.mjs <recorte.webp> <saida.webp> [--preto=0.06] [--branco=0.95] [--cor=1.2]
 *      node scripts/tom.mjs <recorte.webp>            só mede
 * --preto: o que era este cinza vira preto · --branco: o que era este tom vira branco · --cor: quanto satura
 * Referência (medida dos jogadores ativos): preto de 4 a 8, saturação de 25 a 40%, contraste de 45 para cima.
 * Aplique uma vez, sempre a partir do recorte sem correção: a dose se soma. As usadas estão em docs/PROMPTS-PERSONAGENS.md.
 */
import sharp from 'sharp';

const args = process.argv.slice(2);
const [entrada, saida] = args.filter((a) => !a.startsWith('--'));
const op = (n, d) => Number(args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d);
if (!entrada) {
  console.error('uso: node scripts/tom.mjs <recorte.webp> [saida.webp] [--preto=] [--branco=] [--cor=]');
  process.exit(1);
}
const { data, info } = await sharp(entrada).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function medir(d) {
  const luz = [];
  let sat = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    const mx = Math.max(d[i], d[i + 1], d[i + 2]);
    sat += mx ? (mx - Math.min(d[i], d[i + 1], d[i + 2])) / mx : 0;
    luz.push(luma(d[i], d[i + 1], d[i + 2]) / 2.55);
  }
  luz.sort((a, b) => a - b);
  const em = (p) => Math.round(luz[Math.floor(luz.length * p)]);
  return `preto ${em(0.05)} · claro ${em(0.95)} · contraste ${em(0.95) - em(0.05)} · saturação ${Math.round((sat / luz.length) * 100)}%`;
}

console.log('antes ', medir(data));
if (saida) {
  const [k, w, s] = [op('preto', 0.06) * 255, op('branco', 0.95) * 255, op('cor', 1.2)];
  for (let i = 0; i < data.length; i += 4) {
    const c = [0, 1, 2].map((j) => ((data[i + j] - k) / (w - k)) * 255);
    const l = luma(c[0], c[1], c[2]);
    for (let j = 0; j < 3; j++) data[i + j] = Math.min(255, Math.max(0, Math.round(l + (c[j] - l) * s)));
  }
  await sharp(data, { raw: info }).webp({ quality: 90, alphaQuality: 92 }).toFile(saida);
  console.log('depois', medir(data), '→', saida);
}
