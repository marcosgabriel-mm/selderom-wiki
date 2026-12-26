/**
 * O preparo das pinturas do palácio, antes de scripts/lugar.mjs erguer a sala.
 * A máscara: verde é a claridade de fora (cúpula, vitrais, o céu e a cidade nos arcos), vermelho é chama e lanterna, e o azul muda por parede:
 *  - trono e heróis: o ouro, que a sala acende por conta própria;
 *  - varanda: os três vãos. O céu e a cidade saem num arquivo só deles (`fora`), que fica longe de verdade.
 * `heroi`: a pose da página de cada jogador vira estátua. A cor sai, o relevo do traço fica, e a pedra é a das estátuas que o pintor fez.
 * As coordenadas são as da pintura.
 */
import sharp from 'sharp';

const [W, H] = [1536, 1024];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** distância com sinal até um contorno (positiva dentro) */
function dentro(pts, x, y) {
  let d = Infinity;
  let sim = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [pts[i], pts[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) sim = !sim;
    const [ex, ey] = [xj - xi, yj - yi];
    const k = clamp(((x - xi) * ex + (y - yi) * ey) / (ex * ex + ey * ey));
    d = Math.min(d, Math.hypot(x - xi - ex * k, y - yi - ey * k));
  }
  return sim ? d : -d;
}
const pares = (lista) => lista.flatMap(([a, b, c, d]) => [[a, b, c, d], [W - c, b, W - a, d]]);
const naCaixa = (lista, x, y) => lista.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d);
/** ogiva: a janela de ponta, [meio, meia largura, y da ponta, y onde os lados ficam retos, y do pé] */
const naOgiva = (lista, x, y) =>
  lista.some(([cx, meia, ponta, reto, pe]) => {
    const d = Math.abs(x - cx);
    return y >= ponta && y <= pe && d <= meia && (y >= reto || d <= meia * Math.sqrt(clamp((y - ponta) / (reto - ponta))) * 1.04);
  });

/** os três vãos da varanda, contornados na pintura: o arco, o capitel, a coluna, a base e o parapeito */
const DA_ESQUERDA = [[548, 175], [575, 187], [597, 205], [611, 228], [620, 252], [622, 265], [619, 278], [625, 294], [626, 316], [629, 322], [629, 618], [627, 622], [625, 632], [621, 636], [621, 643], [474, 643], [474, 636], [470, 632], [468, 622], [464, 618], [464, 322], [468, 316], [470, 298], [477, 284], [473, 264], [481, 240], [492, 220], [508, 200], [529, 183]];
const DO_MEIO = [[768, 171], [738, 184], [718, 198], [700, 217], [688, 239], [680, 262], [684, 281], [678, 296], [674, 316], [671, 322], [671, 618], [675, 622], [677, 632], [680, 636], [680, 643]];
const ARCOS = [DA_ESQUERDA, [...DO_MEIO, ...DO_MEIO.slice(1).reverse().map(([x, y]) => [1536.5 - x, y])], DA_ESQUERDA.map(([x, y]) => [1536 - x, y])];
/** entre que colunas o céu aparece, em cada vão */
const VAOS = [[464, 629], [671, 865], [907, 1072]];
/** o pedaço da pintura que vira o lado de fora: x, y, largura e altura. Igual em src/lugares/palacio/tinta.ts */
const FORA = [360, 80, 816, 590];
/** os três vãos atrás do trono, os dois da ponta e os vitrais dos lados */
const DO_TRONO = [[769, 33, 302, 372, 520], ...[[698, 21, 314, 366, 520], [618, 21, 392, 430, 530], [255, 36, 96, 170, 580], [334, 28, 160, 216, 578], [483, 21, 316, 354, 612]].flatMap(([x, ...r]) => [[x, ...r], [W - x, ...r]])];
const PAREDES = {
  trono: {
    vidro: (x, y) => ((x - 768) / 172) ** 2 + ((y - 132) / 112) ** 2 < 1 || naOgiva(DO_TRONO, x, y),
    fogos: pares([[308, 612, 350, 652], [452, 640, 484, 668], [550, 660, 566, 690], [580, 666, 594, 692]]),
    ouro: (x, y) => x > 616 && x < 920 && y > 400 && y < 668,
  },
  varanda: { vidro: (x, y) => naOgiva([[264, 36, 104, 170, 550], [1272, 36, 104, 170, 550]], x, y), fogos: [], ouro: null },
  porta: {
    vidro: (x, y) => Math.hypot(x - 768, y - 150) < 118 || naOgiva([[350, 52, 168, 250, 606], [1186, 52, 168, 250, 606]], x, y) || (x > 704 && x < 832 && y > 506 && y < 668),
    fogos: [[748, 334, 788, 394], [756, 414, 780, 452], [760, 466, 776, 492], [762, 496, 774, 518], [704, 550, 728, 600], [718, 610, 734, 630], [730, 550, 748, 570], [800, 556, 828, 584], [784, 588, 800, 604], [802, 604, 820, 624]],
    ouro: null,
  },
  herois: {
    vidro: (x, y) => naOgiva([[768, 66, 226, 330, 452]], x, y),
    fogos: [],
    ouro: (x, y) => y > 60 && y < 800,
  },
};

