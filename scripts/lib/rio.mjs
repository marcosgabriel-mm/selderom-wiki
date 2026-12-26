/**
 * O preparo das pinturas do Rio Fluente, antes de scripts/lugar.mjs erguer a sala. Cada parede ganha a máscara:
 *  - vermelho: as chamas;
 *  - verde: a noite de fora (os três arcos do rio, a porta aberta, as janelas do balcão);
 *  - azul: o fogo da lareira, que se mexe.
 * E faz dois arquivos, `rio.webp` e `rua.webp`: o que se vê pelos arcos e pela porta, completo atrás do que tapa, para ficar lá longe.
 * As coordenadas são as da pintura.
 */
import sharp from 'sharp';

const [W, H] = [1536, 1024];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const naCaixa = (lista, x, y) => lista.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d);
const pares = (lista) => lista.flatMap(([a, b, c, d]) => [[a, b, c, d], [W - c, b, W - a, d]]);
const cru = (data, width, height, channels = 3) => sharp(data, { raw: { width, height, channels } });
const ler = (arquivo) => sharp(arquivo).removeAlpha().raw().toBuffer();

const LUSTRE = [600, 84, 936, 262];
/** os dois lampiões das mesas de perto são os mesmos em toda parede, menos na da lareira; os dos postes, só nas duas primeiras */
const MESAS = [[134, 648, 182, 712], [1392, 648, 1440, 712]];
const POSTES = pares([[212, 340, 270, 426]]);
const PAREDES = {
  balcao: { fogos: [LUSTRE, ...MESAS, ...POSTES, ...pares([[384, 444, 420, 492], [464, 506, 486, 532], [546, 508, 574, 536], [680, 494, 708, 528], [242, 594, 262, 616], [416, 586, 432, 604]])], vidros: pares([[210, 440, 328, 598], [402, 514, 442, 584], [492, 520, 528, 582]]) },
  rio: { fogos: [LUSTRE, ...MESAS, ...POSTES, ...pares([[422, 468, 456, 506], [634, 466, 666, 504], [628, 576, 654, 618], [262, 578, 284, 614], [408, 578, 430, 612]]), [1, 1, 2, 2]], vidros: [] },
  porta: { fogos: [...MESAS, ...pares([[424, 392, 474, 462]])], vidros: [] },
  lareira: { fogos: [LUSTRE, [78, 648, 122, 716], [1416, 648, 1468, 716], [200, 318, 248, 384], [1288, 318, 1338, 384], [348, 556, 370, 590], [611, 518, 633, 552], [917, 518, 939, 552], [876, 572, 897, 596], [1150, 446, 1178, 480]], vidros: [[1244, 430, 1356, 596]] },
};

/** os três arcos sobre o rio: meio, meia largura, onde a curva começa e o alto dela */
const ARCOS = [[544, 71, 492, 425], [767.5, 78, 492, 424], [991, 72, 492, 425]];
const noArco = ([cx, l, y0, topo], x, y, folga = 0) => y < 603 - folga && Math.abs(x - cx) < l - folga && (y >= y0 || ((x - cx) / (l - folga)) ** 2 + ((y0 - y) / (y0 - topo - folga)) ** 2 < 1);
/** o lampião e as jarras do meio da mesa tapavam a água, que é onde a última cena acontece: a caixa deles sai da pintura */
const NA_MESA = [684, 562, 858, 624];
const naPorta = (x, y, folga = 0) => y > 424 + folga && y < 664 - folga && Math.abs(x - 768) < 125 - folga && ((x - 768) / 152) ** 2 + ((560 - y) / 137) ** 2 < 1 - folga * 0.01;
const FRADES = [[654, 634, 684, 664], [852, 634, 882, 664]];

export const RIO = [430, 330, 676, 276];
export const RUA = [580, 330, 376, 336];

