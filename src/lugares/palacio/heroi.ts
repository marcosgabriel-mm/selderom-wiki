import { DataTexture, LinearFilter, RedFormat } from 'three';
import { sound } from '../../lib/audio';

/** quem tem estátua pronta: a campeã, coberta por um pano, e os jogadores (`veladas` e `herois`, em scripts/lugar.mjs) */
export const HEROIS = ['silver', 'mike', 'kael', 'bhalin', 'annatar', 'paimon', 'ophilia', 'morgana', 'corvo', 'zadrak', 'nico'];
/** O bloco, em medidas do mundo: largura e altura. A estátua cabe dentro dele e vai com ele até o nicho */
export const BLOCO = { l: 0.62, a: 0.84 };
/** onde ele espera, no meio do salão, e onde fica o pedestal vazio: distância e altura do pé (y da pintura no fundo) */
export const AQUI = { z: 2.08, y: -0.36 };
export const LA = { x: 768, y: 645, z: 5 };

/** A pedra que falta tirar, em quadradinhos: 255 inteira, 0 já foi. A tinta da borda é o shader que faz */
export const [COLS, LINS] = [40, 54];
const mapa = new Uint8Array(COLS * LINS).fill(255);
export const textura = new DataTexture(mapa, COLS, LINS, RedFormat);
textura.minFilter = textura.magFilter = LinearFilter;
textura.unpackAlignment = 1;
textura.needsUpdate = true;

const GUARDADO = 'selderom:pedestal';
const ler = () => {
  try {
    const id = localStorage.getItem(GUARDADO);
    return id && HEROIS.includes(id) ? id : null;
  } catch {
    return null;
  }
};

/** A estátua. Fora do React: quem desenha é Pedra.tsx, quem mexe é Escolha.tsx. */
export const heroi = {
  /** quem está dentro do bloco, e quem já ocupa o nicho */
  quem: HEROIS[1],
  nicho: ler(),
  /** quanto da pedra já saiu (0 a 1) */
  tirada: 0,
  /** saiu o bastante: o resto cai sozinho, e ela vai para o lugar dela */
  feita: false,
  /** o caminho até o nicho, e a luz que vem depois (0 a 1) */
  vai: 0,
  luz: 0,
  presa: false,
  /** onde o cinzel bateu agora (0 a 1, y para cima): as lascas saem daí */
  golpe: { x: 0.5, y: 0.5, forca: 0 },
  golpes: 0,
  /** o alvo invisível que recebe a mão, posto em cima do bloco a cada quadro */
  no: null as HTMLElement | null,
  tela: { x: 0, y: 0, l: 1, a: 1 },
  avisar: null as (() => void) | null,
};

function contar() {
  let resta = 0;
  for (const v of mapa) resta += v;
  heroi.tirada = 1 - resta / (255 * COLS * LINS);
  textura.needsUpdate = true;
  if (heroi.tirada > 0.86 && !heroi.feita) {
    heroi.feita = true;
    heroi.presa = false;
    heroi.nicho = heroi.quem;
    try {
      localStorage.setItem(GUARDADO, heroi.quem);
    } catch {
      /* sem gaveta, vale só para esta visita */
    }
    sound.pedraPronta();
  }
  heroi.avisar?.();
}
/** tira a pedra em volta de um ponto do bloco. `r` em alturas de bloco */
function bater(x: number, y: number, r: number) {
  let saiu = 0;
  const larga = BLOCO.l / BLOCO.a;
  for (let j = 0; j < LINS; j++)
    for (let i = 0; i < COLS; i++) {
      const d = Math.hypot(((i + 0.5) / COLS - x) * larga, (j + 0.5) / LINS - y) / r;
      if (d >= 1) continue;
      const k = j * COLS + i;
      const fica = Math.min(mapa[k], 255 * Math.max(0, (d - 0.62) / 0.38));
      saiu += mapa[k] - fica;
      mapa[k] = fica;
    }
  if (saiu > 200) {
    Object.assign(heroi.golpe, { x, y, forca: Math.min(1, saiu / 6000) });
    if (heroi.golpes++ % 2 === 0) sound.cinzel(heroi.tirada);
  }
  return saiu;
}
let ultimo: [number, number] | null = null;
/** a mão passou em (x, y) da tela. `comeca`: é o primeiro toque, não risca desde o anterior */
export function raspar(x: number, y: number, comeca = false) {
  if (heroi.feita) return;
  const { tela } = heroi;
  const [a, b] = [(x - tela.x) / tela.l, 1 - (y - tela.y) / tela.a];
  // no celular o bloco é pequeno e o dedo é grande
  const r = Math.max(0.1, 26 / tela.a);
  const [a0, b0] = (!comeca && ultimo) || [a, b];
  const passos = Math.max(1, Math.ceil(Math.hypot(a - a0, b - b0) / 0.05));
  let saiu = 0;
  for (let k = 1; k <= passos; k++) saiu += bater(a0 + ((a - a0) * k) / passos, b0 + ((b - b0) * k) / passos, r);
  ultimo = [a, b];
  if (saiu > 0) contar();
}
/** sem arrastar: cada martelada tira um pedaço grande, de cima para baixo */
export function martelar() {
  if (heroi.feita) return;
  let [melhor, onde] = [0, [0.5, 0.5]];
  for (let j = 7; j >= 0; j--)
    for (let i = 0; i < 4; i++) {
      const [x, y] = [(i + 0.5) / 4, (j + 0.5) / 8];
      const v = mapa[Math.floor(y * LINS) * COLS + Math.floor(x * COLS)] * (1 + j * 0.02);
      if (v > melhor * 1.02) [melhor, onde] = [v, [x, y]];
    }
  bater(onde[0], onde[1], 0.23);
  contar();
}
/** um bloco novo, com outra pessoa dentro */
export function bloco(quem: string) {
  Object.assign(heroi, { quem, tirada: 0, feita: false, vai: 0, luz: 0, presa: false, golpes: 0 });
  mapa.fill(255);
  textura.needsUpdate = true;
  heroi.avisar?.();
}
