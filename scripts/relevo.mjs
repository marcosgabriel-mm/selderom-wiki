#!/usr/bin/env node
/**
 * Dá relevo ao mapa-múndi (/mapa): separa terra de mar pela cor da arte e levanta montanhas, cânion e vulcões.
 * Uso: node scripts/relevo.mjs [--debug /tmp/relevo.png]
 *
 * Gera em public/mapas/ (versionado):
 *   selderom-costa.webp   distância do mar até a terra (meia resolução; branco = 63 px ou mais)
 *   selderom-chao.webp    máscaras: R água, G estrada, B lavoura (o valor é a faixa do plantio)
 *   selderom-relevo.webp  altura em 16 bits (R alto, G baixo), metade da resolução
 *   selderom.json         plantas [x, y, raio, tipo] (0 copa, 1 pinheiro, 2 morta, 3 arbusto, 4 pedra), casas soltas, estradas (ruas),
 *                         ferrovias { pts, fechada, paradas, corte }, pontes [x, y, graus, vão] e lugares [x, y, tipo, graus] (0 vilarejo, 1 moinho, 2 farol, 3 vigia, 4 ruína, 5 cais)
 * As coordenadas são em pixels da arte reduzida a 1600×1200.
 */
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { gravarRelevo } from './lib/relevo.mjs';

const ARTE = 'vault/Imagens/Mesa/mapa_selderom.jpg';
const W = 1600;
const H = 1200;
const N = W * H;
const debug = process.argv[2] === '--debug' ? process.argv[3] : null;

/** onde a cor engana (vinheta das bordas, nuvens do vulcão): é mar */
const MAR = [
  [[0, 300], [40, 300], [40, 500], [66, 520], [96, 600], [150, 640], [152, 820], [118, 842], [160, 880], [164, 1050], [230, 1078], [430, 1056], [500, 990], [680, 1000], [760, 1130], [800, 1200], [0, 1200]],
  [[570, 0], [1040, 0], [1040, 36], [960, 80], [820, 80], [570, 60]],
  [[1060, 30], [1150, 0], [1400, 0], [1400, 60], [1390, 112], [1330, 160], [1290, 150], [1210, 172], [1120, 112]],
  [[1500, 0], [1600, 0], [1600, 590], [1540, 520], [1532, 330], [1568, 310], [1566, 200], [1536, 150], [1500, 60]],
  [[1600, 595], [1560, 660], [1524, 780], [1484, 888], [1400, 900], [1300, 950], [1400, 980], [1445, 1040], [1525, 1100], [1505, 1165], [1400, 1200], [1600, 1200]],
];
/** onde a cor engana ao contrário (brasões, a mancha, o vulcão): é terra. [x, y, raio x, raio y] */
const TERRA = [[1120, 322, 88, 76], [930, 337, 46, 42], [897, 606, 46, 48], [268, 940, 78, 62], [1250, 196, 44, 34], [1488, 152, 36, 36], [600, 785, 34, 26], [63, 462, 24, 34]];
/** rios finos demais para o voto dos vizinhos */
const RIOS = [
  [[130, 452], [165, 458], [192, 440], [185, 405], [205, 380], [255, 375], [275, 345], [310, 320], [350, 290], [390, 255], [425, 238], [470, 258], [505, 295], [560, 322], [590, 345], [615, 385], [628, 440], [640, 490], [680, 520], [760, 525], [820, 550], [855, 545], [872, 520], [868, 470]],
  [[555, 530], [610, 550], [650, 600], [685, 660], [700, 710], [725, 765], [800, 770], [880, 760], [925, 735], [945, 685], [975, 683], [1050, 705], [1095, 708], [1125, 690], [1145, 725], [1180, 692], [1240, 700], [1340, 735]],
  [[385, 615], [390, 660], [385, 740], [350, 790], [340, 820], [335, 850]],
  [[1325, 345], [1300, 375], [1290, 420]],
];
/** lagos inventados, para o interior respirar: [x, y, raio x, raio y] */
const LAGOS = [[508, 420, 24, 15], [262, 610, 20, 27], [255, 790, 26, 14], [690, 395, 17, 12], [760, 600, 15, 10], [1010, 395, 16, 11], [1215, 440, 20, 11], [1120, 556, 24, 11], [440, 330, 14, 9], [1395, 560, 15, 10], [1140, 1040, 15, 9], [1010, 780, 18, 8], [430, 905, 13, 17], [150, 200, 15, 10], [500, 95, 17, 9]];
/** [x, y, raio, altura, rugosidade] */
const PICOS = [
  [292, 232, 72, 1.25, 1], [226, 262, 52, 0.8, 1], [352, 250, 56, 0.85, 1], [188, 286, 40, 0.5, 1], [264, 290, 44, 0.5, 1], [328, 288, 42, 0.45, 1], [398, 238, 40, 0.55, 1],
  [100, 392, 34, 0.55, 1], [112, 446, 34, 0.72, 1], [104, 500, 30, 0.6, 1], [116, 552, 30, 0.62, 1], [138, 598, 22, 0.32, 1],
  [598, 786, 30, 0.62, 0.4], [1248, 192, 40, 0.6, 0.4],
  [470, 170, 70, 0.3, 0.8], [545, 170, 45, 0.24, 0.8], [440, 60, 60, 0.2, 0.7],
  [1420, 160, 60, 0.22, 0.6], [1500, 120, 40, 0.2, 0.6], [1450, 420, 70, 0.2, 0.6],
  [560, 420, 90, 0.2, 0.7], [250, 480, 90, 0.2, 0.7], [420, 760, 90, 0.18, 0.7], [250, 700, 90, 0.2, 0.7],
  [1130, 480, 80, 0.14, 0.6], [1330, 560, 70, 0.2, 0.7], [1520, 620, 60, 0.34, 1], [1500, 720, 50, 0.3, 1],
  [860, 1010, 50, 0.24, 0.7], [1080, 1090, 90, 0.26, 0.7], [1370, 1040, 60, 0.26, 0.8], [1240, 1150, 60, 0.2, 0.7], [840, 1090, 50, 0.24, 0.7],
];
const VULCOES = [[598, 780, 9], [1250, 186, 11]];
const CANION = { x: 1155, y: 704, rx: 192, ry: 98 };
/** a explosão: cratera funda, borda levantada e terra revirada em raios */
const CRATERA = { x: 1118, y: 322, rx: 82, ry: 68, fundo: 0.86 };
const SOMBRA = { x: 385, y: 520, rx: 165, ry: 120 };

