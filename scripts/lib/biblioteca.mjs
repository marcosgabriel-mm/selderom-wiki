/**
 * O preparo das pinturas da biblioteca, antes de scripts/lugar.mjs erguer a sala.
 *  - A cúpula e as janelas vão para a máscara (verde), porque de noite o vidro escurece e ganha estrelas.
 *  - O relógio da torre perde os ponteiros: quem os desenha é a sala, na hora de quem visita (src/lugares/biblioteca/tinta.ts).
 *  - A carta perde o leão, o morcego, o Sol e a Lua, que viram uma camada (figuras.webp). Eles só voltam quando alguém liga as estrelas.
 *  - A luz que entra pela porta e se deita no chão fica no azul: com a porta fechada ela não existe.
 *  - lys.bin: cada ponto de tinta das figuras e o lugar dele na planta de Lys. O muro da cidade no mapa da mesa é um leão.
 * As coordenadas são as da pintura.
 */
import fs from 'node:fs/promises';
import sharp from 'sharp';

const [W, H] = [1536, 1024];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const naCaixa = (lista, x, y) => lista.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d);
/** a mesma caixa dos dois lados da pintura */
const pares = (lista) => lista.flatMap(([a, b, c, d]) => [[a, b, c, d], [W - c, b, W - a, d]]);

const JANELAS = pares([[332, 40, 366, 142], [390, 88, 434, 188], [474, 140, 514, 222], [538, 160, 580, 234]]);
/** `cupula`: até que altura o teto é vidro, no meio e nas pontas dele. `vidros`: as janelas. `fogos`: lampião e luminária acesos */
const PAREDES = {
  torre: { cupula: [768, 100, 330, 0], vidros: JANELAS, fogos: pares([[224, 316, 260, 372], [118, 696, 170, 726], [522, 346, 540, 374]]) },
  estrelas: { cupula: [768, 132, 400, 0], vidros: pares([[282, 44, 324, 152], [414, 124, 462, 216]]), fogos: pares([[466, 336, 498, 396], [484, 522, 510, 574]]) },
  porta: { cupula: [768, 62, 320, 0], vidros: [...pares([[332, 46, 366, 146], [394, 88, 438, 188], [466, 116, 510, 210]]), [606, 126, 930, 284]], fogos: pares([[240, 344, 284, 410]]) },
  balcao: { cupula: [768, 118, 330, 0], vidros: [...pares([[334, 46, 364, 142], [390, 92, 432, 186], [474, 140, 512, 220], [538, 160, 578, 234]]), [716, 100, 822, 342]], fogos: [[848, 482, 914, 522]] },
};
const VAO = [722, 326, 816, 746];
/** por onde a luz da porta se deita no chão */
const RAIO = [[716, 746], [822, 746], [1010, 930], [526, 930]];

export async function preparar(arquivo, qual, saida) {
  const px = await sharp(arquivo).removeAlpha().raw().toBuffer();
  const mascara = Buffer.alloc(W * H * 3);
  const p = PAREDES[qual];
  const [cx, topo, meia] = p.cupula;
  for (let y = 0, i = 0; y < 760; y++)
    for (let x = 0; x < W; x++, i += 3) {
      const l = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255;
      const amarelo = px[i] - px[i + 2];
      if (naCaixa(p.fogos, x, y)) mascara[i] = 255 * smooth(0.55, 0.82, l);
      // vidro é claro e frio; a pedra do caixilho é quente
      const k = (x - cx) / meia;
      const dentro = Math.abs(k) < 1 && y < topo * Math.sqrt(1 - k * k) + 4;
      if (dentro) mascara[i + 1] = 255 * smooth(36, 16, amarelo) * smooth(0.52, 0.66, l);
      else if (naCaixa(p.vidros, x, y)) mascara[i + 1] = 255 * smooth(34, 18, amarelo) * smooth(0.55, 0.7, l);
      if (qual === 'porta' && naCaixa([VAO], x, y)) mascara[i + 1] = 255;
    }
  if (qual === 'porta') luzNoChao(px, mascara);
  if (qual === 'torre') semPonteiros(px);
  if (qual === 'estrelas') await tirarFiguras(px, saida);
  return { cor: px, mascara };
}

