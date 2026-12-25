#!/usr/bin/env node
/**
 * Remove fundo liso (branco, cinza, gradiente suave) de um retrato, a partir das bordas.
 * Uso: node scripts/recortar.mjs <imagem> <saida.webp> [tolerancia=34] [--ilhas]
 * --ilhas: remove também o fundo preso dentro da figura (vãos de corrente, entre capa e braço).
 *          --ilhas=0.005 só remove manchas com 0,5% da imagem ou mais (use quando a roupa é clara).
 * --fora=x,y,l,a;...: com --ilhas, retângulos em que nada é aberto (cabelo branco, botão de prata, papel).
 * --suave: chave suave para camadas de brilho/desfoque (brasas, fumaça): a transparência cresce
 *          com a distância até a cor do fundo, e a cor é separada do cinza que ficou misturado.
 * --claro: como --suave, mas só o que é mais claro que o fundo (espíritos, luz): corpo translúcido por igual.
 * --fino: tira o fio da cor do fundo que sobra na borda e no brilho colorido (raios, chamas finas):
 *          cada ponto da borda vira cor pura + transparência, em vez de tinta misturada com cinza.
 * --luz: com --fino, para lâmina ou chama larga e colorida (a foice do Kael): a transparência do brilho segue a
 *          saturação do próprio ponto, e o miolo fica inteiro. --luz=70 é a saturação a partir da qual é opaco.
 * --vaos=x:y,x:y: abre o rasgo ou a fresta em cada ponto indicado, onde sobrou um pontinho claro do fundo.
 * Ex.:  node scripts/recortar.mjs "vault/Imagens/Mesa/kael Capuz serio.png" public/recortes/kael.webp
 * Serve para fundos lisos; para fundos complexos, gere a imagem já com transparência.
 */
import sharp from 'sharp';

const [input, output, tolArg] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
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

const claro = process.argv.includes('--claro');
if (process.argv.includes('--suave') || claro) {
  const lo = TOL * 0.35;
  const hi = TOL * 2.2;
  const out = Buffer.from(data);
  for (let i = 0; i < w * h; i++) {
    const p = px(i);
    let a;
    if (claro) {
      // só o que é mais claro que o fundo conta (luz, espírito): rampa linear, sem buracos no miolo
      const d = Math.max(p[0] - med[0], p[1] - med[1], p[2] - med[2]);
      a = Math.min(1, Math.max(0, (d - 2) / (TOL * 2)));
    } else {
      const t = Math.min(1, Math.max(0, (dist(p, med) - lo) / (hi - lo)));
      a = t * t * (3 - 2 * t);
    }
    for (let c = 0; c < 3; c++) {
      // tira o fundo que ficou misturado: p = a*cor + (1-a)*fundo
      out[i * 4 + c] = a > 0.02 ? Math.min(255, Math.max(0, Math.round((p[c] - (1 - a) * med[c]) / a))) : 0;
    }
    out[i * 4 + 3] = Math.round(a * 255);
  }
  await sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .resize({ height: Math.min(h, 1600), withoutEnlargement: true })
    .webp({ quality: 88, alphaQuality: 90 })
    .toFile(output);
  console.log(`recorte suave → ${output} (fundo ${med.join(',')})`);
  process.exit(0);
}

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

// --ilhas: fundo preso dentro da figura (vão de corrente, entre capa e braço). Remove manchas
// grandes da cor do fundo que não encostam na borda; manchas pequenas ficam (podem ser da figura).
const ilhas = process.argv.find((a) => a.startsWith('--ilhas'));
if (ilhas) {
  // --ilhas=0.005: só remove manchas com pelo menos 0,5% da imagem (protege tecido claro, parecido com o fundo)
  const MIN = Math.round(w * h * (Number(ilhas.split('=')[1]) || 0.0004));
  const fora = (process.argv.find((a) => a.startsWith('--fora='))?.slice(7) ?? '').split(';').filter(Boolean).map((r) => r.split(',').map(Number));
  const visto = new Uint8Array(w * h);
  const comp = [];
  for (let s = 0; s < w * h; s++) {
    if (bg[s] || visto[s] || dist(px(s), med) >= TOL * 0.35) continue;
    comp.length = 0;
    visto[s] = 1;
    comp.push(s);
    for (let k = 0; k < comp.length; k++) {
      const i = comp[k];
      const x = i % w;
      const y = (i / w) | 0;
      const c = px(i);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (bg[j] || visto[j]) continue;
        const p = px(j);
        if (dist(p, c) < STEP && dist(p, med) < TOL * 0.6) {
          visto[j] = 1;
          comp.push(j);
        }
      }
    }
    const [sx, sy] = [s % w, Math.floor(s / w)];
    if (fora.some(([x, y, l, a]) => sx >= x && sx < x + l && sy >= y && sy < y + a)) continue;
    if (comp.length >= MIN) for (const i of comp) bg[i] = 1;
  }
}