/** as cidades desenhadas na arte: [x, y, tem lavoura em volta] */
const CIDADES = {
  lys: [930, 284, 1], volks: [762, 300, 1], iridil: [800, 467, 1], arindor: [948, 588, 1], mirlana: [880, 712, 1], krondur: [864, 797, 1],
  winterfall: [322, 152, 0], udarlon: [265, 30, 0], vikinimar: [92, 68, 0], grogomohoh: [455, 16, 0], yevh: [124, 480, 0],
  lorvendur: [1430, 87, 1], valthenar: [1452, 150, 1], straglon: [1476, 212, 1], turvand: [1480, 340, 1], venetia: [1448, 424, 1], ajula: [1427, 487, 1],
  keluna: [343, 870, 1], york: [206, 918, 1], arisiumar: [203, 1012, 1], phaeris: [868, 1064, 1], kaelidus: [1200, 1074, 1], mayula: [1375, 1089, 1],
};
/** quem se liga a quem por terra; o caminho quem acha é o terreno */
const ESTRADAS = [
  ['lys', 'iridil'], ['lys', 'volks'], ['iridil', 'arindor'], ['arindor', 'mirlana'], ['mirlana', 'krondur'], ['volks', 'winterfall'], ['winterfall', 'udarlon'], ['winterfall', 'vikinimar'], ['udarlon', 'grogomohoh'],
  ['yevh', 'winterfall'], ['yevh', 'keluna'], ['keluna', 'york'], ['york', 'arisiumar'], ['keluna', 'mirlana'], ['turvand', 'venetia'], ['venetia', 'ajula'], ['ajula', 'arindor'], ['lorvendur', 'valthenar'], ['valthenar', 'straglon'], ['straglon', 'turvand'],
  ['phaeris', 'kaelidus'], ['kaelidus', 'mayula'],
];
/**
 * A ferrovia de Sorvine. O traçado é cenário; o que vem da campanha é que há trem de Mirlana para Arindor (S057)
 * e que a linha de Krondur foi destruída (S033, S064). Consertaram? Ver docs/MAPA.md.
 * `por`: por onde a linha passa. `paradas`: índices de `por`. `corte`: [x, y, raio] do trecho que falta.
 */
const FERROVIAS = [
  {
    fechada: true,
    por: [[878, 730], [899, 718], [904, 697], [900, 674], [907, 653], [927, 643], [955, 645], [979, 628], [989, 602], [981, 573], [955, 555], [918, 549], [880, 554], [854, 574], [845, 600], [826, 621], [790, 628], [754, 632], [736, 650], [734, 678], [742, 704], [768, 718], [805, 720], [842, 726]],
    paradas: [0, 6, 8, 19],
  },
  { fechada: false, por: [[884, 734], [891, 746], [893, 760], [891, 773], [887, 784]], paradas: [4], corte: [892, 762, 8] },
];

