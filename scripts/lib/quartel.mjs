/**
 * O preparo das pinturas do quartel, antes de scripts/lugar.mjs erguer a sala.
 *  - As quatro saíram com o horizonte em alturas diferentes: `nivelar` desce ou sobe cada uma até a mesma linha.
 *  - `acharCeu` separa o céu das muralhas, porque de noite ele é outro (src/lugares/quartel/tinta.ts).
 *  - No pátio, a marca da explosão sai do chão e vira uma camada: ela só existe depois da S014.
 *  - No portão, a grade sai da pintura e vira uma peça que sobe e desce (grade.webp).
 * As coordenadas são as da pintura original; quem chama só vê a imagem já nivelada.
 */
import sharp from 'sharp';

const [W, H] = [1536, 1024];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const um = (buf) => sharp(buf, { raw: { width: W, height: H, channels: 1 } });
const borrar = (buf, s) => um(Buffer.from(buf)).blur(s).toColourspace('b-w').raw().toBuffer();
/** a altura de uma linha quebrada em x */
const linha = (pts, x) => {
  let i = 0;
  while (i < pts.length - 2 && x >= pts[i + 1][0]) i++;
  const [[a, b], [c, d]] = [pts[i], pts[i + 1]];
  return b + ((d - b) * clamp((x - a) / (c - a || 1)));
};

/** a muralha da cidade, lá longe, atrás do alojamento e da forja: o contorno dela é fraco, e só a cor a separa do céu */
const MURALHA = [[375, 209], [482, 209], [483, 187], [543, 187], [544, 203], [699, 189], [700, 148], [770, 148], [771, 173], [954, 170], [955, 142], [1015, 142], [1016, 164], [1176, 163], [1177, 170], [1370, 170]];
const daMuralha = (x) => (x < 175 ? -1 : x < 300 ? 214 : x < 375 ? 260 : linha(MURALHA, x) + 16);
const CEU = {
  patio: { ate: daMuralha, muralha: true },
  alvos: { ate: () => 240 },
  portao: { ate: (x) => (x < 505 || x > 1035 ? 213 : 154) },
  forja: { ate: daMuralha, muralha: true },
};
const SEMENTES = [[600, 30], [240, 130], [1200, 60], [330, 60], [400, 150], [1130, 150], [1300, 120]];

/** Enche o céu a partir de cima e para no contorno a nanquim das pedras. Volta com 255 onde é céu. */
async function acharCeu(px, { ate, muralha }) {
  const cinza = Buffer.alloc(W * H);
  for (let k = 0; k < W * H; k++) cinza[k] = px[k * 3] * 0.3 + px[k * 3 + 1] * 0.59 + px[k * 3 + 2] * 0.11;
  const macio = await borrar(cinza, 4);
  const livre = (k) => {
    const [x, y] = [k % W, (k / W) | 0];
    if (y >= ate(x) || macio[k] - cinza[k] >= 9) return false;
    return !(muralha && x >= 375 && y > linha(MURALHA, x) - 1 && px[k * 3] - px[k * 3 + 2] > 22);
  };
  const encher = (fila, pode, marca) => {
    const visto = [];
    while (fila.length) {
      const k = fila.pop();
      if (marca[k] || !pode(k)) continue;
      marca[k] = 1;
      visto.push(k);
      const x = k % W;
      if (x) fila.push(k - 1);
      if (x < W - 1) fila.push(k + 1);
      if (k >= W) fila.push(k - W);
      if (k < W * (H - 1)) fila.push(k + W);
    }
    return visto;
  };
  const ceu = new Uint8Array(W * H);
  encher(SEMENTES.map(([x, y]) => y * W + x), livre, ceu);
  // o contorno das nuvens também é escuro: ilha cercada de céu por todos os lados é céu
  const visto = new Uint8Array(W * H);
  for (let k = 0; k < W * 300; k++)
    if (!ceu[k] && !visto[k]) {
      const ilha = encher([k], (i) => !ceu[i], visto);
      if (ilha.length < 3000) for (const i of ilha) ceu[i] = 1;
    }
  return Buffer.from(ceu.map((v) => v * 255));
}

