/**
 * O preparo das pinturas da loja de Melissa, antes de scripts/lugar.mjs erguer a sala. A pintura não muda; só ganha a máscara:
 *  - vermelho: a chama e a lanterna;
 *  - verde: a claridade de fora (o vitral redondo, a rua pela porta e pelas vitrines);
 *  - azul: o que tem luz própria. Na porta, dentro do arco, é o céu. É o líquido dos frascos e, na parede das gavetas, as borboletas nos potes.
 * E ganha o céu da rua inteiro (ceu.webp): atrás do sino e do arco ele continua, e quem entra na loja o vê por trás dos dois.
 * Os três bulbos dos alambiques e o balão ficam fora da máscara: quem pinta o líquido deles é a sala (src/lugares/misturas/tinta.ts).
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
/** a mesma caixa dos dois lados da pintura */
const pares = (lista) => lista.flatMap(([a, b, c, d]) => [[a, b, c, d], [W - c, b, W - a, d]]);

/** a porta da rua: o arco até a folha aberta, sem o sino */
const naRua = (x, y) => x > 671 && x < 841 && y < 706 && y > 545 - 198 * Math.sqrt(clamp(1 - ((x - 768) / 98) ** 2)) && (y > 440 || y > 348) && !(Math.abs(x - 768) < 21 && y < 378);
/** `frascos`: onde há vidro com líquido. `menos`: folhas e flores no meio deles, que têm a mesma cor */
const PAREDES = {
  frente: {
    fogos: [...pares([[455, 325, 497, 400]]), [1003, 658, 1104, 716]],
    frascos: [...pares([[212, 0, 432, 640], [494, 270, 626, 600]]), [212, 480, 600, 622], [1104, 0, 1328, 730], [626, 270, 910, 356]],
    menos: [...pares([[404, 130, 482, 345], [538, 330, 562, 480], [604, 330, 730, 600]]), [1070, 380, 1108, 500], [255, 585, 420, 650]],
    fora: (x, y) => Math.hypot(x - 768, y - 474) < 95,
  },
  alambiques: {
    fogos: [...pares([[455, 304, 498, 386], [574, 531, 658, 578]]), [731, 625, 808, 662]],
    frascos: pares([[212, 0, 432, 640], [458, 430, 520, 535], [540, 392, 580, 432]]),
    menos: [...pares([[404, 130, 482, 360], [212, 500, 300, 610]]), [345, 455, 466, 600]],
    fora: () => false,
  },
  porta: {
    fogos: pares([[226, 246, 276, 352]]),
    frascos: pares([[250, 255, 548, 600]]),
    menos: [...pares([[215, 520, 350, 720]]), [1050, 510, 1136, 570]],
    fora: (x, y) => naRua(x, y),
    vitrine: pares([[250, 196, 545, 600]]),
  },
  gavetas: {
    fogos: pares([[461, 254, 512, 352]]),
    frascos: [...pares([[250, 110, 300, 192], [350, 110, 392, 192], [532, 118, 602, 192]]), [1144, 100, 1290, 192], [405, 505, 670, 610], [955, 530, 1040, 610], [625, 262, 915, 516]],
    menos: pares([[205, 165, 268, 400], [392, 130, 530, 290]]),
    fora: () => false,
  },
};

