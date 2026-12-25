#!/usr/bin/env node
/**
 * Limpa o fundo liso que ficou preso num recorte já pronto (cachos, vãos de capa), sem refazer o recorte nem o tom.
 * Compara com a imagem original: mancha lisa da cor do fundo que ainda está opaca no recorte vira transparente.
 * Uso: node scripts/vaos.mjs <original.png> <recorte.webp> <saida.webp> [--tol=14] [--min=40] [--fora=x,y,l,a;...] [--ver]
 * --ver: grava um JPG com as manchas em magenta em vez de apagar (olhe antes: osso, cabelo branco e pano claro enganam).
 * --fora: retângulos que não devem ser mexidos (coordenadas do recorte).
 * --fios: retângulos de cabelo escuro. Na beira dos fios, o que é claro e sem cor vira fio escuro meio transparente
 *         (some o chuvisco branco em volta do cabelo). Não use em cabelo branco nem em metal.
 * O recorte precisa ter o tamanho da original (ou ser um .trim() dela, como o do Kael: informe --desvio=x,y).
 */
import sharp from 'sharp';

const args = process.argv.slice(2);
const [original, recorte, saida] = args.filter((a) => !a.startsWith('--'));
const op = (n, d) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d;
if (!saida) {
  console.error('uso: node scripts/vaos.mjs <original> <recorte.webp> <saida> [--tol=14] [--min=40] [--ver]');
  process.exit(1);
}
const TOL = Number(op('tol', 14));
const MIN = Number(op('min', 40));
const [dx, dy] = op('desvio', '0,0').split(',').map(Number);
const areas = (n) => op(n, '').split(';').filter(Boolean).map((r) => r.split(',').map(Number));
const fora = areas('fora');
const fios = areas('fios');
const { data: rec, info } = await sharp(recorte).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;
const orig = await sharp(original).metadata();
if (!op('desvio', '') && (orig.width !== w || orig.height !== h)) {
  console.error(`tamanhos diferentes: original ${orig.width}×${orig.height}, recorte ${w}×${h}. Reduza a original antes (o recortar.mjs para em 1600 de altura) ou use --desvio.`);
  process.exit(1);
}
const src = await sharp(original).removeAlpha().extract({ left: dx, top: dy, width: w, height: h }).raw().toBuffer();

const borda = [];
for (let x = 0; x < w; x += 2) borda.push(x);
for (let y = 0; y < h; y += 2) borda.push(y * w, y * w + w - 1);
const fundo = [0, 1, 2].map((c) => borda.map((i) => src[i * 3 + c]).sort((a, b) => a - b)[borda.length >> 1]);
const dist = (i) => Math.hypot(src[i * 3] - fundo[0], src[i * 3 + 1] - fundo[1], src[i * 3 + 2] - fundo[2]);

const visto = new Uint8Array(w * h);
const apagar = new Uint8Array(w * h);
const serve = (i) => !visto[i] && rec[i * 4 + 3] > 100 && dist(i) < TOL;
let manchas = 0;
for (let s = 0; s < w * h; s++) {
  if (!serve(s)) continue;
  const fila = [s];
  visto[s] = 1;
  for (let k = 0; k < fila.length; k++) {
    const i = fila[k];
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j >= 0 && j < w * h && serve(j)) {
        visto[j] = 1;
        fila.push(j);
      }
    }
  }
  if (fila.length < MIN) continue;
  const [mx, my] = [s % w, Math.floor(s / w)];
  if (fora.some(([x, y, l, a]) => mx >= x && mx < x + l && my >= y && my < y + a)) continue;
  manchas++;
  for (const i of fila) apagar[i] = 1;
}

if (args.includes('--ver')) {
  const v = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const a = rec[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c++) v[i * 3 + c] = apagar[i] ? [255, 0, 255][c] : rec[i * 4 + c] * a + 40 * (1 - a);
  }
  await sharp(v, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 88 }).toFile(saida);
} else {
  // a beira da mancha é tinta misturada com fundo: a transparência cresce com a distância até a cor dele
  for (let i = 0; i < w * h; i++) {
    if (apagar[i]) {
      rec[i * 4 + 3] = 0;
      continue;
    }
    const x = i % w;
    const y = Math.floor(i / w);
    let perto = false;
    for (let b = -2; b <= 2 && !perto; b++) for (let a = -2; a <= 2 && !perto; a++) {
      const [p, q] = [x + a, y + b];
      perto = p >= 0 && p < w && q >= 0 && q < h && !!apagar[q * w + p];
    }
    if (!perto) continue;
    const k = Math.min(1, Math.max(0, (dist(i) - TOL * 0.5) / 70));
    rec[i * 4 + 3] = Math.round(rec[i * 4 + 3] * k);
  }
  const vazio = Uint8Array.from({ length: w * h }, (_, i) => (rec[i * 4 + 3] < 40 ? 1 : 0));
  const luzFundo = (fundo[0] + fundo[1] + fundo[2]) / 3;
  for (const [x0, y0, l, a0] of fios) {
    for (let y = Math.max(3, y0); y < Math.min(h - 3, y0 + a0); y++) {
      for (let x = Math.max(3, x0); x < Math.min(w - 3, x0 + l); x++) {
        const i = y * w + x;
        if (vazio[i]) continue;
        const p = [src[i * 3], src[i * 3 + 1], src[i * 3 + 2]];
        const luz = (p[0] + p[1] + p[2]) / 3;
        if (luz < 90 || Math.max(...p) - Math.min(...p) > 34) continue;
        let beira = false;
        for (let b = -3; b <= 3 && !beira; b++) for (let c = -3; c <= 3 && !beira; c++) beira = !!vazio[i + b * w + c];
        if (!beira) continue;
        const a = Math.min(1, Math.max(0, (luzFundo - luz) / (luzFundo - 50)));
        for (let c = 0; c < 3; c++) rec[i * 4 + c] = a > 0.05 ? Math.min(255, Math.max(0, Math.round((p[c] - (1 - a) * fundo[c]) / a))) : 0;
        rec[i * 4 + 3] = Math.round(a * 255);
      }
    }
  }
  await sharp(rec, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 90, alphaQuality: 95 }).toFile(saida);
}
console.log(`${manchas} manchas → ${saida}`);