const { data } = await sharp(ARTE).resize(W, H).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const dentro = (pol, x, y) => {
  let d = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [pol[i], pol[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
};
const borrar = (src, r, passos = 2) => {
  let a = Float32Array.from(src);
  for (let p = 0; p < passos; p++) {
    for (const [n, m, dn, dm] of [[H, W, W, 1], [W, H, 1, W]]) {
      const b = new Float32Array(N);
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += a[i * dn + Math.min(m - 1, Math.max(0, k)) * dm];
        for (let k = 0; k < m; k++) {
          b[i * dn + k * dm] = s / (2 * r + 1);
          s += a[i * dn + Math.min(m - 1, k + r + 1) * dm] - a[i * dn + Math.max(0, k - r) * dm];
        }
      }
      a = b;
    }
  }
  return a;
};
/** troca de lado as manchas pequenas (letras e brasões viram terra; ondas e riscos viram mar) */
const limpar = (m, lado, min) => {
  const visto = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (visto[i] || m[i] !== lado) continue;
    const pilha = [i];
    const ilha = [];
    visto[i] = 1;
    while (pilha.length) {
      const j = pilha.pop();
      ilha.push(j);
      const x = j % W;
      for (const k of [x ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W]) if (k >= 0 && k < N && !visto[k] && m[k] === lado) (visto[k] = 1), pilha.push(k);
    }
    if (ilha.length < min) for (const j of ilha) m[j] = 1 - lado;
  }
};

// ------------------------------------------------ terra ou mar (a tinta preta pega o voto dos vizinhos)
const voto = new Float32Array(N);
const peso = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const [x, y] = [i % W, (i / W) | 0];
  const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  const l = 0.3 * r + 0.59 * g + 0.11 * b;
  const gelo = x < 600 && y < 340 && (l > 212 || (l > 150 && r >= b + 8));
  peso[i] = l < 72 && b - r < 5 ? 0 : 1;
  voto[i] = peso[i] && (gelo || !(g - r >= 2 || b - r > 4)) ? 1 : 0;
}
for (const pol of MAR) {
  const [xs, ys] = [pol.map((p) => p[0]), pol.map((p) => p[1])];
  for (let y = Math.max(0, Math.min(...ys)); y < Math.min(H, Math.max(...ys) + 1); y++) {
    for (let x = Math.max(0, Math.min(...xs)); x < Math.min(W, Math.max(...xs) + 1); x++) if (dentro(pol, x, y)) (voto[y * W + x] = 0), (peso[y * W + x] = 1);
  }
}
for (const [cx, cy, rx, ry] of TERRA) {
  for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) if (Math.hypot((x - cx) / rx, (y - cy) / ry) < 1) (voto[y * W + x] = 1), (peso[y * W + x] = 1);
}
const [v, p] = [borrar(voto, 2), borrar(peso, 2)];
const terra = new Uint8Array(N);
for (let i = 0; i < N; i++) terra[i] = p[i] > 0.02 && v[i] / p[i] > 0.5 ? 1 : 0;
limpar(terra, 1, 120);
limpar(terra, 0, 1300);
for (const r of RIOS) {
  for (let k = 0; k < r.length - 1; k++) {
    const [[x0, y0], [x1, y1]] = [r[k], r[k + 1]];
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
    for (let t = 0; t < n; t++) {
      const [cx, cy] = [Math.round(x0 + ((x1 - x0) * t) / n), Math.round(y0 + ((y1 - y0) * t) / n)];
      for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) if (a * a + b * b <= 16) terra[(cy + b) * W + cx + a] = 0;
    }
  }
}

// ------------------------------------------------ altura
const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const ruido = (x, y) => {
  const [xi, yi] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - xi, y - yi];
  const [u, w] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  return (hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u) * (1 - w) + (hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u) * w;
};
const fbm = (x, y) => ruido(x, y) * 0.5 + ruido(x * 2.1 + 9, y * 2.1) * 0.27 + ruido(x * 4.3, y * 4.3 + 5) * 0.15 + ruido(x * 8.7, y * 8.7) * 0.08;
const crista = (x, y) => 1 - Math.abs(2 * fbm(x, y) - 1);

for (const [cx, cy, rx, ry] of LAGOS) {
  for (let y = cy - ry * 2; y <= cy + ry * 2; y++) {
    for (let x = cx - rx * 2; x <= cx + rx * 2; x++) if (Math.hypot((x - cx) / rx, (y - cy) / ry) < 0.62 + 0.75 * fbm(x / 13 + cx, y / 13)) terra[y * W + x] = 0;
  }
}