// --vaos=x:y,x:y: abre o rasgo ou a fresta que está em cada ponto (até 8 pontos de distância). É à mão de
// propósito: olho, raio e brilho de metal têm a mesma cor clara, e só quem olha a imagem sabe a diferença.
const vaos = process.argv.find((a) => a.startsWith('--vaos='));
if (vaos) {
  const claro = (i) => {
    const p = px(i);
    return !bg[i] && Math.max(...p) - Math.min(...p) < 24 && p[1] > med[1] * 0.6;
  };
  for (const ponto of vaos.split('=')[1].split(',')) {
    const [x0, y0] = ponto.split(':').map(Number);
    let ini = -1;
    let perto = 9;
    for (let y = y0 - 8; y <= y0 + 8; y++)
      for (let x = x0 - 8; x <= x0 + 8; x++) {
        const d = Math.hypot(x - x0, y - y0);
        if (d < perto && x >= 0 && y >= 0 && x < w && y < h && claro(y * w + x)) (perto = d), (ini = y * w + x);
      }
    if (ini < 0) {
      console.log(`vão ${ponto}: nada claro ali`);
      continue;
    }
    const pilha = [ini];
    bg[ini] = 1;
    for (let k = 0; k < pilha.length; k++)
      for (const d of [1, -1, w, -w]) if (claro(pilha[k] + d)) (bg[pilha[k] + d] = 1), pilha.push(pilha[k] + d);
    console.log(`vão ${ponto}: ${pilha.length} pontos`);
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
// --fino: p = a*cor + (1-a)*fundo. A "cor" é o ponto vizinho mais distante do fundo (o miolo do traço ou do raio)
if (process.argv.includes('--fino')) {
  const LONGE = 9;
  const prof = new Uint8Array(w * h).fill(255); // distância até o fundo, em pontos
  let borda = [];
  for (let i = 0; i < w * h; i++) if (bg[i]) (prof[i] = 0), borda.push(i);
  for (let k = 1; k <= LONGE; k++) {
    const prox = [];
    for (const i of borda) {
      const x = i % w;
      if (x > 0 && prof[i - 1] === 255) (prof[i - 1] = k), prox.push(i - 1);
      if (x < w - 1 && prof[i + 1] === 255) (prof[i + 1] = k), prox.push(i + 1);
      if (i >= w && prof[i - w] === 255) (prof[i - w] = k), prox.push(i - w);
      if (i < w * (h - 1) && prof[i + w] === 255) (prof[i + w] = k), prox.push(i + w);
    }
    borda = prox;
  }
  // brilho colorido: tão claro quanto o fundo ou quase, mas com cor (tinta escura e osso ficam de fora)
  const croma = (p) => Math.max(...p) - Math.min(...p);
  const brilho = (p) => croma(p) > 14 && Math.max(...p) > 120 && p[2] > p[1] + 12;
  const opLuz = process.argv.find((a) => a.startsWith('--luz'));
  const CHEIA = opLuz ? Number(opLuz.split('=')[1]) || 70 : 0;
  for (let i = 0; i < w * h; i++) {
    if (!prof[i] || prof[i] === 255) continue;
    const p = px(i);
    // com --luz, pano colorido de meio-tom não é brilho: fica inteiro
    const luz = brilho(p) && (!CHEIA || Math.max(...p) > 175);
    if (luz && CHEIA) {
      const a = Math.min(1, croma(p) / CHEIA);
      for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.min(255, Math.max(0, Math.round((p[c] - (1 - a) * med[c]) / a)));
      out[i * 4 + 3] = Math.min(out[i * 4 + 3], Math.round(a * 255));
      continue;
    }
    // resto de fundo preso num vão estreito: quase a cor do fundo e sem cor própria
    const sobra = croma(p) < 14 && dist(p, med) < 75;
    if (prof[i] > (luz ? LONGE : sobra ? 6 : 2)) continue;
    const x = i % w;
    const y = (i / w) | 0;
    const r = luz ? 7 : sobra ? 5 : 3;
    let cor = p;
    let max = dist(p, med);
    for (let yy = Math.max(0, y - r); yy <= Math.min(h - 1, y + r); yy++) {
      for (let xx = Math.max(0, x - r); xx <= Math.min(w - 1, x + r); xx++) {
        const q = px(yy * w + xx);
        const d = dist(q, med);
        if (d > max && (!luz || brilho(q))) (max = d), (cor = q);
      }
    }
    const v = cor.map((c, k) => c - med[k]);
    const a = Math.min(1, Math.max(0, v.reduce((t, c, k) => t + c * (p[k] - med[k]), 0) / (max * max || 1)));
    for (let c = 0; c < 3; c++) out[i * 4 + c] = a > 0.03 ? Math.min(255, Math.max(0, Math.round((p[c] - (1 - a) * med[c]) / a))) : cor[c];
    out[i * 4 + 3] = Math.round(255 * a);
  }
}
await sharp(out, { raw: { width: w, height: h, channels: 4 } })
  .resize({ height: Math.min(h, 1600), withoutEnlargement: true })
  .webp({ quality: 88, alphaQuality: 90 })
  .toFile(output);
console.log(`recorte → ${output} (fundo ${med.join(',')}, ${((qt / (w * h)) * 100).toFixed(0)}% removido)`);
