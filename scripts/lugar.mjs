#!/usr/bin/env node
/**
 * Transforma as pinturas de um lugar (vault) numa sala em 3D onde a câmera entra: /lugares/<id>.
 * Uso: node scripts/lugar.mjs <id> [--debug <jpg>]     (--debug: a profundidade medida ao lado de cada pintura)
 *
 * Saída em public/lugares/<id>/:
 *  - cor.webp e parede-1 a 3   as quatro pinturas: de frente, à direita, atrás e à esquerda. Já nascem em nanquim (scripts/gerar.mjs).
 *  - malha.bin e malha-1 a 3   a profundidade de cada uma, medida à mão em LUGARES: o ponto de fuga, as paredes, o chão com a
 *                              escada, o teto e as peças que saltam (o órgão, a balaustrada). Por vértice, 1/z em Uint16.
 *  - luz-0 a 3.webp            (casa com lampiões) o que é chama e o que é claridade de fora, para a noite.
 *  - <quem>.webp              a gente do lugar, dos recortes das páginas de personagem.
 *  - vulto.webp e os objetos da cena (recortes de outras artes do vault), quando o lugar tem.
 *
 * A sala vale para quem olha do ponto de vista do pintor. z = 1 é onde a parede do lado cruza `parede` px a partir do meio.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const MESA = 'vault/Imagens/Mesa/';
const GERADAS = 'vault/Imagens/Geradas/';
/** a balaustrada, o pilarete com o sol e a mureta que fecham a frente dos dois lados. `x`: onde o pilarete começa; `pe`: onde ele acaba */
const frente = (x, pe) =>
  [(v) => v, (v) => 1536 - v].flatMap((m) => [
    { z: 1.12, fixo: true, borda: 8, pontos: [[236, 830], [x, 830], [x - 60, 945], [236, 945]].map(([a, b]) => [m(a), b]) },
    { z: 1.2, borda: 6, pontos: [[x, 762], [x + 52, 762], [x + 52, pe], [x, pe]].map(([a, b]) => [m(a), b]) },
  ]);

