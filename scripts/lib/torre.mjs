/**
 * O preparo das pinturas da Torre de Vesirion, antes de scripts/lugar.mjs erguer a sala. Cada parede ganha a máscara:
 *  - vermelho: as chamas;
 *  - verde: a claridade de fora (o vitral azul, a cidade pela janela, o salão no fim do corredor);
 *  - azul: o que é só desta casa. Na porta, a madeira entre os filetes de ouro; na vitrine, os cinco violinos.
 * E faz três arquivos:
 *  - fora.webp: Mirlana de noite, sem os caixilhos, para ficar lá longe e correr por trás deles;
 *  - folha.webp: a porta sem as cordas, que são da sala (src/lugares/torre/tinta.ts);
 *  - camara.webp: um vão da sala redonda que há atrás da porta, montado com a pedra e a coluna das pinturas.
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

/** a madeira da porta, do alto até a soleira, pelo lado esquerdo do meio */
const MEIO = 768.5;
const CORPO = [[768.5, 443], [744, 446], [724, 455], [707, 470], [697, 487], [690, 505], [688, 515], [693, 519], [702, 526], [709, 540], [711, 555], [709, 570], [702, 585], [693, 594], [687, 598], [687, 606], [685, 618], [679, 635], [675, 652], [675, 670], [681, 690], [692, 707], [705, 720], [712.5, 730], [715.5, 738]];
const PORTA = [...CORPO, ...CORPO.slice(1).reverse().map(([x, y]) => [2 * MEIO - x, y])];
export const CORDAS = [748, 758, 768.5, 778.8, 789];

const LUSTRE = [620, 55, 916, 192];
const PAREDES = {
  porta: { fogos: [LUSTRE, ...pares([[554, 482, 602, 516], [554, 620, 588, 652]]), [438, 596, 486, 642]], azul: [[722, 228, 814, 384]] },
  corredor: { fogos: [...pares([[534, 478, 580, 514], [626, 550, 652, 586], [658, 588, 678, 612], [674, 606, 690, 628]]), [1016, 655, 1052, 704]], azul: [[718, 88, 818, 236]] },
  janela: { fogos: pares([[438, 420, 484, 464], [410, 538, 460, 586]]), azul: [] },
  violinos: { fogos: [LUSTRE, ...pares([[482, 406, 528, 450], [562, 518, 604, 562], [398, 574, 450, 626]])], azul: [[722, 228, 814, 402]] },
};

/** o vidro da janela grande: abaixo das flores de pedra só há caixilho em pé; lá em cima manda a cor */
const BARRAS = [590.5, 634, 702, 768, 834.5, 902, 945.5];
function noVidro(px, x, y) {
  if (x < 527 || x > 1008 || y < 58 || y > 665) return 0;
  const i = (y * W + x) * 3;
  if (y > 262) return BARRAS.some((b) => Math.abs(x - b) < 5) ? 0 : 1;
  // a lua é branca, e também é céu
  return Math.hypot(x - 864, y - 262) < 34 && Math.abs(x - 834.5) > 5 ? 1 : smooth(4, 22, px[i + 2] - px[i]);
}
export const FORA = [520, 50, 496, 620];

export async function preparar(arquivo, qual, saida) {
  const px = await sharp(arquivo).removeAlpha().raw().toBuffer();
  const p = PAREDES[qual];
  // dois reflexos frios no vidro dos violinos, que pareciam lâmpada: viram vidro
  if (qual === 'violinos')
    for (let y = 460; y < 494; y++)
      for (let x = 648; x < 888; x++) {
        if (x > 686 && x < 850) continue;
        const i = (y * W + x) * 3;
        const k = smooth(118, 150, px[i + 2]) * smooth(2, 16, px[i + 2] - px[i]);
        for (let c = 0; c < 3; c++) px[i + c] = Math.round(px[i + c] + ([88, 90, 98][c] - px[i + c]) * k);
      }
  const mascara = Buffer.alloc(W * H * 3);
  const porta = qual === 'porta' ? await forma(PORTA) : null;
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i += 3) {
      const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      const l = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
      if (naCaixa(p.fogos, x, y)) mascara[i] = 255 * smooth(0.62, 0.8, l) * smooth(24, 60, r - b);
      if (naCaixa(p.azul, x, y)) mascara[i + 1] = 255 * Math.max(smooth(24, 60, b - r), Math.hypot(x - 790, y - (qual === 'corredor' ? 165 : 299)) < 11 ? 1 : 0);
      if (qual === 'janela') mascara[i + 1] = 255 * noVidro(px, x, y);
      if (qual === 'corredor') {
        // o salão claro no fim, e o que ele espalha no chão e nas colunas
        const vao = Math.abs(x - 768) < 134 && y > 330 && y < 1024;
        if (vao) mascara[i + 1] = 255 * Math.max(smooth(0.5, 0.72, l) * smooth(26, 4, r - b), smooth(70, 30, Math.hypot((x - 768) * 1.1, y - 595)));
      }
      if (porta) mascara[i + 2] = porta[y * W + x];
      if (qual === 'violinos' && y > 503 && y < 600)
        for (const cx of [666, 717, 768.5, 820, 870.5]) if (Math.abs(x - cx) < 17) mascara[i + 2] = 255 * smooth(22, 46, r - b) * smooth(17, 14, Math.abs(x - cx));
    }
  if (qual === 'janela') await fora(px, `${saida}/fora.webp`);
  if (qual === 'porta') await folha(px, `${saida}/folha.webp`);
  if (qual === 'corredor') await camara(`${saida}/camara.webp`);
  return { cor: px, mascara };
}