const mar = Uint8Array.from(terra, (t) => 1 - t);
const costa = borrar(terra, 3); // falésia curta
const longe = borrar(terra, 22); // 1 no interior
const rio = borrar(mar, 10);
const alt = new Float32Array(N);
for (let i = 0; i < N; i++) {
  if (!terra[i]) continue; // mar: altura 0
  const x = i % W;
  const y = (i / W) | 0;
  const f = fbm(x / 90, y / 90);
  let h = 0.12 + 0.05 * Math.max(0, longe[i] * 2 - 1) + 0.24 * f * f * longe[i] + 0.03 * fbm(x / 24, y / 24);
  for (const [px, py, r, a, k] of PICOS) {
    // fbm < 1, então o alcance nunca passa de 1,3 raio: fora disso nem calcula o ruído
    if (Math.abs(x - px) > r * 1.3 || Math.abs(y - py) > r * 1.3) continue;
    const d = Math.hypot(x - px, y - py) / (r * (0.8 + 0.5 * fbm(x / 26 + px, y / 26)));
    if (d < 1) h += a * (1 - d) ** 1.35 * (1 - k * 0.55 + k * 0.75 * crista(x / 21, y / 21));
  }
  const eixo = Math.hypot((x - CANION.x) / CANION.rx, (y - CANION.y) / CANION.ry);
  const dc = eixo > 1.2 ? 2 : eixo + (fbm(x / 30, y / 30) - 0.5) * 0.34;
  if (dc < 1) {
    // paredões em degraus, com o rio no fundo
    const parede = Math.min(1, (1 - dc) * 2.6) * Math.max(0, 1 - rio[i] * 2.4) * (0.1 + 1.1 * crista(x / 58 + y / 90, y / 24) ** 1.6);
    const deg = parede * 6;
    h += 0.62 * ((Math.floor(deg) + Math.min(1, (deg % 1) * 3)) / 6);
  }
  const ds = Math.hypot((x - SOMBRA.x) / SOMBRA.rx, (y - SOMBRA.y) / SOMBRA.ry);
  if (ds < 1) h += (1 - ds) * 0.22 * crista(x / 15, y / 15);
  for (const [vx, vy, vr] of VULCOES) {
    const d = Math.hypot(x - vx, y - vy) / vr;
    if (d < 1) h -= 0.3 * (1 - d);
  }
  alt[i] = h;
}
// água de dentro (rio, lago) fica quase na altura da terra em volta e desce até o mar; só o mar é zero
const [altV, terraV] = [borrar(alt, 12), borrar(terra, 12)];
const beiraMar = borrar(terra, 26);
const nivel = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const x = i % W;
  const y = (i / W) | 0;
  const w = Math.min(1, Math.max(0, (beiraMar[i] - 0.45) / 0.3));
  const dc = Math.hypot((x - CANION.x) / CANION.rx, (y - CANION.y) / CANION.ry);
  const garganta = Math.min(1, Math.max(0, (dc - 0.8) / 0.35));
  nivel[i] = terraV[i] > 0.02 ? Math.min(0.26, (altV[i] / terraV[i]) * 0.72) * w * w * (3 - 2 * w) * (0.25 + 0.75 * garganta) : 0;
}
const agua = borrar(nivel, 5);
for (let i = 0; i < N; i++) {
  const t = Math.min(1, Math.max(0, (costa[i] - 0.32) / 0.42));
  alt[i] = terra[i] ? agua[i] + Math.max(0.012, alt[i] - agua[i]) * t : agua[i];
}
for (let y = CRATERA.y - 150; y <= CRATERA.y + 150; y++) {
  for (let x = CRATERA.x - 180; x <= CRATERA.x + 180; x++) {
    const i = y * W + x;
    if (!terra[i]) continue;
    const [dx, dy] = [(x - CRATERA.x) / CRATERA.rx, (y - CRATERA.y) / CRATERA.ry];
    const a = Math.atan2(dy, dx);
    // o contorno é dentado como a mancha da arte: raios de comprimento desigual
    const raios = Math.abs(((a * 11) / 6.283 + 20 + 0.9 * ruido(a * 2 + 9, 3)) % 1 - 0.5) * 2;
    const d = Math.hypot(dx, dy) / (0.86 + 0.2 * raios + 0.16 * fbm(x / 22, y / 22));
    if (d < 1) {
      const parede = 1 - d ** 2.6;
      const deg = parede * 5 + 0.5 * fbm(x / 16, y / 16);
      const patamar = (Math.floor(deg) + Math.min(1, (deg % 1) * 2.4)) / 5.4; // a parede cai em patamares
      alt[i] = alt[i] * (1 - parede) + 0.16 * d ** 8 - CRATERA.fundo * Math.min(1, patamar) + 0.05 * crista(x / 9, y / 9) * parede;
    } else if (d < 2) {
      const cai = (1 - (d - 1)) ** 2;
      alt[i] += cai * (0.16 + 0.1 * raios * crista(x / 13, y / 13)) * Math.min(1, costa[i] * costa[i]);
    }
  }
}
const naCratera = (x, y, k = 1.25) => Math.hypot((x - CRATERA.x) / CRATERA.rx, (y - CRATERA.y) / CRATERA.ry) < k;
const altura = borrar(alt, 1);