/** Taverna: o olho está a 1,5 m do chão (0,36 no mundo), e a profundidade de cada ponto do chão sai disso */
const T = { fuga: [768, 632], chao: 0.36 };
const noChao = (y) => (T.chao * 920) / (y - T.fuga[1]);
/** o poste e o arco que fecham a frente de cada parede, dos dois lados */
const arco = [(v) => v, (v) => 1536 - v].map((m) => ({ z: 1, fixo: true, borda: 10, pontos: [[-20, -20], [330, -20], [232, 60], [197, 172], [197, 660], [212, 700], [212, 972], [-20, 972]].map(([a, b]) => [m(a), b]) }));
/** o lampião fica reto, na distância do poste; dali ao segundo arco a madeira vai se afastando numa rampa, para nada rasgar quando a câmera entra */
const beira = (pontos, ate = 0.565) => [(v) => v, (v) => 1536 - v].map((m) => ({ z: (x) => 1 / (0.98 + (ate - 0.98) * clamp((m(x) - 265) / 46)), borda: 5, pontos: pontos.map(([a, b]) => [m(a), b]) }));
const BEIRA = beira([[190, 150], [318, 210], [318, 640], [212, 700], [190, 700]]);
/** na parede da janela a escada e o vidro começam logo depois do segundo poste: a rampa cabe nele e termina na distância da parede */
const BEIRA_CURTA = beira([[190, 172], [225, 62], [292, -20], [314, -20], [314, 430], [264, 498], [200, 588], [190, 588]], 0.35);
/** o vão da porta: reto embaixo e redondo em cima */
const VAO = [[663, 744], ...Array.from({ length: 19 }, (_, i) => [768 - 105 * Math.cos((i / 18) * Math.PI), 500 - 104 * Math.sin((i / 18) * Math.PI)]), [873, 744]];
const LUSTRE = [[640, 105, 896, 246]];
const NOS_POSTES = [[205, 345, 262, 432], [1275, 345, 1332, 432]]; // os dois lampiões dos postes
const mesa = (m, z = 1.02) => ({ z, borda: 10, pontos: [[118, 752], [190, 742], [215, 700], [300, 700], [300, 748], [410, 752], [410, 805], [432, 820], [432, 975], [118, 985]].map(([a, b]) => [m(a), b]) });
const LUGARES = {
  taverna: {
    fuga: T.fuga,
    parede: 1334,
    teto: 1250,
    paredes: [
      {
        arte: 'taverna-do-sol-nascente-a-janela.png',
        fundo: 4.1,
        chao: [[1024, noChao(1024)], [808, noChao(808)], [712, 4.14]],
        pecas: [
          // a escada sobe para o fundo; o corrimão da direita é o que está mais perto
          { z: (x, y) => 1.9 + 1.2 * clamp((808 - y) / 380), borda: 12, pontos: [[190, 598], [380, 345], [505, 345], [505, 430], [430, 575], [430, 808], [190, 808]] },
          // o balcão faz a curva: a ponta de lá está longe
          { z: (x) => 1.85 + 0.95 * clamp((1100 - x) / 165) ** 1.6, borda: 8, pontos: [[930, 655], [1345, 655], [1345, 816], [1000, 812], [985, 772], [944, 700]] },
          // a galeria
          { z: 3.5, borda: 10, pontos: [[500, 362], [1062, 362], [1062, 455], [500, 455]] },
          ...BEIRA_CURTA, ...arco, mesa((v) => v), mesa((v) => 1540 - v),
        ],
        fogos: [...LUSTRE, ...NOS_POSTES, [1018, 555, 1042, 592], [1046, 512, 1077, 558], [1106, 486, 1141, 538], [1224, 465, 1260, 525]],
        vidros: [[680, 457, 858, 668], [710, 282, 827, 372], [478, 545, 502, 652], [556, 555, 596, 655], [940, 553, 981, 655], [308, 185, 385, 342], [1150, 185, 1228, 292]],
        raios: [[600, 712], [900, 712], [1110, 1024], [440, 1024]],
      },
      {
        arte: 'taverna-do-sol-nascente-o-balcao.png',
        fundo: 2.75,
        chao: [[1024, noChao(1024)], [808, noChao(808)], [790, 2.1]],
        longe: { z: 3.7, borda: 12, pontos: [[655, 668], [655, 560], [690, 500], [768, 468], [846, 500], [880, 560], [880, 668]] },
        pecas: [
          { z: 2.08, fixo: true, borda: 8, pontos: [[190, 672], [1345, 672], [1345, 800], [190, 800]] },
          { z: 2.35, borda: 10, pontos: [[190, 362], [1345, 362], [1345, 455], [190, 455]] },
          ...BEIRA, ...arco, mesa((v) => v), mesa((v) => 1540 - v),
        ],
        fogos: [...LUSTRE, [326, 495, 366, 552], [555, 494, 596, 552], [748, 482, 788, 540], [941, 494, 981, 552], [1170, 494, 1210, 552], [745, 592, 800, 652]],
        vidros: [[333, 248, 407, 358], [460, 248, 533, 358], [708, 262, 828, 362], [1003, 248, 1077, 358], [1132, 248, 1206, 358]],
      },
      {
        arte: 'taverna-do-sol-nascente-a-porta.png',
        fundo: 2.49,
        chao: [[1024, noChao(1024)], [765, 2.49]],
        longe: { z: 4.6, borda: 10, pontos: VAO },
        pecas: [
          { z: 2.25, borda: 8, pontos: [[552, 385], [660, 470], [660, 748], [552, 768]] },
          { z: 2.25, borda: 8, pontos: [[984, 385], [876, 470], [876, 748], [984, 768]] },
          // o lampião da entrada fica no plano da porta, e não na rua
          { z: 2.49, borda: 6, pontos: [[736, 372], [800, 372], [800, 442], [768, 456], [736, 442]] },
          ...BEIRA, ...arco, mesa((v) => v), mesa((v) => 1540 - v),
        ],
        // o sol já nasce na janela da frente: aqui ele some e fica só a claridade da rua
        apagar: [[755, 563, 15]],
        fogos: [...LUSTRE, [752, 384, 784, 430]],
        vidros: [[382, 318, 478, 446], [1060, 318, 1155, 446]],
        rua: VAO,
        // o lampião da entrada fica na frente do céu
        tapa: [[752, 374], [784, 374], [789, 386], [783, 424], [777, 432], [768, 444], [759, 432], [753, 424], [747, 386]],
        raios: [[640, 744], [896, 744], [1130, 1024], [420, 1024]],
      },
      {
        arte: 'taverna-do-sol-nascente-a-lareira.png',
        fundo: 3,
        chao: [[1024, noChao(1024)], [808, noChao(808)], [742, 3.01]],
        pecas: [
          { z: 2.75, borda: 12, pontos: [[690, 440], [846, 440], [905, 605], [632, 605]] },
          { z: 2.5, borda: 8, pontos: [[614, 602], [922, 602], [900, 660], [916, 766], [622, 766], [638, 660]] },
          { z: 2.6, borda: 10, pontos: [[300, 340], [1236, 340], [1236, 440], [300, 440]] },
          // o palco, a mesa e o banco
          { z: 2.12, borda: 8, pontos: [[946, 735], [985, 710], [1240, 710], [1240, 795], [946, 780]] },
          { z: 1.85, borda: 10, pontos: [[362, 680], [600, 680], [600, 812], [362, 822]] },
          { z: 1.95, borda: 10, pontos: [[205, 592], [408, 592], [408, 700], [362, 812], [205, 812]] },
          { z: 1.08, borda: 10, pontos: [[1092, 728], [1345, 710], [1345, 945], [1092, 918]] },
          ...BEIRA, ...arco,
        ],
        fogos: [...LUSTRE, ...NOS_POSTES, [712, 676, 828, 748], [640, 550, 702, 604], [826, 550, 900, 604]],
        vidros: [[478, 525, 542, 654], [974, 526, 1018, 654]],
      },
    ],
    // quem aparece: o recorte da página do personagem, no tamanho em que a sala o mostra
    gente: ['mike', 'kael', 'bhalin', 'annatar', 'paimon', 'rycard', 'luca', 'weisel', 'lucien'],
  },
  igreja: {
    /** medidas em pixels das pinturas (1536×1024). Todas têm a mesma moldura e o mesmo horizonte */
    fuga: [768, 700],
    /** até onde a parede do lado chega em z = 1 (px a partir do meio) e altura do teto */
    parede: 506,
    teto: 1250,
    /** na ordem de quem vira para a direita. fundo: z da parede do fundo; chao: [y, z] de perto para longe, com a escada no meio */
    paredes: [
      {
        arte: 'igreja-de-solis-o-orgao.png',
        fundo: 2.7,
        chao: [[1024, 0.852], [945, 1.126], [858, 1.3], [822, 1.75], [797, 2.2]],
        pecas: [
          // o órgão, pendurado no meio da nave
          { z: 1.95, borda: 12, pontos: [[768, 190], [800, 262], [850, 300], [905, 350], [922, 400], [922, 545], [880, 612], [845, 590], [820, 520], [768, 545], [716, 520], [691, 590], [656, 612], [614, 545], [614, 400], [631, 350], [686, 300], [736, 262]] },
          { z: 2.25, borda: 10, pontos: [[768, 640], [845, 690], [895, 740], [895, 822], [641, 822], [641, 740], [691, 690]] },
          ...frente(488, 880),
        ],
      },
      {
        arte: 'igreja-de-solis-o-vitral.png',
        fundo: 2.2,
        chao: [[1024, 0.852], [942, 1.126], [873, 1.32], [850, 1.8], [822, 2.1]],
        // o vidro fica de pé, num plano só: é nele que a chapa encosta
        longe: { z: 2.2, borda: 16, pontos: [[590, 836], [590, 380], [625, 300], [690, 225], [768, 170], [846, 225], [911, 300], [946, 380], [946, 836]] },
        pecas: frente(552, 905),
      },
      {
        arte: 'igreja-de-solis-a-porta.png',
        fundo: 1.95,
        chao: [[1024, 0.852], [945, 1.126], [880, 1.85]],
        // a cidade fica longe: é o que mais anda quando a cabeça se mexe
        longe: { z: 3.1, borda: 14, pontos: [[676, 436], [860, 436], [860, 868], [676, 868]] },
        pecas: [
          { z: 1.6, borda: 10, pontos: [[610, 432], [678, 458], [678, 880], [610, 880]] },
          { z: 1.6, borda: 10, pontos: [[926, 432], [858, 458], [858, 880], [926, 880]] },
          ...frente(490, 925),
        ],
      },
      {
        arte: 'igreja-de-solis-a-capela.png',
        fundo: 2.9,
        chao: [[1024, 0.852], [940, 1.126], [858, 1.3], [772, 2.2], [738, 2.6]],
        pecas: [
          { z: 1.12, fixo: true, borda: 8, pontos: [[236, 806], [530, 806], [530, 786], [588, 786], [588, 812], [684, 812], [684, 942], [236, 942]] },
          { z: 1.12, fixo: true, borda: 8, pontos: [[1300, 806], [1006, 806], [1006, 786], [948, 786], [948, 812], [852, 812], [852, 942], [1300, 942]] },
          { z: 1.12, borda: 6, pontos: [[534, 672], [560, 650], [586, 672], [570, 786], [550, 786]] },
          { z: 1.12, borda: 6, pontos: [[950, 672], [976, 650], [1002, 672], [986, 786], [966, 786]] },
        ],
      },
    ],
    /** olhos: a caixa das fendas da máscara, x, y, largura, altura */
    vulto: { arte: 'skrarag-de-pe-na-igreja.png', olhos: [470, 335, 84, 90] },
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
const [W, H] = [1536, 1024]; // todas as pinturas saem do gerador neste tamanho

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

// ---------------------------------------------------------------- a sala
const PASSO = 6;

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
/** 1/z do chão: em linha reta entre os pontos medidos, e zero no horizonte */
function chaoEm(pontos, y) {
  const pts = [...pontos, [L.fuga[1], Infinity]];
  let i = 0;
  while (i < pts.length - 2 && y < pts[i + 1][0]) i++;
  const [[y0, z0], [y1, z1]] = [pts[i], pts[i + 1]];
  return 1 / z0 + ((1 / z1 - 1 / z0) * (y - y0)) / (y1 - y0);
}
/** 1/z num ponto da pintura: paredes, chão, teto e fundo, com os cantos arredondados como numa abóbada; `longe` achata ou afasta um vão, e as peças saltam */
function campo(p, x, y) {
  const lado = Math.abs(x - L.fuga[0]) / L.parede;
  const acima = y < L.fuga[1];
  const alto = acima ? (L.fuga[1] - y) / L.teto : chaoEm(p.chao, y);
  const e = 5 + 7 * smooth(L.fuga[1] - 90, L.fuga[1] + 30, y); // a abóbada é redonda, o rodapé é quina
  let d = (lado ** e + alto ** e + (1 / p.fundo) ** e) ** (1 / e);
  if (p.longe) d += (1 / p.longe.z - d) * smooth(0, p.longe.borda, dentro(p.longe.pontos, x, y));
  for (const q of p.pecas) {
    const k = smooth(0, q.borda, dentro(q.pontos, x, y));
    const z = typeof q.z === 'function' ? q.z(x, y) : q.z;
    if (k) d += ((q.fixo ? 1 / z : Math.max(d, 1 / z)) - d) * k; // fixo: muro reto, que não acompanha a curva da sala
  }
  return d;
}
const [nx, ny] = [W / PASSO + 1, Math.floor(H / PASSO) + 1];
const malhas = await Promise.all(
  L.paredes.map(async (p, n) => {
    // Cabeçalho: colunas, linhas, passo, margem, largura e altura da pintura, ponto de fuga. Depois, 1/z por vértice
    const malha = new Uint16Array(8 + nx * ny);
    malha.set([nx, ny, PASSO, 0, W, H, ...L.fuga]);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) malha[8 + j * nx + i] = Math.round(clamp(campo(p, i * PASSO, j * PASSO) / 4) * 65535);
    await fs.writeFile(`${saida}/malha${n ? `-${n}` : ''}.bin`, Buffer.from(malha.buffer));
    await sharp(await semSol(p)).resize(W, H, { fit: 'fill' }).webp({ quality: 84, smartSubsample: true }).toFile(`${saida}/${n ? `parede-${n}` : 'cor'}.webp`);
    if (p.fogos) await mascara(p, `${saida}/luz-${n}.webp`);
    return malha;
  }),
);

/** apaga um disco pequeno no céu: cada linha dele vira a cor que está logo à esquerda */
async function semSol(p) {
  const arte = sharp(GERADAS + p.arte).removeAlpha();
  if (!p.apagar) return GERADAS + p.arte;
  const { data, info } = await arte.raw().toBuffer({ resolveWithObject: true });
  for (const [cx, cy, r] of p.apagar)
    for (let y = cy - r; y <= cy + r; y++)
      for (let x = cx - r; x <= cx + r; x++) {
        const k = smooth(r, r * 0.6, Math.hypot(x - cx, y - cy));
        for (let c = 0; c < 3; c++) {
          const i = (y * info.width + x) * 3 + c;
          data[i] = Math.round(data[i] + (data[(y * info.width + cx - r - 2) * 3 + c] - data[i]) * k);
        }
      }
  return sharp(data, { raw: info }).png().toBuffer();
}

/** O que muda quando é noite, na metade do tamanho. Vermelho: a chama e o vidro que ela acende. Verde: a claridade de fora (janela, rua e o sol deitado no chão). */
async function mascara(p, arquivo) {
  const { data } = await sharp(GERADAS + p.arte).removeAlpha().resize(W, H, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(W * H * 3);
  const caixa = (lista, x, y) => (lista ?? []).some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d);
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i += 3) {
      const l = (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255;
      const naFrente = p.tapa ? smooth(-1, 1, dentro(p.tapa, x, y)) : 0;
      if (caixa(p.fogos, x, y)) out[i] = 255 * smooth(0.5, 0.78, l) * (p.tapa && y > 260 ? naFrente : 1);
      let g = caixa(p.vidros, x, y) ? smooth(0.5, 0.64, l) : 0;
      if (p.rua) g = Math.max(g, smooth(-1, 1, dentro(p.rua, x, y)) * (1 - naFrente));
      if (p.raios) g = Math.max(g, smooth(0, 40, dentro(p.raios, x, y)) * smooth(0.36, 0.62, l) * 0.92);
      out[i + 1] = 255 * g;
    }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).blur(0.8).resize(W / 2, H / 2).webp({ quality: 88, smartSubsample: true }).toFile(arquivo);
}