/** o trecho da pintura que vira o céu: x, y, largura e altura */
const CEU = [664, 336, 184, 152];
async function ceu(px, arquivo, teto) {
  const [X, Y, L, A] = CEU;
  const cor = new Float32Array(L * A * 3);
  const sabe = new Uint8Array(L * A);
  for (let y = 0, i = 0; y < A; y++)
    for (let x = 0; x < L; x++, i++) {
      const [a, b] = [x + X, y + Y];
      // longe do arco, do sino e dos telhados: é céu com certeza
      sabe[i] = naRua(a, b - 6) && naRua(a - 6, b) && naRua(a + 6, b) && !(Math.abs(a - 768) < 30 && b < 390) && b < Math.min(...teto.slice(a - 4, a + 5)) - 3 ? 1 : 0;
      for (let c = 0; c < 3; c++) cor[i * 3 + c] = px[(b * W + a) * 3 + c];
    }
  // o resto se preenche com a média de quem já é céu em volta, primeiro na mesma linha: nuvem é deitada
  for (let i = 0; i < L * A; i++) {
    if (sabe[i]) continue;
    const [x, y] = [i % L, Math.floor(i / L)];
    let [s, soma] = [0, [0, 0, 0]];
    for (let dy = -26; dy <= 26; dy += 2)
      for (let dx = -74; dx <= 74; dx++) {
        const [a, b] = [x + dx, y + dy];
        if (a < 0 || b < 0 || a >= L || b >= A || !sabe[b * L + a]) continue;
        const w = 1 / (1 + (dx * dx) / 90 + (dy * dy) / 3) ** 2;
        s += w;
        for (let c = 0; c < 3; c++) soma[c] += cor[(b * L + a) * 3 + c] * w;
      }
    if (s) for (let c = 0; c < 3; c++) cor[i * 3 + c] = soma[c] / s;
  }
  await sharp(Buffer.from(cor.map((v) => clamp(v, 0, 255))), { raw: { width: L, height: A, channels: 3 } }).resize({ width: L * 3, kernel: 'cubic' }).webp({ quality: 86, smartSubsample: true }).toFile(arquivo);
}

/** até onde vai o céu em cada coluna: desce do arco até a primeira parede, telhado ou chaminé */
function alturaDoCeu(px) {
  const luz = (x, y) => [0, 1, 2].reduce((s, c) => s + px[(y * W + x) * 3 + c] * [0.3, 0.59, 0.11][c], 0) / 255;
  return Array.from({ length: W }, (_, x) => {
    let y = 350;
    while (y < 400 && !naRua(x, y - 7)) y++;
    if (Math.abs(x - 768) < 26) y = 392;
    let escuro = 0;
    for (; y < 548 && escuro < 3; y++) escuro = luz(x, y) < 0.335 ? escuro + 1 : 0;
    return y - 3;
  });
}

export async function preparar(arquivo, qual, saida) {
  const px = await sharp(arquivo).removeAlpha().raw().toBuffer();
  const mascara = Buffer.alloc(W * H * 3);
  const p = PAREDES[qual];
  const teto = qual === 'porta' ? alturaDoCeu(px) : null;
  for (let y = 0, i = 0; y < 760; y++)
    for (let x = 0; x < W; x++, i += 3) {
      const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      const l = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
      if (naCaixa(p.fogos, x, y)) {
        mascara[i] = 255 * smooth(0.36, 0.6, l) * smooth(50, 90, r - b);
        continue;
      }
      if (p.fora(x, y)) {
        mascara[i + 1] = 255;
        // os lampiões e as janelas da rua continuam acesos de noite
        if (teto) {
          mascara[i] = y < 574 && y > 480 ? 255 * smooth(0.5, 0.7, l) * smooth(36, 70, r - b) * smooth(0.68, 0.78, g / Math.max(1, r)) : 0;
          mascara[i + 2] = y < teto[x] ? 255 : 0;
        }
        else mascara[i + 1] = 255 * smooth(0.42, 0.62, l);
        continue;
      }
      if (naCaixa(p.menos, x, y)) continue;
      if (naCaixa(p.frascos, x, y)) {
        const ambar = smooth(0.68, 0.8, (r - b) / Math.max(1, r)) * smooth(0.18, 0.34, l);
        const roxo = smooth(-0.02, 0.1, (b - g) / Math.max(1, r)) * smooth(0.1, 0.19, l) * (p.vitrine ? smooth(2, 12, r - b) : 1);
        const verde = smooth(0.8, 0.93, g / Math.max(1, r)) * smooth(0.22, 0.38, (g - b) / Math.max(1, g)) * smooth(0.14, 0.24, l);
        mascara[i + 2] = 255 * Math.max(ambar, roxo, verde);
      }
      // pela vitrine se vê a rua: o azul da tarde entre um frasco e outro
      if (p.vitrine && naCaixa(p.vitrine, x, y)) mascara[i + 1] = 255 * smooth(4, 26, b - r) * smooth(0.12, 0.3, l) * (1 - mascara[i + 2] / 255);
    }
  if (qual === 'porta') await ceu(px, `${saida}/ceu.webp`, teto);
  return { cor: px, mascara };
}