// ------------------------------------------------ estradas: o caminho mais barato numa grade de 4 px
const G = 4;
const [GW, GH] = [W / G, H / G];
const largo = borrar(terra, 9);
const custo = new Float32Array(GW * GH);
for (let y = 0; y < GH; y++) {
  for (let x = 0; x < GW; x++) {
    const [px, py] = [x * G + 2, y * G + 2];
    const i = py * W + px;
    const ladeira = Math.hypot(altura[i] - altura[Math.min(N - 1, i + 6)], altura[i] - altura[Math.min(N - 1, i + 6 * W)]);
    let k = terra[i] ? 1 + ladeira * 60 + altura[i] * 3 + (costa[i] < 0.95 ? 1.5 : 0) + 1.6 * fbm(px / 40, py / 40) : largo[i] > 0.4 ? 9 : 160;
    if (Math.hypot((px - SOMBRA.x) / SOMBRA.rx, (py - SOMBRA.y) / SOMBRA.ry) < 0.9) k += 9;
    if (naCratera(px, py, 1.5)) k += 40;
    if (Math.hypot((px - CANION.x) / CANION.rx, (py - CANION.y) / CANION.ry) < 1.05) k += 12;
    custo[y * GW + x] = k;
  }
}
const caminho = ([ax, ay], [bx, by]) => {
  const [ini, fim] = [Math.floor(ay / G) * GW + Math.floor(ax / G), Math.floor(by / G) * GW + Math.floor(bx / G)];
  const g = new Float32Array(GW * GH).fill(Infinity);
  const de = new Int32Array(GW * GH).fill(-1);
  // baldes por custo inteiro: Dijkstra sem heap
  const baldes = [];
  const poe = (i, c) => (baldes[Math.floor(c * 2)] ??= []).push(i);
  g[ini] = 0;
  poe(ini, 0);
  for (let b = 0; b < baldes.length; b++) {
    for (let q = 0; baldes[b] && q < baldes[b].length; q++) {
      const i = baldes[b][q];
      if (i === fim) b = baldes.length;
      const [x, y] = [i % GW, (i / GW) | 0];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const [nx, ny] = [x + dx, y + dy];
          if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
          const j = ny * GW + nx;
          const c = g[i] + custo[j] * Math.hypot(dx, dy);
          if (c < g[j] - 1e-4) (g[j] = c), (de[j] = i), poe(j, c);
        }
      }
    }
  }
  const pts = [];
  for (let i = fim; i >= 0; i = de[i]) pts.push([(i % GW) * G + 2, ((i / GW) | 0) * G + 2]);
  return pts.reverse();
};
const macio = (pts) => {
  let p = pts;
  for (let k = 0; k < 3; k++) p = p.map((q, i) => (i && i < p.length - 1 ? [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4] : q));
  return p;
};
const estrada = new Uint8Array(N);
const ruas = [];
const pontes = [];
for (const [de, ate] of ESTRADAS) {
  const pts = macio(caminho(CIDADES[de], CIDADES[ate]));
  let anda = 0;
  let agua = null;
  for (let k = 0; k < pts.length - 1; k++) {
    const [[x0, y0], [x1, y1]] = [pts[k], pts[k + 1]];
    const d = Math.hypot(x1 - x0, y1 - y0);
    for (let t = 0; t < d; t += 0.5, anda += 0.5) {
      const [x, y] = [x0 + ((x1 - x0) * t) / d, y0 + ((y1 - y0) * t) / d];
      const i = Math.round(y) * W + Math.round(x);
      if (mar[i]) {
        agua ??= [x, y];
        continue;
      }
      if (agua) {
        const vao = Math.hypot(x - agua[0], y - agua[1]);
        const [mx, my] = [(x + agua[0]) / 2, (y + agua[1]) / 2];
        if (vao > 3 && vao < 60 && !pontes.some((p) => Math.hypot(p[0] - mx, p[1] - my) < 16)) pontes.push([Math.round(mx), Math.round(my), Math.round((Math.atan2(y - agua[1], x - agua[0]) * 180) / Math.PI), Math.round(vao)]);
        agua = null;
      }
      if (anda % 9 < 6) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) estrada[i + b * W + a] = Math.max(estrada[i + b * W + a], a || b ? 120 : 255); // tracejado de mapa
    }
  }
  ruas.push({ l: 2, pts: pts.filter((_, i) => i % 3 === 0 || i === pts.length - 1).map(([x, y]) => [Math.round(x), Math.round(y)]) });
}

// ------------------------------------------------ ferrovias: curva macia (Catmull-Rom) com um ponto a cada 3 px
const trilho = new Uint8Array(N); // o leito e uma folga de cada lado
const ferrovias = FERROVIAS.map(({ fechada, por, paradas, corte }) => {
  const n = por.length;
  const em = (k) => (fechada ? por[(k + n) % n] : por[Math.min(n - 1, Math.max(0, k))]);
  const fino = [];
  for (let k = 0; k < (fechada ? n : n - 1); k++) {
    const [a, b, c, d] = [em(k - 1), em(k), em(k + 1), em(k + 2)];
    for (let t = 0; t < 1; t += 0.02) fino.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t)));
  }
  fino.push(em(fechada ? 0 : n - 1));
  const total = fino.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - fino[i - 1][0], q[1] - fino[i - 1][1]) : 0), 0);
  const passo = total / Math.round(total / 3);
  const pts = [fino[0]];
  for (let i = 1, falta = passo; i < fino.length; i++) {
    const d = Math.hypot(fino[i][0] - fino[i - 1][0], fino[i][1] - fino[i - 1][1]);
    falta -= d;
    if (falta <= 1e-6) pts.push(fino[i]), (falta += passo);
  }
  if (fechada) pts.length = Math.round(total / 3); // o último é o primeiro
  for (const [x, y] of pts) for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) if (a * a + b * b <= 36) trilho[Math.round(y + b) * W + Math.round(x + a)] = 1;
  const perto = ([x, y]) => pts.reduce((m, q, i) => (Math.hypot(q[0] - x, q[1] - y) < Math.hypot(pts[m][0] - x, pts[m][1] - y) ? i : m), 0);
  return { pts: pts.map((q) => q.map((v) => Number(v.toFixed(1)))), fechada, paradas: paradas.map((i) => perto(por[i])), ...(corte && { corte }) };
});