// ---------------------------------------------------------------- a gente do lugar
for (const quem of L.gente ?? [])
  await sharp(await sharp(`public/recortes/${quem}/pose.webp`).trim({ threshold: 4 }).toBuffer()).resize({ height: 620 }).webp({ quality: 84, alphaQuality: 88 }).toFile(`${saida}/${quem}.webp`);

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
  // vermelho = mapa de luz, verde = olhos, alfa = silhueta. A cor da pintura não vai: quem ilumina é a sala
  const recorte = path.join(await fs.mkdtemp('/tmp/lugar-'), 'vulto.webp');
  execFileSync(process.execPath, ['scripts/recortar.mjs', GERADAS + L.vulto.arte, recorte, '30', '--fino', '--ilhas=0.00001'], { stdio: ['ignore', 'ignore', 'inherit'] });
  const { data, info } = await sharp(recorte).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [ox, oy, ol, oa] = L.vulto.olhos;
  for (let i = 0; i < info.width * info.height; i++) {
    const l = (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255;
    const [x, y] = [i % info.width, Math.floor(i / info.width)];
    const olho = x >= ox && x < ox + ol && y >= oy && y < oy + oa ? smooth(0.62, 0.9, l) : 0;
    data[i * 4] = Math.round(smooth(0.12, 0.6, l) * (1 - olho) * 255);
    data[i * 4 + 1] = Math.round(olho * 255);
    data[i * 4 + 2] = 0;
  }
  await fs.rm(path.dirname(recorte), { recursive: true });
  // de longe as fendas somem: elas engordam um pouco, com um halo curto
  const fendas = Buffer.alloc(info.width * info.height);
  for (let i = 0; i < fendas.length; i++) fendas[i] = data[i * 4 + 1];
  const gordas = await sharp(fendas, { raw: { width: info.width, height: info.height, channels: 1 } }).blur(3).linear(2.6, 0).toColourspace('b-w').raw().toBuffer();
  for (let i = 0; i < fendas.length; i++) data[i * 4 + 1] = Math.max(fendas[i], gordas[i]);
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).resize({ width: 640 }).webp({ quality: 84, alphaQuality: 90, exact: true }).toFile(`${saida}/vulto.webp`);
}

const iDebug = resto.indexOf('--debug');
if (iDebug >= 0) {
  // a profundidade de cada parede ao lado da pintura
  const cel = [];
  for (const [n, malha] of malhas.entries()) {
    const px = Buffer.alloc(nx * ny);
    for (let k = 0; k < px.length; k++) px[k] = clamp((malha[8 + k] / 65535) * 4 * 0.75) * 255;
    const prof = await sharp(px, { raw: { width: nx, height: ny, channels: 1 } }).resize(768, 512, { fit: 'fill' }).toColourspace('srgb').png().toBuffer();
    cel.push({ input: prof, left: (n % 2) * 1536, top: (n >> 1) * 512 }, { input: await sharp(GERADAS + L.paredes[n].arte).resize(768, 512).png().toBuffer(), left: (n % 2) * 1536 + 768, top: (n >> 1) * 512 });
  }
  await sharp({ create: { width: 3072, height: 1024, channels: 3, background: '#6b6760' } }).composite(cel).jpeg({ quality: 90 }).toFile(path.resolve(resto[iDebug + 1]));
}
for (const f of await fs.readdir(saida)) console.log(f, Math.round((await fs.stat(`${saida}/${f}`)).size / 1024) + ' KB');