function dentroDe(pts, x, y) {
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
function luzNoChao(px, mascara) {
  for (let y = 746; y < 940; y++)
    for (let x = 440; x < 1100; x++) {
      const i = (y * W + x) * 3;
      const l = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255;
      mascara[i + 2] = 255 * smooth(-30, 40, dentroDe(RAIO, x, y)) * smooth(0.2, 0.6, l) * smooth(940, 820, y);
    }
}

// ---------------------------------------------------------------- o relógio
export const RELOGIO = { x: 768.3, y: 375.5, r: 25.4 };
function semPonteiros(px) {
  const { x: cx, y: cy, r } = RELOGIO;
  // o azul do miolo, tirado do pedaço de baixo, que os ponteiros não cobrem
  const amostra = [];
  for (let y = 384; y < 400; y++) for (let x = 752; x < 785; x++) if (Math.abs(x - cx) > 4 && Math.hypot(x - cx, y - cy) < 24) amostra.push((y * W + x) * 3);
  for (let y = Math.floor(cy - r); y <= cy + r; y++)
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const k = smooth(r, r - 1.5, Math.hypot(x - cx, y - cy));
      if (!k) continue;
      const i = (y * W + x) * 3;
      const de = amostra[(x * 7 + y * 131) % amostra.length];
      for (let c = 0; c < 3; c++) px[i + c] += (px[de + c] - px[i + c]) * k;
    }
}

// ---------------------------------------------------------------- a carta das estrelas
/** o pedaço da parede que a camada cobre, e o dobro do tamanho dele em px */
export const CARTA = { x: 528, y: 206, w: 480, h: 480 };
/** onde está cada figura, com folga: o leão, o morcego, o Sol e a Lua */
const FIGURAS = [
  [[632, 300], [650, 280], [700, 272], [718, 290], [714, 312], [770, 296], [800, 262], [840, 254], [866, 284], [866, 330], [886, 350], [884, 370], [846, 378], [846, 396], [806, 396], [770, 366], [746, 372], [740, 406], [700, 406], [690, 392], [676, 408], [646, 408], [644, 380], [660, 344], [636, 346]],
  [[826, 432], [838, 402], [862, 388], [890, 388], [910, 400], [940, 386], [966, 390], [979, 404], [982, 433], [948, 452], [918, 468], [900, 452]],
  [[562, 440], [600, 402], [650, 402], [716, 460], [716, 504], [640, 556], [572, 530]],
  [[832, 452], [884, 448], [924, 480], [928, 548], [896, 582], [848, 582], [800, 532], [804, 512], [832, 522], [862, 514], [868, 492], [842, 478]],
];
async function tirarFiguras(px, saida) {
  // de que figura é cada ponto (1 a 4), e o quanto ele é tinta dourada
  const qual = new Uint8Array(W * H);
  const ouro = new Float32Array(W * H);
  for (let y = CARTA.y; y < CARTA.y + CARTA.h; y++)
    for (let x = CARTA.x; x < CARTA.x + CARTA.w; x++) {
      const k = y * W + x;
      const q = FIGURAS.findIndex((f) => dentroDe(f, x, y) > 0);
      if (q < 0) continue;
      qual[k] = q + 1;
      ouro[k] = smooth(-14, 62, px[k * 3] - px[k * 3 + 2]);
    }
  // o papel azul por baixo: a média de quem não é tinta em volta
  const limpo = Buffer.from(px);
  for (let y = CARTA.y; y < CARTA.y + CARTA.h; y++)
    for (let x = CARTA.x; x < CARTA.x + CARTA.w; x++) {
      const k = y * W + x;
      if (!qual[k]) continue;
      const m = [0, 0, 0];
      let peso = 0;
      for (let a = -15; a <= 15; a++)
        for (let b = -15; b <= 15; b++) {
          const j = k + a * W + b;
          const f = Math.max(0, 1 - 1.3 * smooth(-24, -8, px[j * 3] - px[j * 3 + 2])) ** 2 + 1e-5;
          peso += f;
          for (let c = 0; c < 3; c++) m[c] += px[j * 3 + c] * f;
        }
      const borda = smooth(0, 6, dentroDe(FIGURAS[qual[k] - 1], x, y));
      // um resto do grão do papel, para a mancha limpa não parecer lisa
      const grao = ((x * 73 + y * 151) % 17) / 17 - 0.5;
      for (let c = 0; c < 3; c++) limpo[k * 3 + c] = clamp(px[k * 3 + c] + (m[c] / peso + grao * 5 - px[k * 3 + c]) * borda, 0, 255);
    }
  px.set(limpo);
  // a camada: leão no vermelho, morcego no verde, Sol e Lua no azul (o meio da carta separa um da outra)
  const { x: x0, y: y0, w, h } = CARTA;
  const camada = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = (y + y0) * W + x + x0;
      if (qual[k]) camada[(y * w + x) * 3 + Math.min(2, qual[k] - 1)] = 255 * ouro[k];
    }
  await sharp(camada, { raw: { width: w, height: h, channels: 3 } }).resize(w * 2, h * 2, { kernel: 'lanczos3' }).webp({ quality: 88, smartSubsample: true }).toFile(`${saida}/figuras.webp`);
  await planta(qual, ouro, saida);
}

