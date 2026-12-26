#!/usr/bin/env node
/**
 * Bustos das cartas do elenco (/personagens), a partir dos recortes de corpo inteiro.
 * Uso: node scripts/cartas.mjs [id ...]        (sem id, refaz todas)
 * Saída: public/recortes/cartas/<id>.webp (busto) e <id>-solta.webp (camada da frente, entra no hover).
 *
 * `rosto` = centro do rosto e `largura` = trecho da imagem que cabe na largura da carta, tudo em fração
 * da LARGURA do recorte (x) ou da ALTURA (y). O rosto cai sempre no mesmo ponto da carta, então os
 * personagens ficam alinhados na grade. O que passar da imagem vira transparente.
 * O que passa por cima da moldura some aos poucos perto das laterais, em vez de ser cortado reto no ar; com
 * `topoReto: true` (arte que já nasce cortada em cima, como a do Mike) o topo também some.
 * Pedaço de objeto que sai pelo topo longe do corpo parece sobra: `dentro: true` apaga tudo acima da moldura
 * (a ponta do arco do Annatar) e `apaga: [[x, y, raio]]`, em px do arquivo da carta, apaga só ali (o arco da Ophilia).
 * A camada solta se desfaz nas bordas, porque fumaça, chama e corrente acabam retas no arquivo. `inteira: true`
 * é para objeto com contorno completo (as flechas do Mike).
 * `silhueta: true` grava tinta pura: a arte de quem não foi revelado nunca vai para o arquivo da carta.
 */
import sharp from 'sharp';
import fs from 'node:fs';

const L = 560; // px na largura da carta
const A = 1130; // altura do arquivo: a carta (~1:1,8) mais a sobra que sai pelo topo
const ROSTO_Y = 0.36; // onde o rosto cai na altura do arquivo

const TOPO_CARTA = A - Math.round(L * 1.72); // a carta tem 1:1,72 e fica apoiada na base do arquivo
const INCLINACAO = Math.round(L * 1.72 * 0.08); // --inc da carta
const suave = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

const CARTAS = {
  mike: { src: 'mike/figura', solta: 'mike/flechas', inteira: true, topoReto: true, rosto: [0.4, 0.23], largura: 0.74 },
  kael: { src: 'kael/figura', solta: 'kael/corrente', rosto: [0.27, 0.27], largura: 0.4 },
  bhalin: { src: 'bhalin/figura', solta: 'bhalin/brasas', rosto: [0.49, 0.17], largura: 0.56 },
  annatar: { src: 'annatar/figura', solta: 'annatar/vento', dentro: true, rosto: [0.68, 0.22], largura: 0.56 },
  paimon: { src: 'paimon/figura', solta: 'paimon/fumaca', rosto: [0.5, 0.11], largura: 0.6 },
  ophilia: { src: 'ophilia/figura', solta: 'ophilia/tito', apaga: [[20, 215, 80], [122, 168, 48]], rosto: [0.55, 0.19], largura: 0.6 },
  morgana: { src: 'morgana/figura', solta: 'morgana/moedas', rosto: [0.58, 0.12], largura: 0.6 },
  corvo: { src: 'corvo/figura', solta: 'corvo/engrenagens', rosto: [0.6, 0.23], largura: 0.6 },
  zadrak: { src: 'zadrak/figura', solta: 'zadrak/chamas', rosto: [0.58, 0.21], largura: 0.62 },
  nico: { src: 'nico/figura', solta: 'nico/espiritos', rosto: [0.51, 0.19], largura: 0.66 },
  seraphina: { src: 'seraphina/figura', rosto: [0.575, 0.098], largura: 0.6 },
  theo: { src: 'theo/figura', rosto: [0.685, 0.24], largura: 0.6 },
  weisel: { src: 'weisel/figura', rosto: [0.515, 0.098], largura: 0.7 },
  mia: { src: 'mia/figura', rosto: [0.545, 0.085], largura: 0.6 },
  't-2': { src: 't-2/figura', rosto: [0.72, 0.215], largura: 0.6 },
  mathew: { src: 'mathew/figura', rosto: [0.51, 0.095], largura: 0.68 },
  eddie: { src: 'eddie/figura', rosto: [0.585, 0.105], largura: 0.66 },
  mariah: { src: 'mariah/figura', rosto: [0.475, 0.235], largura: 0.7 },
  edgar: { src: 'edgar/figura', rosto: [0.625, 0.08], largura: 0.68 },
  lucien: { src: 'lucien/figura', rosto: [0.685, 0.09], largura: 0.66 },
  karl: { src: 'karl/figura', rosto: [0.565, 0.085], largura: 0.68 },
  marcus: { src: 'marcus/figura', rosto: [0.555, 0.085], largura: 0.68 },
  rycard: { src: 'rycard/pose', rosto: [0.525, 0.08], largura: 0.72 },
  luca: { src: 'luca/figura', rosto: [0.46, 0.09], largura: 0.66 },
  melissa: { src: 'melissa/pose', rosto: [0.515, 0.112], largura: 0.68 },
  wilhen: { src: 'wilhen/figura', rosto: [0.66, 0.115], largura: 0.72 },
  elric: { src: 'elric/figura', rosto: [0.43, 0.14], largura: 0.66 },
  arlena: { src: 'arlena/figura', apaga: [[18, 322, 92]], rosto: [0.59, 0.155], largura: 0.68 },
  arvelt: { src: 'arvelt/figura', rosto: [0.66, 0.155], largura: 0.68 },
  tivran: { src: 'tivran/figura', rosto: [0.475, 0.125], largura: 0.68 },
  sonata: { src: 'filhas/sonata', rosto: [0.508, 0.165], largura: 0.68 },
  elise: { src: 'elise/figura', rosto: [0.47, 0.105], largura: 0.6 },
  resonance: { src: 'filhas/resonance', rosto: [0.497, 0.155], largura: 0.66 },
  'filha-3': { src: 'filhas/filha-3', rosto: [0.5, 0.12], largura: 0.7, silhueta: true },
  'filha-4': { src: 'filhas/filha-4', rosto: [0.5, 0.12], largura: 0.7, silhueta: true },
  'filha-5': { src: 'filhas/filha-5', rosto: [0.5, 0.12], largura: 0.7, silhueta: true },
  'filha-6': { src: 'filhas/filha-6', rosto: [0.5, 0.12], largura: 0.7, silhueta: true },
  'filha-7': { src: 'filhas/filha-7', rosto: [0.5, 0.12], largura: 0.7, silhueta: true },
};