/** um polígono da pintura, com a beira lisa */
async function forma(pontos) {
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}"/><polygon points="${pontos.map((q) => q.join(',')).join(' ')}" fill="#fff"/></svg>`)).extractChannel(0).raw().toBuffer();
}

/** o trecho da janela sem caixilho: cada ponto tapado vira a média dos vizinhos que são paisagem, na mesma linha antes de tudo */
async function fora(px, arquivo) {
  const [X, Y, L, A] = FORA;
  const cor = new Float32Array(L * A * 3);
  const sabe = new Uint8Array(L * A);
  for (let y = 0, i = 0; y < A; y++)
    for (let x = 0; x < L; x++, i++) {
      const [a, b] = [x + X, y + Y];
      sabe[i] = [-3, 0, 3].every((d) => noVidro(px, a + d, b) > 0.9) && noVidro(px, a, b - 2) > 0.9 && noVidro(px, a, Math.min(665, b + 2)) > 0.9 ? 1 : 0;
      for (let c = 0; c < 3; c++) cor[i * 3 + c] = px[(b * W + a) * 3 + c];
    }
  for (let i = 0; i < L * A; i++) {
    if (sabe[i]) continue;
    const [x, y] = [i % L, Math.floor(i / L)];
    // entre as flores de pedra o céu está longe: a procura abre com a altura
    const alcance = y < 215 ? 60 : 14;
    const alto = y < 215 ? 24 : 4;
    let [s, soma] = [0, [0, 0, 0]];
    for (let dy = -alto; dy <= alto; dy += 2)
      for (let dx = -alcance; dx <= alcance; dx++) {
        const [a, b] = [x + dx, y + dy];
        if (a < 0 || b < 0 || a >= L || b >= A || !sabe[b * L + a]) continue;
        const w = 1 / (1 + (dx * dx) / 12 + (dy * dy) / 2) ** 2;
        s += w;
        for (let c = 0; c < 3; c++) soma[c] += px[((b + Y) * W + a + X) * 3 + c] * w;
      }
    if (s) for (let c = 0; c < 3; c++) cor[i * 3 + c] = soma[c] / s;
    else [cor[i * 3], cor[i * 3 + 1], cor[i * 3 + 2]] = [12, 30, 84];
  }
  await cru(Buffer.from(cor.map((v) => clamp(v, 0, 255))), L, A).resize({ width: L * 2, kernel: 'lanczos3' }).sharpen({ sigma: 0.8 }).webp({ quality: 86, smartSubsample: true }).toFile(arquivo);
}

/** a madeira por trás das cordas: de um lado ao outro de cada uma, em linha reta */
export const FOLHA = [660, 432, 217, 312];
async function folha(px, arquivo) {
  const [X, Y, L, A] = FOLHA;
  const out = Buffer.from(px);
  for (let y = Y; y < Y + A; y++) {
    // o espelho com as cravelhas fica embaixo: ali a madeira vem de fora dele
    const [de, ate] = [y > 694 ? 728 : 0, y > 694 ? 809 : 0];
    const vaos = de ? [[de, ate]] : CORDAS.map((c) => [Math.round(c - 4), Math.round(c + 4)]);
    for (const [a, b] of vaos)
      for (let x = a + 1; x < b; x++)
        for (let c = 0; c < 3; c++) {
          const t = (x - a) / (b - a);
          // no vão largo, a tábua de cima continua
          const fonte = de ? px[((y - 60) * W + Math.round(x)) * 3 + c] : 0;
          const reto = px[(y * W + a) * 3 + c] * (1 - t) + px[(y * W + b) * 3 + c] * t;
          out[(y * W + x) * 3 + c] = de && !CORDAS.some((k) => Math.abs(x - k) < 5) ? fonte : de ? out[((y - 60) * W + x) * 3 + c] : reto;
        }
  }
  await cru(out, W, H).extract({ left: X, top: Y, width: L, height: A }).resize({ width: L * 3, kernel: 'lanczos3' }).webp({ quality: 88, smartSubsample: true }).toFile(arquivo);
}