/** Na espessura do arco, o que a grade tapava sai da pedra ao lado, seguindo a curva. No céu, a cor de fora do buraco escorre para dentro até assentar. */
function remendar(px, buraco) {
  for (let k = 0; k < W * H; k++) {
    if (!buraco[k]) continue;
    const [x, y] = [k % W, (k / W) | 0];
    const [a, r] = [Math.atan2((y - 392) / 131, (x - 768) / 149), Math.hypot((x - 768) / 149, (y - 392) / 131)];
    if (r < 0.9) continue;
    for (let s = 1; s < 60; s++) {
      const b = a + (s % 2 ? 1 : -1) * Math.ceil(s / 2) * 0.006;
      const j = Math.round(392 + Math.sin(b) * r * 131) * W + Math.round(768 + Math.cos(b) * r * 149);
      if (buraco[j]) continue;
      for (let c = 0; c < 3; c++) px[k * 3 + c] = px[j * 3 + c];
      buraco[k] = 2;
      break;
    }
  }
  const pontos = [];
  for (let k = 0; k < W * H; k++) if (buraco[k] === 1) pontos.push(k);
  const v = Float32Array.from(px);
  for (let volta = 0; volta < 260; volta++)
    for (const k of volta % 2 ? pontos : [...pontos].reverse())
      for (let c = 0; c < 3; c++) v[k * 3 + c] = (v[(k - 1) * 3 + c] + v[(k + 1) * 3 + c] + v[(k - W) * 3 + c] + v[(k + W) * 3 + c]) / 4;
  for (const k of pontos) for (let c = 0; c < 3; c++) px[k * 3 + c] = v[k * 3 + c];
}

// ---------------------------------------------------------------- o pátio: a marca da explosão
/** a mancha e o pedaço de chão limpo que entra no lugar dela, `abaixo` px mais para baixo */
const MARCA = { x: 765, y: 727, rx: 250, ry: 62, abaixo: 118 };
async function marcaDoChao(px) {
  const limpo = Buffer.from(px);
  // o chão clareia de longe para perto: o remendo leva a luz de onde entra, medida em volta da mancha
  const media = (x0, x1, y) => {
    const m = [0, 0, 0];
    for (let x = x0; x < x1; x++) for (let dy = -4; dy <= 4; dy++) for (let c = 0; c < 3; c++) m[c] += px[((y + dy) * W + x) * 3 + c];
    return m.map((v) => v / ((x1 - x0) * 9));
  };
  const { x: cx, y: cy, rx, ry, abaixo } = MARCA;
  const marca = Buffer.alloc(W * H);
  for (let y = cy - ry; y <= cy + ry; y++) {
    const [aqui1, aqui2] = [media(cx - rx - 40, cx - rx - 5, y), media(cx + rx + 5, cx + rx + 40, y)];
    const la = media(cx - rx, cx + rx, y + abaixo);
    for (let x = cx - rx; x <= cx + rx; x++) {
      const r = Math.hypot((x - cx) / rx, (y - cy) / ry);
      const k = smooth(1, 0.82, r);
      if (!k) continue;
      const i = (y * W + x) * 3;
      const j = ((y + abaixo) * W + x) * 3;
      const lado = (x - cx + rx) / (2 * rx);
      let [antes, depois] = [0, 0];
      for (let c = 0; c < 3; c++) {
        const novo = clamp((px[j + c] / la[c]) * (aqui1[c] + (aqui2[c] - aqui1[c]) * lado), 0, 255);
        limpo[i + c] = px[i + c] + (novo - px[i + c]) * k;
        antes += px[i + c];
        depois += limpo[i + c];
      }
      marca[y * W + x] = 255 * clamp(1 - antes / depois) * smooth(0.08, 0.2, 1 - antes / depois);
    }
  }
  limpo.copy(px);
  return borrar(marca, 0.6);
}