const raiz = 'public/recortes';
fs.mkdirSync(`${raiz}/cartas`, { recursive: true });
const pedidos = process.argv.slice(2);

for (const [id, c] of Object.entries(CARTAS)) {
  if (pedidos.length && !pedidos.includes(id)) continue;
  const src = `${raiz}/${c.src}.webp`;
  const { width: w, height: h } = await sharp(src).metadata();
  const k = L / (c.largura * w); // escala do recorte para o arquivo da carta
  const W = Math.round(w * k);
  const H = Math.round(h * k);
  const x = Math.round(c.rosto[0] * W - L / 2);
  const y = Math.round(c.rosto[1] * H - A * ROSTO_Y);
  let fig = sharp(src).resize(W, H);
  if (c.silhueta) {
    const alfa = await sharp(src).resize(W, H).ensureAlpha().extractChannel(3).raw().toBuffer();
    fig = sharp({ create: { width: W, height: H, channels: 3, background: '#050506' } }).joinChannel(alfa, { raw: { width: W, height: H, channels: 1 } });
  }
  // recorta a janela da carta; o que cai fora da imagem é transparente
  const esq = Math.max(0, x);
  const topo = Math.max(0, y);
  const dir = Math.min(W, x + L);
  const base = Math.min(H, y + A);
  const trecho = await sharp(await fig.png().toBuffer()).extract({ left: esq, top: topo, width: dir - esq, height: base - topo }).png().toBuffer();
  const busto = await sharp({ create: { width: L, height: A, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: trecho, left: esq - x, top: topo - y }])
    .raw()
    .toBuffer();
  const inicio = topo - y; // onde a arte começa dentro do arquivo
  // topoReto: só somem as colunas que chegam cortadas ao topo (o arco), não o que nasce logo abaixo (o cabelo)
  const corta = Array.from({ length: L }, (_, i) => (c.topoReto && busto[((inicio + 2) * L + i) * 4 + 3] > 40 ? 1 : 0));
  const reto = corta.map((_, i) => Math.max(...corta.slice(Math.max(0, i - 14), i + 15).map((v, n) => v * suave(1.4 - Math.abs(n - Math.min(14, i)) / 14))));
  for (let j = 0; j < A; j++) {
    for (let i = 0; i < L; i++) {
      // 0 dentro da moldura, 1 fora dela; começa um pouco antes da linha porque a figura cresce no mouse
      const acima = suave((TOPO_CARTA + INCLINACAO * (1 - i / L) + 60 - j) / 60);
      const lado = 1 - acima * (1 - suave(Math.min(i, L - 1 - i) / 90));
      const topo = 1 - reto[i] * (1 - suave((j - inicio) / 110));
      const fora = c.dentro ? 1 - acima : 1;
      const furo = (c.apaga ?? []).reduce((v, [cx, cy, r]) => Math.min(v, suave((Math.hypot(i - cx, j - cy) - r) / 8)), 1);
      const o = (j * L + i) * 4 + 3;
      busto[o] = Math.round(busto[o] * lado * topo * fora * furo);
    }
  }
  await sharp(busto, { raw: { width: L, height: A, channels: 4 } })
    .webp({ quality: 82, alphaQuality: 88 })
    .toFile(`${raiz}/cartas/${id}.webp`);
  if (c.solta) {
    const { data, info } = await sharp(`${raiz}/${c.solta}.webp`).trim().resize({ width: 420, height: 560, fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (!c.inteira) {
      for (let j = 0; j < info.height; j++) {
        for (let i = 0; i < info.width; i++) {
          const r = Math.hypot((i / info.width) * 2 - 1, (j / info.height) * 2 - 1);
          const o = (j * info.width + i) * 4 + 3;
          data[o] = Math.round(data[o] * suave((1 - r) / 0.5));
        }
      }
    }
    await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 74, alphaQuality: 80 }).toFile(`${raiz}/cartas/${id}-solta.webp`);
  }
  const kb = (f) => `${Math.round(fs.statSync(f).size / 1024)} KB`;
  console.log(id.padEnd(10), kb(`${raiz}/cartas/${id}.webp`), c.solta ? `+ solta ${kb(`${raiz}/cartas/${id}-solta.webp`)}` : '', base - topo < A - Math.max(0, -y) ? '(acaba antes da base)' : '');
}