/** Meio vão da câmara redonda (a sala o repete espelhado): a coluna da janela na beira, a pedra dela e um arco cego */
async function camara(arquivo) {
  const G = 'vault/Imagens/Geradas/torre-de-vesirion-a-janela.png';
  const [L, A] = [110, 444];
  const pedra = await sharp(G).extract({ left: 244, top: 60, width: 108, height: 208 }).resize(L, 222, { fit: 'fill' }).toBuffer();
  const virada = await sharp(pedra).flip().toBuffer();
  const coluna = await sharp(G).extract({ left: 486, top: 236, width: 24, height: A }).toBuffer();
  const base = await sharp({ create: { width: L, height: A, channels: 3, background: '#333' } })
    .composite([{ input: pedra, left: 0, top: 0 }, { input: virada, left: 0, top: 222 }, { input: coluna, left: 0, top: 0 }])
    .png()
    .toBuffer();
  const arco = 'M44 444V178Q46 92 110 44';
  const nicho = `<svg xmlns="http://www.w3.org/2000/svg" width="${L * 3}" height="${A * 3}" viewBox="0 0 ${L} ${A}">
    <path d="${arco}V444Z" fill="#0b0a10" opacity=".5"/>
    <g fill="none"><path d="${arco}" stroke="#171310" stroke-width="7"/><path d="${arco}" stroke="#8d6d42" stroke-width="4"/><path d="${arco}" stroke="#d9b071" stroke-width="1" transform="translate(-1.2 -.6)"/><path d="M52 444V182Q54 104 110 58" stroke="#171310" stroke-width="1.6"/></g>
    <path d="M0 404H44" stroke="#171310" stroke-width="1.6"/></svg>`;
  await sharp(await sharp(base).resize(L * 3, A * 3, { kernel: 'lanczos3' }).png().toBuffer()).composite([{ input: Buffer.from(nicho) }]).webp({ quality: 86, smartSubsample: true }).toFile(arquivo);
}