// ------------------------------------------------ lavouras: retalhos em volta das cidades
const lavoura = new Uint8Array(N);
Object.values(CIDADES).forEach(([cx, cy, tem], n) => {
  if (!tem) return;
  for (let k = 0; k < 26; k++) {
    const a = hash(n, k) * 6.283;
    const d = 27 + 36 * hash(k, n + 3);
    const [fx, fy, gira] = [cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85, hash(k + 9, n) * 3.14];
    const [lw, lh] = [5 + 6 * hash(k, n + 7), 4 + 4 * hash(k, n + 11)];
    const cel = [];
    for (let y = -11; y <= 11; y++) {
      for (let x = -11; x <= 11; x++) {
        const [u, w] = [x * Math.cos(gira) + y * Math.sin(gira), -x * Math.sin(gira) + y * Math.cos(gira)];
        if (Math.abs(u) > lw || Math.abs(w) > lh) continue;
        const i = Math.round(fy + y) * W + Math.round(fx + x);
        cel.push([i, 90 + Math.floor(hash(k, n + 5) * 3) * 50 + (Math.round(u) % 3 === 0 ? 0 : 25)]);
      }
    }
    if (cel.some(([i]) => i < 0 || i >= N || costa[i] < 0.97 || rio[i] > 0.2 || estrada[i] || trilho[i] || lavoura[i] || altura[i] > 0.42)) continue;
    for (const [i, t] of cel) lavoura[i] = t;
  }
});

// ------------------------------------------------ bosques: pinheiros no gelo, copas no resto, galhos secos na Eterna Sombra
const arvores = [];
const ocupa = new Uint8Array(N);
// nomes, brasões e pontos do mapa ficam livres de árvore
const LIVRE = [[115, 50, 190, 80], [235, 120, 75, 65], [795, 340, 210, 125], [895, 300, 75, 72], [715, 640, 170, 80], [860, 570, 75, 78], [850, 700, 62, 45], [835, 790, 60, 32], [575, 575, 65, 40], [345, 465, 95, 70], [125, 465, 70, 90], [240, 865, 105, 40], [225, 905, 80, 95], [960, 1030, 220, 95], [790, 1045, 65, 50], [1170, 1065, 70, 40], [1345, 1080, 60, 45], [1395, 170, 75, 45], [1395, 370, 70, 95], [1460, 400, 50, 60], [1465, 125, 60, 60], [1310, 755, 200, 90], [740, 290, 50, 40], [780, 460, 50, 35], [1405, 85, 55, 30], [1010, 240, 220, 170], [1410, 480, 40, 30], [175, 1000, 60, 40], [330, 865, 45, 30]];
const livre = (x, y) => !LIVRE.some(([a, b, w, h]) => x > a && x < a + w && y > b && y < b + h);
for (let k = 0; k < 160000 && arvores.length < 4600; k++) {
  const [x, y] = [Math.floor(hash(k, 1.7) * W), Math.floor(hash(k, 9.1) * H)];
  const i = y * W + x;
  if (!terra[i] || costa[i] < 0.98 || rio[i] > 0.12 || ocupa[i] || altura[i] > 0.62 || !livre(x, y) || lavoura[i] || estrada[i] || estrada[i + 3] || estrada[i - 3] || naCratera(x, y, 1.45)) continue;
  if (Object.values(CIDADES).some(([a, b]) => Math.hypot(x - a, y - b) < 27)) continue;
  const emSombra = Math.hypot((x - SOMBRA.x) / SOMBRA.rx, (y - SOMBRA.y) / SOMBRA.ry) < 0.95;
  const emCanion = Math.hypot((x - CANION.x) / CANION.rx, (y - CANION.y) / CANION.ry) < 1.1 || (x > 1380 && y > 590 && y < 900);
  if (emCanion) continue;
  const frio = y < 330 && x < 620;
  if (fbm(x / 46 + 40, y / 46) < (emSombra ? 0.5 : frio ? 0.52 : 0.53)) continue;
  const r = (emSombra ? 3 : 2.3) * (0.7 + 0.7 * hash(k, 3.3));
  arvores.push([x, y, Number(r.toFixed(1)), emSombra ? 2 : frio ? 1 : 0]);
  for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) ocupa[i + b * W + a] = 1;
}