// ---------------------------------------------------------------- a cidade
/** onde a planta cabe na carta: o meio dela no mapa (px de 1280×720), o meio na pintura e a escala */
export const PLANTA = { de: [553, 372], para: [768, 438], escala: 0.525 };
/** sorteio que dá sempre o mesmo resultado: rodar o script de novo não muda o arquivo */
const sorteio = (semente) => () => (semente = (semente * 16807) % 2147483647) / 2147483647;
async function planta(qual, ouro, saida) {
  const lys = JSON.parse(await fs.readFile('public/mapas/serentia.json', 'utf8'));
  const sorte = sorteio(77);
  const naCarta = ([x, y]) => PLANTA.para.map((m, i) => m + ([x, y][i] - PLANTA.de[i]) * PLANTA.escala);
  const pela = (pts, passo, treme = 0) => {
    const out = [];
    for (let i = 1; i < pts.length; i++) {
      const [[a, b], [c, d]] = [pts[i - 1], pts[i]];
      const n = Math.max(1, Math.round((Math.hypot(c - a, d - b) * PLANTA.escala) / passo));
      for (let k = 0; k < n; k++) out.push(naCarta([a + ((c - a) * k) / n + (sorte() - 0.5) * treme, b + ((d - b) * k) / n + (sorte() - 0.5) * treme]));
    }
    return out;
  };
  const [muro, dentro, palacio] = lys.paredes.map((p) => p.pts);
  const destinos = [
    // o leão vira o muro; o morcego, as ruas; o Sol e a Lua, as casas
    { figuras: [1], brilho: 1, pontos: pela(muro, 0.8, 1.2) },
    { figuras: [2], brilho: 0.4, pontos: [...lys.ruas.flatMap((r) => pela(r.pts, 2.4, 2)), ...pela(dentro, 2.4, 1)] },
    { figuras: [3, 4], brilho: 0.8, pontos: pela([...palacio, palacio[0]], 1.4, 1) },
    {
      figuras: [3, 4],
      brilho: 0.55,
      pontos: lys.casas.flatMap(([x, y, l, a, g]) => {
        const [s, c] = [Math.sin((g * Math.PI) / 180), Math.cos((g * Math.PI) / 180)];
        const quinas = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([i, j]) => [x + (i * l * c) / 2 - (j * a * s) / 2, y + (i * l * s) / 2 + (j * a * c) / 2]);
        return pela(quinas, 2.6);
      }),
    },
  ];
  const tinta = [1, 2, 3, 4].map((q) => {
    const pts = [];
    for (let k = 0; k < W * H; k++) if (qual[k] === q && ouro[k] > 0.75) pts.push([k % W, (k / W) | 0]);
    return pts;
  });
  const linhas = destinos.flatMap(({ figuras, brilho, pontos }) =>
    pontos.map(([x, y]) => {
      const de = tinta[figuras[Math.floor(sorte() * figuras.length)] - 1];
      const [a, b] = de[Math.floor(sorte() * de.length)];
      return [a, b, x, y, brilho];
    }),
  );
  // embaralhado: num aparelho fraco desenha-se só o começo da lista, e a cidade continua inteira
  for (let i = linhas.length - 1; i > 0; i--) {
    const j = Math.floor(sorte() * (i + 1));
    [linhas[i], linhas[j]] = [linhas[j], linhas[i]];
  }
  // x e y em 1/16 de px, brilho em 1/1000
  await fs.writeFile(`${saida}/lys.bin`, Buffer.from(Uint16Array.from(linhas.flatMap(([a, b, x, y, v]) => [a * 16, b * 16, x * 16, y * 16, v * 1000])).buffer));
  console.log('lys.bin:', linhas.length, 'pontos');
}