export async function preparar(arquivo, qual, saida) {
  const px = await ler(arquivo);
  const p = PAREDES[qual];
  if (qual === 'rio') {
    const antes = Buffer.from(px);
    for (let y = 600; y < NA_MESA[3]; y++)
      for (let x = NA_MESA[0]; x < NA_MESA[2]; x++) {
        const t = (x - NA_MESA[0]) % 104;
        antes.copy(px, (y * W + x) * 3, (y * W + 568 + (t < 52 ? t : 103 - t)) * 3, (y * W + 569 + (t < 52 ? t : 103 - t)) * 3);
      }
  }
  const mascara = Buffer.alloc(W * H * 3);
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i += 3) {
      const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      const l = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
      if (naCaixa(p.fogos, x, y)) mascara[i] = 255 * smooth(0.52, 0.76, l) * smooth(24, 60, r - b);
      if (naCaixa(p.vidros, x, y)) mascara[i + 1] = 255 * Math.max(smooth(8, 30, b - r), smooth(0.4, 0.6, l));
      if (qual === 'rio' && ARCOS.some((a) => noArco(a, x, y))) mascara[i + 1] = 255;
      if (qual === 'porta' && naPorta(x, y)) mascara[i + 1] = 255 * (naCaixa(FRADES, x, y) ? smooth(26, 44, b - r) : 1);
      if (qual === 'lareira' && y > 562 && y < 636 && Math.abs(x - 772) < 58) mascara[i + 2] = 255 * smooth(0.34, 0.7, l) * smooth(30, 80, r - b) * smooth(58, 44, Math.abs(x - 772));
    }
  if (qual === 'rio') await completar(px, RIO, (x, y) => ARCOS.some((a) => noArco(a, x, y, 4)) && !naCaixa([NA_MESA], x, y), `${saida}/rio.webp`);
  if (qual === 'porta') await completar(px, RUA, (x, y) => naPorta(x, y, 4) && !naCaixa(FRADES, x, y), `${saida}/rua.webp`, [649, 887]);
  return { cor: px, mascara };
}

/** `dobra`: onde a paisagem se espelha dos dois lados quando o vão é redondo em cima; o que nem o espelho tem é céu.
 * A paisagem inteira: em cada linha, o que está tapado vira o espelho do que está ao lado, e dois espelhos se encontram no meio do pilar */
async function completar(px, [X, Y, L, A], sabe, arquivo, dobra = null) {
  const out = Buffer.alloc(L * A * 3);
  const linhas = Array.from({ length: A }, (_, y) => Array.from({ length: L }, (_, x) => sabe(x + X, y + Y)));
  for (let y = 0; y < A; y++) {
    // acima do vão o céu se espelha; abaixo do peitoril, a linha conhecida mais perto
    const largo = (v) => linhas[v].filter(Boolean).length > L * 0.3;
    let v = y;
    while (!largo(v)) v += y < A / 2 ? 1 : -1;
    if (y < A / 2) v = 2 * v - y;
    const s = linhas[v];
    const cor = (x, c) => px[((v + Y) * W + x + X) * 3 + c];
    for (let x = 0; x < L; x++) {
      let [e, d] = [x, x];
      while (e >= 0 && !s[e]) e--;
      while (d < L && !s[d]) d++;
      const espelho = (borda, para) => {
        const alvo = borda + para * Math.abs(x - borda);
        return s[alvo] ? alvo : borda;
      };
      for (let c = 0; c < 3; c++) {
        const i = (y * L + x) * 3 + c;
        if (s[x]) out[i] = cor(x, c);
        else if (dobra && v + Y < 480 && (e < 0 || d >= L)) {
          const alvo = (x + X < 768 ? 2 * dobra[0] - x - X : 2 * dobra[1] - x - X) - X;
          out[i] = cor(s[alvo] ? alvo : 740 - X, c);
        }
        else if (e < 0) out[i] = cor(espelho(d, 1), c);
        else if (d >= L) out[i] = cor(espelho(e, -1), c);
        else {
          const k = smooth(0.3, 0.7, (x - e) / (d - e));
          out[i] = cor(espelho(e, -1), c) * (1 - k) + cor(espelho(d, 1), c) * k;
        }
      }
    }
  }
  await cru(out, L, A).resize({ width: L * 2, kernel: 'lanczos3' }).sharpen({ sigma: 0.8 }).webp({ quality: 88, smartSubsample: true }).toFile(arquivo);
}