// ------------------------------------------------ o que a arte não diz: arbustos, pedras, vilarejos, moinhos, faróis, vigias e ruínas
const longeDe = (x, y, d) => Object.values(CIDADES).every(([a, b]) => Math.hypot(x - a, y - b) > d);
for (let k = 0, moitas = 0, pedras = 0; k < 60000 && (moitas < 1500 || pedras < 700); k++) {
  const [x, y] = [Math.floor(hash(k, 21.7) * W), Math.floor(hash(k, 33.1) * H)];
  const i = y * W + x;
  if (!terra[i] || costa[i] < 0.9 || ocupa[i] || estrada[i] || lavoura[i] || !longeDe(x, y, 26) || naCratera(x, y, 1.02)) continue;
  const ladeira = Math.hypot(altura[i] - altura[i + 5], altura[i] - altura[Math.min(N - 1, i + 5 * W)]);
  const pedra = naCratera(x, y, 1.7) || ladeira > 0.035 || costa[i] < 0.97 || hash(k, 5.5) > 0.86;
  if (pedra ? pedras >= 700 : moitas >= 1500 || (y < 300 && x < 600) || altura[i] > 0.6) continue;
  pedra ? pedras++ : moitas++;
  arvores.push([x, y, Number(((pedra ? 1.5 : 1.3) * (0.6 + hash(k, 8.8))).toFixed(1)), pedra ? 4 : 3]);
}
const casas = [];
const lugares = []; // [x, y, tipo, graus]
const cabe = (x, y, d) => longeDe(x, y, 34) && lugares.every((l) => Math.hypot(l[0] - x, l[1] - y) > d);
const raso = (x, y, r) => {
  for (let a = 0; a < 8; a++) if (!terra[Math.round(y + Math.sin(a * 0.785) * r) * W + Math.round(x + Math.cos(a * 0.785) * r)]) return false;
  return altura[y * W + x] < 0.5;
};
const povoar = (tipo, quantos, dist, serve) => {
  for (let k = 0, n = 0; k < 30000 && n < quantos; k++) {
    const [x, y] = [30 + Math.floor(hash(k, 41.3 + tipo) * (W - 60)), 30 + Math.floor(hash(k, 57.9 + tipo) * (H - 60))];
    if (!terra[y * W + x] || naCratera(x, y, 1.6) || !cabe(x, y, dist) || !serve(x, y)) continue;
    lugares.push([x, y, tipo, Math.round(hash(k, tipo) * 360)]);
    n++;
  }
};
const fora = (x, y) => Math.hypot((x - SOMBRA.x) / SOMBRA.rx, (y - SOMBRA.y) / SOMBRA.ry) > 1 && Math.hypot((x - CANION.x) / CANION.rx, (y - CANION.y) / CANION.ry) > 1.1;
const pertoDaEstrada = (x, y) => [-9, -6, 6, 9].some((d) => estrada[y * W + x + d] || estrada[(y + d) * W + x]) && !estrada[y * W + x];
povoar(0, 34, 42, (x, y) => fora(x, y) && raso(x, y, 11) && pertoDaEstrada(x, y)); // vilarejo de beira de estrada
povoar(0, 20, 60, (x, y) => fora(x, y) && raso(x, y, 11)); // vilarejo perdido
povoar(1, 16, 30, (x, y) => fora(x, y) && raso(x, y, 6) && y > 260); // moinho
povoar(2, 15, 80, (x, y) => costa[y * W + x] > 0.7 && costa[y * W + x] < 0.95 && largo[y * W + x] < 0.62); // farol
povoar(3, 18, 60, (x, y) => raso(x, y, 5) && altura[y * W + x] > 0.24); // torre de vigia
povoar(4, 12, 70, (x, y) => raso(x, y, 9)); // ruína e círculo de pedra
povoar(5, 14, 40, (x, y) => costa[y * W + x] > 0.85 && costa[y * W + x] < 0.98 && fora(x, y)); // aldeia de pescador, com cais
for (const [x, y, tipo, g] of lugares) {
  if (tipo !== 0 && tipo !== 5) continue;
  const n = tipo ? 6 : 7 + Math.floor(hash(x, y) * 6);
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + g;
    const d = 4 + 2.7 * Math.sqrt(k * 3);
    const [cx, cy] = [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.9];
    if (!terra[Math.round(cy) * W + Math.round(cx)] || estrada[Math.round(cy) * W + Math.round(cx)]) continue;
    casas.push([Number(cx.toFixed(1)), Number(cy.toFixed(1)), Number((3 + hash(k, x) * 1.3).toFixed(1)), Number((4.4 + hash(k, y) * 1.8).toFixed(1)), Math.round(hash(x, k) * 180)]);
  }
}
const vazio = new Set();
for (const [x, y] of lugares) arvores.forEach((a, i) => Math.hypot(a[0] - x, a[1] - y) < 14 && vazio.add(i));
const livreDeTrilho = ([x, y]) => !trilho[Math.round(y) * W + Math.round(x)];
const plantas = arvores.filter((a, i) => !vazio.has(i) && livreDeTrilho(a));
const moradas = casas.filter(livreDeTrilho);

