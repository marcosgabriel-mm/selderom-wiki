/**
 * O preparo das pinturas do Rio Fluente, antes de scripts/lugar.mjs erguer a sala. Cada parede ganha a máscara:
 *  - vermelho: as chamas;
 *  - verde: a noite de fora (os três arcos do rio, a porta aberta, as janelas do balcão);
 *  - azul: o fogo da lareira, que se mexe.
 * E faz dois arquivos, `rio.webp` e `rua.webp`: o que se vê pelos arcos e pela porta, completo atrás do que tapa, para ficar lá longe.
 *
 * A PAREDE DA LAREIRA É PROVISÓRIA. A quarta pintura nunca foi gerada (não havia crédito): ela é a parede da porta, espelhada e
 * fechada com o reboco dela mesma, com a lareira da Taverna do Sol Nascente. Quando `taverna-rio-fluente-a-lareira.png` existir em
 * vault/Imagens/Geradas, troque a `arte` em LUGARES, tire `lareira` daqui e acerte as caixas de fogo.
 * As coordenadas são as da pintura.
 */
import sharp from 'sharp';

const [W, H] = [1536, 1024];
const G = 'vault/Imagens/Geradas/';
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
/** os dois lampiões das mesas de perto são os mesmos em toda parede; os dos postes, só nas duas primeiras */
const MESAS = [[134, 648, 182, 712], [1392, 648, 1440, 712]];
const POSTES = pares([[212, 340, 270, 426]]);
const PAREDES = {
  balcao: { fogos: [LUSTRE, ...MESAS, ...POSTES, ...pares([[384, 444, 420, 492], [464, 506, 486, 532], [546, 508, 574, 536], [680, 494, 708, 528], [242, 594, 262, 616], [416, 586, 432, 604]])], vidros: pares([[210, 440, 328, 598], [402, 514, 442, 584], [492, 520, 528, 582]]) },
  rio: { fogos: [LUSTRE, ...MESAS, ...POSTES, ...pares([[422, 468, 456, 506], [634, 466, 666, 504], [628, 576, 654, 618], [262, 578, 284, 614], [408, 578, 430, 612]]), [1, 1, 2, 2]], vidros: [] },
  porta: { fogos: [...MESAS, ...pares([[424, 392, 474, 462]])], vidros: [] },
  lareira: { fogos: [...MESAS.map(([a, b, c, d]) => [W - c, b, W - a, d]), ...pares([[424, 392, 474, 462]]), [596, 440, 692, 512], [846, 440, 944, 512]], vidros: [] },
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
  const px = qual === 'lareira' ? await lareira(arquivo) : await ler(arquivo);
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
      if (qual === 'lareira' && y > 570 && y < 706 && Math.abs(x - 768) < 104) mascara[i + 2] = 255 * smooth(0.34, 0.7, l) * smooth(30, 80, r - b) * smooth(104, 84, Math.abs(x - 768));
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

/** A quarta parede, provisória: a da porta com o vão fechado e a lareira da outra taverna no meio */
async function lareira(arquivo) {
  const base = await sharp(arquivo).removeAlpha().flop().raw().toBuffer();
  const px = Buffer.from(base);
  const vai = (t, n) => (t % (2 * n) < n ? t % (2 * n) : 2 * n - 1 - (t % (2 * n))); // vai e volta, sem emenda
  const de = (x, y, sx, sy, k, claro = 1) => {
    for (let c = 0; c < 3; c++) {
      const i = (y * W + x) * 3 + c;
      px[i] = clamp(px[i] + (base[(sy * W + sx) * 3 + c] * claro - px[i]) * k, 0, 255);
    }
  };
  const reboco = (x, y, k, claro) => de(x, y, 198 + vai(Math.abs(x - 546), 78), 420 + vai(Math.abs(y - 390), 262), k, claro);
  for (let y = 236; y < 722; y++)
    for (let x = 546; x < 990; x++) {
      const beira = Math.min(x - 546, 989 - x);
      // a placa e o ferro dela saem; a viga atrás segue até o meio, e a mão-francesa fica
      if (y < 292) {
        if (beira > 76) reboco(x, y, smooth(76, 82, beira), 1.25);
      } else if (y < 327) {
        if (beira > 80) de(x, y, 566 + vai(x - 628, 58), y, smooth(80, 86, beira));
      } else if (y > 388 || beira > 15) reboco(x, y, smooth(0, 5, y > 388 ? beira : beira - 15), 1.5 - 0.34 * smooth(330, 700, y));
    }
  // a lareira: do meio (769,5) e do pé (763) dela para o meio e o pé daqui, 1,3 vez maior
  const [X, Y, L, A, k] = [610, 436, 320, 328, 1.3];
  const outra = await ler(`${G}taverna-do-sol-nascente-a-lareira.png`);
  const peca = Buffer.alloc(L * A * 4);
  const forma = await mascaraDe([[698, 436], [846, 436], [872, 520], [884, 545], [904, 552], [904, 603], [922, 603], [922, 625], [906, 632], [901, 742], [916, 744], [916, 763], [623, 763], [623, 744], [639, 742], [634, 632], [618, 625], [618, 603], [638, 603], [638, 552], [657, 545], [668, 520]], 1.2);
  for (let y = 0; y < A; y++)
    for (let x = 0; x < L; x++) {
      const [a, b] = [x + X, y + Y];
      // onde havia a bandeira de Serentia, a pedra dos dois lados se espelha
      let s = a;
      if (b < 512 && a > 735 && a < 808) s = a < 771 ? 735 - (a - 736) : 808 + (807 - a);
      const i = (y * L + x) * 4;
      for (let c = 0; c < 3; c++) peca[i + c] = clamp(outra[(b * W + s) * 3 + c] * [0.98, 0.93, 0.86][c], 0, 255);
      peca[i + 3] = forma[b * W + a];
    }
  const lado = [Math.round(L * k), Math.round(A * k)];
  const grande = await cru(peca, L, A, 4).resize(...lado, { kernel: 'lanczos3' }).sharpen({ sigma: 1 }).png().toBuffer();
  const [ex, ey] = [Math.round(768 + (X - 769.5) * k), Math.round(718 + (Y - 763) * k)];
  // a chaminé sobe até a viga: as pedras de cima, espelhadas e um pouco mais estreitas
  const topo = await sharp(await sharp(grande).extract({ left: Math.round((698 - X) * k), top: 2, width: Math.round(148 * k), height: ey - 230 }).flip().png().toBuffer()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < topo.data.length; i += 4) topo.data[i] = 255;
  const alto = await cru(topo.data, topo.info.width, topo.info.height, 4).png().toBuffer();
  // o quadro pendurado na chaminé é o próprio rio, visto pelo arco do meio
  const tela = await sharp(`${G}taverna-rio-fluente-o-rio.png`).extract({ left: 694, top: 470, width: 146, height: 92 }).resize(156, 98).modulate({ brightness: 1.05, saturation: 0.75 }).toBuffer();
  const moldura = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="190" height="136"><rect x="6" y="8" width="180" height="124" fill="#000" opacity=".4"/><rect x="3" y="3" width="180" height="122" fill="#5a3519" stroke="#120a06" stroke-width="3"/><path d="M4 4H182L172 13H14Z" fill="#8a5a30"/><path d="M4 4V124L14 115V13Z" fill="#74481f"/><rect x="14" y="13" width="158" height="102" fill="#120a06"/></svg>`);
  const viga = await cru(px, W, H).extract({ left: 540, top: 196, width: 456, height: 40 }).png().toBuffer();
  const pronta = await cru(px, W, H)
    .composite([
      { input: sombra(ex, ey) },
      { input: alto, left: ex + Math.round((698 - X) * k), top: 232 },
      { input: grande, left: ex, top: ey },
      { input: moldura, left: 675, top: 268 },
      { input: tela, left: 690, top: 283 },
      { input: viga, left: 540, top: 196 },
      { input: calor(), blend: 'soft-light' },
    ])
    .removeAlpha()
    .raw()
    .toBuffer();
  return pronta;
}
/** a chaminé pesa na parede, e o fogo deita no chão */
const sombra = (x, y) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><filter id="b"><feGaussianBlur stdDeviation="9"/></filter></defs><path filter="url(#b)" d="M${x + 96} 236H${x + 326}L${x + 372} ${y + 140}L${x + 420} ${y + 220}V${y + 432}H${x - 4}V${y + 220}L${x + 44} ${y + 140}Z" fill="#0c0704" opacity=".62"/></svg>`);
const calor = () => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="g" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(768 716) scale(330 210)"><stop offset="0" stop-color="#ffb45a" stop-opacity=".8"/><stop offset="1" stop-color="#ffb45a" stop-opacity="0"/></radialGradient></defs><rect y="716" width="${W}" height="308" fill="url(#g)"/></svg>`);
async function mascaraDe(pontos, macio) {
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}"/><polygon points="${pontos.map((q) => q.join(',')).join(' ')}" fill="#fff"/></svg>`)).blur(macio).extractChannel(0).raw().toBuffer();
}