// ---------------------------------------------------------------- o portão: a grade e a cidade lá fora
/** as barras: o meio da central, o passo entre elas e meia largura; as travessas; a ponta dos dentes */
export const GRADE = { x: 768.2, passo: 24.07, meia: 4.2, colunas: 6, travessas: [301.7, 330.8, 360], alta: 5.2, dente: 385 };
/** o vão por onde se vê a rua: reto embaixo e redondo em cima */
const ARCO = [[620, 690], ...Array.from({ length: 25 }, (_, i) => [768 - 149 * Math.cos((i / 24) * Math.PI), 392 - 131 * Math.sin((i / 24) * Math.PI)]), [916, 690]];
/** o céu da rua: a borda de trás do arco em cima, os telhados e o templo embaixo */
const RUA = [
  [626, 467], [645, 467], [645, 436], [648, 428], [652, 436], [653, 468], [662, 467], [680, 460], [702, 456], [702, 412], [708, 394], [715, 412], [715, 448], [737, 438], [738, 426], [746, 420], [756, 408], [768, 394], [780, 408], [792, 420], [799, 426],
  [800, 438], [821, 450], [821, 412], [828, 394], [835, 412], [836, 456], [858, 460], [868, 467], [871, 456], [875, 466], [881, 464], [882, 436], [886, 428], [891, 436], [893, 463], [910, 464],
];
const dentro = (pts, x, y) => {
  let sim = false;
  let d = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [pts[i], pts[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) sim = !sim;
    const [ex, ey] = [xj - xi, yj - yi];
    const k = clamp(((x - xi) * ex + (y - yi) * ey) / (ex * ex + ey * ey));
    d = Math.min(d, Math.hypot(x - xi - ex * k, y - yi - ey * k));
  }
  return sim ? d : -d;
};
const naBarra = (x, y, folga) => {
  const { passo, meia, colunas, travessas, alta, dente } = GRADE;
  const n = Math.round((x - GRADE.x) / passo);
  const dx = Math.abs(x - GRADE.x - n * passo);
  if (Math.abs(n) <= colunas && y < 366 && dx < meia + folga) return true;
  if (Math.abs(n) <= colunas && y >= 364 && y < dente + folga && dx < 5 * clamp((dente - y) / 17) + folga) return true;
  return travessas.some((t) => Math.abs(y - t) < alta + folga) && Math.abs(x - GRADE.x) < GRADE.passo * colunas + 8;
};

/** A grade inteira, do tamanho do vão: a pintura só mostra a ponta dela, então o resto repete o que se vê. */
async function gradeInteira(px, arquivo) {
  const { passo, meia, colunas, travessas, alta, dente } = GRADE;
  const vao = travessas[1] - travessas[0];
  const linhas = 15;
  const [gw, gh] = [Math.ceil(passo * colunas * 2 + 26), Math.ceil(vao * linhas + 40)];
  const E = 2;
  const out = Buffer.alloc(gw * E * gh * E * 4);
  const ler = (x, y, c) => {
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - x0, y - y0];
    const p = (a, b) => px[((y0 + b) * W + x0 + a) * 3 + c];
    return (p(0, 0) * (1 - fx) + p(1, 0) * fx) * (1 - fy) + (p(0, 1) * (1 - fx) + p(1, 1) * fx) * fy;
  };
  for (let j = 0; j < gh * E; j++)
    for (let i = 0; i < gw * E; i++) {
      // contado a partir da ponta dos dentes, para cima
      const y = dente + 3 - (gh - (j + 0.5) / E);
      const x = GRADE.x - gw / 2 + (i + 0.5) / E;
      const n = Math.round((x - GRADE.x) / passo);
      const dx = Math.abs(x - GRADE.x - n * passo);
      const barra = Math.abs(n) <= colunas;
      let a = 0;
      if (barra) a = Math.max(a, y < 366 ? clamp((meia + 0.4 - dx) * E) : clamp((5 * clamp((dente - y) / 17) + 0.3 - dx) * E));
      const t = Math.round((y - travessas[2]) / vao);
      const dy = Math.abs(y - travessas[2] - t * vao);
      if (t <= 0 && Math.abs(x - GRADE.x) < passo * colunas + 9) a = Math.max(a, clamp((alta + 0.3 - dy) * E));
      if (!a) continue;
      // de onde sai a tinta: a célula de mesmo lugar, nas três linhas pintadas, longe da beira do arco
      const fonteY = y > travessas[2] - 0.5 * vao ? y : travessas[1] + (y - travessas[2] - t * vao);
      const fonteX = Math.abs(n) > 4 ? x - Math.sign(n) * passo * (Math.abs(n) - 4) : x;
      const o = (j * gw * E + i) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = Math.min(118, ler(fonteX, fonteY, c));
      out[o + 3] = 255 * a;
    }
  await sharp(out, { raw: { width: gw * E, height: gh * E, channels: 4 } }).webp({ quality: 86, alphaQuality: 92 }).toFile(arquivo);
  return [gw, gh];
}