/**
 * O que se vê da varanda, sem a varanda: o céu e a cidade continuam por trás das colunas e dos arcos, para a câmera poder andar.
 * A transparência diz o que é céu: 1 é céu, metade é cidade (nunca zero, que apagaria a cor).
 */
async function fora(px, arquivo) {
  const [X, Y, L, A] = FORA;
  const cor = (x, y) => [0, 1, 2].map((c) => px[(clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)) * 3 + c]);
  const mistura = (a, b, k) => a.map((v, c) => v + (b[c] - v) * k);
  // acima dos capitéis só há azul: vale a cor da linha, tirada do meio do arco grande
  const azul = (y) => {
    const s = [0, 0, 0];
    for (let x = 752; x < 784; x++) cor(x, Math.max(y, 184)).forEach((v, c) => (s[c] += v / 32));
    return s;
  };
  const beira = (y) => (y < 322 ? 18 : y > 616 ? 13 : 4);
  const daLinha = (x, y) => {
    const m = beira(y);
    const vaos = VAOS.map(([a, b]) => [a + m, b - m]);
    const n = vaos.findIndex(([a, b]) => x <= b || (a > b));
    const [a, b] = vaos[n < 0 ? 2 : n];
    if (n < 0) return cor(2 * b - x, y);
    if (x >= a) return cor(x, y);
    // espelha dos dois lados da coluna e passa de um para o outro no meio dela
    if (!n) return cor(2 * a - x, y);
    const antes = vaos[n - 1][1];
    return mistura(cor(2 * antes - x, y), cor(2 * a - x, y), smooth(0.35, 0.65, (x - antes) / (a - antes)));
  };
  const out = Buffer.alloc(L * A * 4);
  for (let y = 0, i = 0; y < A; y++) {
    const yy = y + Y > 640 ? 1280 - y - Y : y + Y;
    const ceu = yy < 330 ? azul(yy) : null;
    for (let x = 0; x < L; x++, i += 4) {
      const c = yy < 268 ? ceu : ceu ? mistura(ceu, daLinha(x + X, yy), smooth(268, 300, yy)) : daLinha(x + X, yy);
      const l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
      // o céu é frio ou é nuvem, e acaba na serra. O coliseu fura a linha do horizonte
      const coliseu = Math.abs(x + X - 768) < 90 && yy > 506;
      const e = coliseu ? 0 : smooth(24, 4, c[0] - c[2]) * smooth(0.55, 0.66, l) * smooth(520, 494, yy);
      out.set([...c.map(Math.round), Math.round(127 + 128 * (yy < 440 ? 1 : e))], i);
    }
  }
  await sharp(out, { raw: { width: L, height: A, channels: 4 } }).webp({ quality: 86, alphaQuality: 90, smartSubsample: true, exact: true }).toFile(arquivo);
}

export async function preparar(arquivo, qual, saida) {
  const px = await sharp(arquivo).removeAlpha().raw().toBuffer();
  const mascara = Buffer.alloc(W * H * 3);
  const p = PAREDES[qual];
  for (let y = 0, i = 0; y < 880; y++)
    for (let x = 0; x < W; x++, i += 3) {
      const l = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255;
      const amarelo = px[i] - px[i + 2];
      if (naCaixa(p.fogos, x, y)) mascara[i] = 255 * smooth(0.7, 0.88, l);
      if (p.vidro(x, y)) mascara[i + 1] = 255 * smooth(0.36, 0.5, l);
      if (p.ouro?.(x, y)) mascara[i + 2] = 255 * smooth(38, 78, amarelo);
      // na varanda o azul é o vão. No alto quem separa é a cor (o céu é azul, o arco é ouro); embaixo, o contorno
      if (qual === 'varanda' && y > 160 && y < 650) {
        const d = Math.max(...ARCOS.map((c) => dentro(c, x, y)));
        mascara[i + 2] = 255 * Math.max(smooth(-0.5, 1.5, d - (y < 322 ? 3 : 0)), y < 322 && d > -7 ? smooth(6, 26, -amarelo) : 0);
      }
    }
  if (qual === 'varanda') await fora(px, `${saida}/fora.webp`);
  return { cor: px, mascara };
}