/** A pedra que vieram buscar. Ninguém disse como ela é: uma lasca escura, com luz só nas quinas. E o pedestal, que é o dos castiçais */
export async function pedra(saida) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="560" viewBox="0 0 210 280">
    <defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5f7fd6"/><stop offset=".5" stop-color="#26397f"/><stop offset="1" stop-color="#0d1330"/></linearGradient>
    <linearGradient id="b" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fb0ff"/><stop offset=".45" stop-color="#2f4aa6"/><stop offset="1" stop-color="#10183c"/></linearGradient></defs>
    <g stroke="#07080f" stroke-width="3.4" stroke-linejoin="round">
      <path d="M96 10L40 78L30 158L74 252L110 270L104 150Z" fill="url(#a)"/>
      <path d="M96 10L104 150L110 270L160 226L184 138L150 58Z" fill="url(#b)"/>
      <path d="M96 10L40 78L78 104Z" fill="#86a5f2"/><path d="M96 10L78 104L104 150L128 92Z" fill="#a9c2ff"/><path d="M96 10L128 92L150 58Z" fill="#5674c8"/>
      <path d="M40 78L30 158L70 176L78 104Z" fill="#33498f"/><path d="M78 104L70 176L104 150Z" fill="#5c7cd4"/><path d="M128 92L104 150L146 172L184 138L150 58Z" fill="#3f5cb8"/>
      <path d="M70 176L74 252L110 270L104 150Z" fill="#1c2a5e"/><path d="M146 172L160 226L184 138Z" fill="#1a2450"/>
    </g>
    <g fill="none" stroke="#e6eeff" stroke-width="1.6" stroke-linecap="round" opacity=".9"><path d="M95 14L79 101M97 14L127 90M78 106L103 148M128 94L106 148"/></g></svg>`;
  await sharp(Buffer.from(svg)).webp({ quality: 90, alphaQuality: 92 }).toFile(`${saida}/pedra.webp`);
  await sharp('vault/Imagens/Geradas/torre-de-vesirion-os-violinos.png').extract({ left: 562, top: 624, width: 44, height: 93 }).resize({ height: 372, kernel: 'lanczos3' }).sharpen({ sigma: 1 }).webp({ quality: 88 }).toFile(`${saida}/pedestal.webp`);
  await rocha(`${saida}/rocha.webp`);
}

/** A pedra enorme em cima de quem acorda: quebrada em faces, com a luz das velas só nas quinas de cima */
async function rocha(arquivo) {
  const [L, A] = [1050, 630];
  // o grão da pedra: grosso e fino, sem cor
  const grao = (l, sigma) => sharp({ create: { width: l, height: Math.round(l * 0.6), channels: 3, noise: { type: 'gaussian', mean: 128, sigma } } }).greyscale().resize(L, A, { fit: 'fill', kernel: 'cubic' }).png().toBuffer();
  const muro = await sharp(await grao(90, 26)).composite([{ input: await grao(700, 30), blend: 'soft-light' }]).linear(0.62, 92).toColourspace('srgb').png().toBuffer();
  const cume = '1050 -15 918 33 762 51 700 118 627 177 540 196 450 237 408 300 348 369 270 420 207 477 170 540 144 630';
  // [luz de 0 a 1, pontos]
  const faces = [
    [0.62, '1050 -15 918 33 762 51 700 118 780 192 894 192 1050 144'],
    [0.5, '700 118 627 177 540 196 642 321 780 294 780 192'],
    [0.56, '540 196 450 237 408 300 528 438 642 321'],
    [0.4, '408 300 348 369 270 420 366 495 528 438'],
    [0.3, '270 420 207 477 170 540 144 630 300 630 366 495'],
    [0.2, '780 192 894 192 1050 144 1050 420 906 393'],
    [0.14, '780 192 906 393 820 520 642 321 780 294'],
    [0.17, '642 321 528 438 588 528 700 630 820 520'],
    [0.1, '528 438 366 495 429 630 700 630 588 528'],
    [0.07, '366 495 300 630 429 630'],
    [0.08, '906 393 1050 420 1050 630 700 630 820 520'],
  ];
  // hachura de pena: riscos curtos, mais juntos onde é escuro
  const acaso = (i) => ((Math.sin(i * 127.1) * 43758.5453) % 1 + 1) % 1;
  const riscos = faces.map(([l, p], f) => {
    const n = p.split(' ').map(Number);
    const [xs, ys] = [n.filter((_, i) => i % 2 === 0), n.filter((_, i) => i % 2)];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const giro = -62 + acaso(f + 3) * 40;
    const quantos = Math.round(((x1 - x0) * (y1 - y0) * (0.8 - l)) / 620);
    const d = Array.from({ length: quantos }, (_, i) => {
      const [x, y, c] = [x0 + acaso(f * 97 + i) * (x1 - x0), y0 + acaso(f * 53 + i * 3.7) * (y1 - y0), 16 + acaso(i * 7.3) * 46];
      const [dx, dy] = [Math.cos((giro * Math.PI) / 180) * c, Math.sin((giro * Math.PI) / 180) * c];
      return `M${x.toFixed(1)} ${y.toFixed(1)}q${(dx / 2 + 3).toFixed(1)} ${(dy / 2).toFixed(1)} ${dx.toFixed(1)} ${dy.toFixed(1)}`;
    }).join('');
    return `<clipPath id="f${f}"><polygon points="${p}"/></clipPath><path clip-path="url(#f${f})" d="${d}" stroke="#040405" stroke-width="1.7" opacity=".6"/>`;
  });
  const svg = (dentro) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}" fill="none" stroke-linecap="round" stroke-linejoin="round">${dentro}</svg>`);
  const sombra = svg(faces.map(([l, p]) => `<polygon points="${p}" fill="rgb(${[214, 196, 180].map((c) => Math.round(c * l * 0.62 + 5)).join()})"/>`).join(''));
  const traco = svg(`${riscos.join('')}${faces.map(([, p]) => `<polygon points="${p}" stroke="#040405" stroke-width="4"/>`).join('')}
    <path d="M760 60L742 140M620 184L660 250L640 300M352 374L420 400M930 200L905 290L950 350M560 440L610 500" stroke="#040405" stroke-width="2.4"/>
    <polyline points="${cume}" stroke="#d9a868" stroke-width="3" opacity=".55" transform="translate(3 5)"/><polyline points="${cume}" stroke="#040405" stroke-width="5"/>`);
  const forma = svg(`<polygon points="${cume} 1050 630" fill="#fff" stroke="#fff" stroke-width="4"/>`);
  const cor = await sharp(muro).composite([{ input: sombra, blend: 'multiply' }, { input: traco }]).png().toBuffer();
  await sharp(cor).ensureAlpha().composite([{ input: forma, blend: 'dest-in' }]).webp({ quality: 84, alphaQuality: 90 }).toFile(arquivo);
}