/** Chama e brasa pintadas, em caixas [x0, y0, x1, y1] */
const FOGOS = {
  patio: [[712, 480, 734, 512], [808, 480, 830, 512]],
  forja: [[974, 540, 1042, 580], [500, 552, 524, 588], [540, 552, 562, 588]],
};

/**
 * Devolve a pintura pronta (`cor`) e a máscara da noite: vermelho é fogo, verde é céu, azul é a marca no chão (pátio)
 * ou a rua atrás da grade (portão).
 */
export async function preparar(arquivo, qual, desce, saida) {
  const { data: px } = await sharp(arquivo).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const ceu = await acharCeu(px, CEU[qual]);
  let azul = Buffer.alloc(W * H);
  if (qual === 'patio') azul = await marcaDoChao(px);
  if (qual === 'portao') {
    const tamanho = await gradeInteira(px, `${saida}/grade.webp`);
    console.log('grade', tamanho.join('x'));
    const buraco = new Uint8Array(W * H);
    for (let y = 255; y < 390; y++) for (let x = 612; x < 925; x++) if (dentro(ARCO, x, y) > 0.5 && naBarra(x, y, 3)) buraco[y * W + x] = 1;
    remendar(px, buraco);
    // o que se vê pelo vão: céu acima dos telhados, e a rua inteira em azul
    for (let y = 255; y < 692; y++)
      for (let x = 612; x < 925; x++) {
        const k = y * W + x;
        const tras = Math.min(smooth(-1, 1, dentro(ARCO, x, y)), smooth(1, -1, Math.hypot((x - 768) / 141, (Math.min(y, 392) - 392) / 114) * 114 - 114));
        const c = tras * smooth(-1, 1, dentro([...RUA, [910, 270], [626, 270]], x, y));
        ceu[k] = Math.max(ceu[k], 255 * c);
        azul[k] = 255 * tras;
      }
  }
  const vermelho = Buffer.alloc(W * H);
  for (const [a, b, c, d] of FOGOS[qual] ?? [])
    for (let y = b; y <= d; y++)
      for (let x = a; x <= c; x++) {
        const i = (y * W + x) * 3;
        vermelho[y * W + x] = 255 * smooth(120, 190, px[i]) * smooth(20, 70, px[i] - px[i + 2]);
      }
  // nivelar: a beira que fica vazia espelha a de dentro
  const de = (y) => {
    const v = y - desce;
    return v < 0 ? -v : v >= H ? 2 * H - 2 - v : v;
  };
  const cor = Buffer.alloc(W * H * 3);
  const mascara = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    px.copy(cor, y * W * 3, de(y) * W * 3, (de(y) + 1) * W * 3);
    for (let x = 0; x < W; x++) {
      const k = de(y) * W + x;
      mascara.set([vermelho[k], ceu[k], azul[k]], (y * W + x) * 3);
    }
  }
  return { cor, mascara };
}