// ---------------------------------------------------------------- as estátuas
/** a pedra das estátuas do salão, da linha de nanquim ao fio de luz */
const PEDRA = [[0, [44, 36, 34]], [0.2, [96, 82, 76]], [0.45, [160, 143, 132]], [0.68, [205, 190, 177]], [0.88, [236, 225, 212]], [1, [250, 243, 233]]];
export const pedra = (t) => {
  for (let k = 1; k < PEDRA.length; k++)
    if (t <= PEDRA[k][0]) {
      const [[a, x], [b, y]] = [PEDRA[k - 1], PEDRA[k]];
      return x.map((v, i) => v + ((y[i] - v) * (t - a)) / (b - a));
    }
  return PEDRA.at(-1)[1];
};
/** média de caixa, três vezes: quase uma gaussiana */
function borrar(v, w, h, r) {
  let a = v;
  for (let k = 0; k < 3; k++)
    for (const [n, m, dx, dy] of [[w, h, 1, w], [h, w, w, 1]]) {
      const o = new Float32Array(w * h);
      for (let j = 0; j < m; j++) {
        let s = 0;
        for (let i = -r; i <= r; i++) s += a[j * dy + clamp(i, 0, n - 1) * dx];
        for (let i = 0; i < n; i++) {
          o[j * dy + i * dx] = s / (2 * r + 1);
          s += a[j * dy + Math.min(n - 1, i + r + 1) * dx] - a[j * dy + Math.max(0, i - r) * dx];
        }
      }
      a = o;
    }
  return a;
}
export async function heroi(id, arquivo, alto = 760) {
  const { data, info } = await sharp(await sharp(`public/recortes/${id}/pose.webp`).trim({ threshold: 4 }).toBuffer()).resize({ height: alto }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const n = w * h;
  const [luz, corpo] = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    corpo[i] = Math.min(1, (data[i * 4 + 3] / 255) * 1.6); // chama e magia também viram pedra
    luz[i] = (data[i * 4] * 0.32 + data[i * 4 + 1] * 0.5 + data[i * 4 + 2] * 0.18) / 255;
  }
  const media = (v, r, dentro) => borrar(v.map((x, i) => x * corpo[i]), w, h, r).map((x, i) => x / Math.max(1e-3, dentro[i]));
  const [perto, longe, beira] = [borrar(corpo, w, h, 9), borrar(corpo, w, h, 30), borrar(corpo, w, h, 2)];
  const m = media(luz, 9, perto);
  const m2 = media(luz.map((x) => x * x), 9, perto);
  const geral = media(luz, 30, longe);
  const ordem = [...geral].filter((_, i) => corpo[i] > 0.9).sort((a, b) => a - b);
  const [lo, hi] = [ordem[Math.floor(ordem.length * 0.05)], ordem[Math.floor(ordem.length * 0.95)]];
  const out = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const [x, y] = [i % w, Math.floor(i / w)];
    // o traço, medido contra a vizinhança: roupa preta e pele clara viram a mesma pedra
    const relevo = clamp((luz[i] - m[i]) / (Math.sqrt(Math.max(0, m2[i] - m[i] * m[i])) + 0.035), -2.2, 2.2);
    const forma = clamp((geral[i] - lo) / Math.max(0.05, hi - lo)) - 0.5;
    const veio = Math.sin((x * 0.6 + y * 0.35) * 0.02 + 3 * Math.sin(y * 0.011 + x * 0.006));
    const t = (0.64 + 0.2 * relevo + 0.16 * forma + 0.04 * veio) * (1 - (y / h) * 0.14) * (0.3 + 0.7 * clamp((beira[i] - 0.55) / 0.35));
    pedra(clamp(t)).forEach((v, c) => (out[i * 4 + c] = v));
    out[i * 4 + 3] = 255 * clamp((corpo[i] - 0.35) / 0.4);
  }
  await sharp(out, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 82, alphaQuality: 88 }).toFile(arquivo);
}