/** distância euclidiana exata (Felzenszwalb) de cada pixel de água (m >= 0,5) até a terra mais próxima */
function distancia(m, w, h) {
  const d = new Float64Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = m[i] >= 0.5 ? 1e9 : 0;
  const n = Math.max(w, h);
  const [f, v, z] = [new Float64Array(n), new Int32Array(n), new Float64Array(n + 1)];
  const linha = (ini, passo, len) => {
    for (let q = 0; q < len; q++) f[q] = d[ini + q * passo];
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
      while (s <= z[k]) k--, (s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]));
      v[++k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    for (let q = 0, j = 0; q < len; q++) {
      while (z[j + 1] < q) j++;
      d[ini + q * passo] = (q - v[j]) ** 2 + f[v[j]];
    }
  };
  for (let x = 0; x < w; x++) linha(x, w, h);
  for (let y = 0; y < h; y++) linha(y * w, 1, w);
  return d.map(Math.sqrt);
}

await fs.mkdir('public/mapas', { recursive: true });
const macia = borrar(mar, 1);
const chao = Buffer.alloc(N * 3);
for (let i = 0; i < N; i++) chao[i * 3] = Math.round(macia[i] * 255), (chao[i * 3 + 1] = estrada[i]), (chao[i * 3 + 2] = lavoura[i]);
// o quanto cada ponto do mar dista da terra (até 63 px): a pintura tira daqui o raso, a espuma e as linhas de maré
const ALCANCE = 63;
const ateTerra = distancia(macia, W, H);
const meia = Buffer.alloc((W / 2) * (H / 2));
for (let y = 0; y < H / 2; y++) {
  for (let x = 0; x < W / 2; x++) {
    const i = y * 2 * W + x * 2;
    meia[(y * W) / 2 + x] = Math.round((Math.min(ALCANCE, (ateTerra[i] + ateTerra[i + 1] + ateTerra[i + W] + ateTerra[i + W + 1]) / 4) / ALCANCE) * 255);
  }
}
await Promise.all([
  sharp(meia, { raw: { width: W / 2, height: H / 2, channels: 1 } }).webp({ quality: 94 }).toFile('public/mapas/selderom-costa.webp'),
  sharp(chao, { raw: { width: W, height: H, channels: 3 } }).webp({ lossless: true }).toFile('public/mapas/selderom-chao.webp'),
  gravarRelevo(altura, W, H, 'public/mapas/selderom-relevo.webp'),
  fs.writeFile('public/mapas/selderom.json', JSON.stringify({ w: W, h: H, casas: moradas, arvores: plantas, paredes: [], ruas, trilhos: null, ferrovias, pontes, lugares })),
]);
let topo = 0;
let fundo = 0;
for (const a of altura) (topo = Math.max(topo, a)), (fundo = Math.min(fundo, a));
console.log(`selderom: ${plantas.length} plantas e pedras, ${moradas.length} casas soltas, ${lugares.length} lugares, ${ruas.length} estradas, ${pontes.length} pontes, ${ferrovias.length} ferrovias, topo ${topo.toFixed(2)}, fundo ${fundo.toFixed(2)}`);
if (debug) {
  const o = Buffer.alloc(N * 3);
  for (let i = 0; i < N; i++) {
    const g = Math.min(255, (altura[i] / 1.2) * 255 + 20);
    const cota = Math.abs(((altura[i] / 0.06) % 1) - 0.5) > 0.42 && terra[i];
    o[i * 3] = mar[i] ? 0 : cota ? 55 : g;
    o[i * 3 + 1] = mar[i] ? 40 : cota ? 248 : g;
    o[i * 3 + 2] = mar[i] ? 70 : cota ? 251 : g;
    if (lavoura[i]) (o[i * 3] = lavoura[i]), (o[i * 3 + 1] = 160), (o[i * 3 + 2] = 40);
    if (estrada[i]) (o[i * 3] = 255), (o[i * 3 + 1] = 210), (o[i * 3 + 2] = 90);
  }
  const CORES = [[255, 0, 0], [255, 0, 255], [255, 255, 255], [0, 255, 0], [160, 90, 255], [255, 120, 0]];
  for (const [x, y, t] of lugares) for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) o.set(CORES[t], ((y + b) * W + x + a) * 3);
  for (const f of ferrovias) for (const [x, y] of f.pts) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) o.set([255, 60, 60], ((Math.round(y) + b) * W + Math.round(x) + a) * 3);
  await sharp(o, { raw: { width: W, height: H, channels: 3 } }).png().toFile(debug);
}
