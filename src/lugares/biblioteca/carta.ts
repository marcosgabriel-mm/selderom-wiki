import { sound } from '../../lib/audio';

type Ponto = [number, number];
/** As estrelas de cada figura, na ordem em que a linha passa por elas, em px da pintura (a parede das estrelas). */
export const LEAO: Ponto[] = [[706.7, 285.3], [642.3, 333.3], [699.7, 326], [757.3, 318.3], [844.3, 282.3], [878, 359], [792.3, 335], [703.3, 362.7], [653.7, 385]];
const ASAS: Ponto[] = [[837, 424.7], [886.3, 400.3], [914, 422.3], [938.3, 399], [977.7, 420.7], [915, 453.3]];
/** o morcego fecha onde começou */
export const MORCEGO: Ponto[] = [...ASAS, ASAS[0]];
export const FIGURAS = [LEAO, MORCEGO];
export const NOMES = ['leão', 'morcego'];
/** a carta na pintura: o meio, o raio e a distância; e o Sol dela */
export const CARTA = { x: 768.6, y: 446, r: 232, z: 3.9 };
export const SOL = { x: 640, y: 479 };
/** a planta de Lys sobre a carta (igual a PLANTA, em scripts/lib/biblioteca.mjs): um ponto do mapa da mesa, de 0 a 1, na pintura */
export const naCarta = (x: number, y: number): Ponto => [768 + (x * 1280 - 553) * 0.525, 438 + (y * 720 - 372) * 0.525];

/** A carta das estrelas. Fora do React: quem desenha é a tinta da parede e Ceu.tsx, quem mexe é Estrelas.tsx. */
export const carta = {
  /** que figura se está ligando: o leão, o morcego, e 2 quando acabou */
  figura: 0,
  /** por quantas estrelas dela a linha já passou */
  passo: 0,
  presa: false,
  /** onde está a mão, em px da pintura */
  mao: { x: 0, y: 0 },
  /** depois da última estrela: a cidade se monta, de 0 a 1 */
  cidade: 0,
  /** o alvo invisível que recebe a mão, posto em cima da carta a cada quadro: o canto e o lado dele na tela */
  no: null as HTMLElement | null,
  tela: { x: 0, y: 0, lado: 1 },
  /** os nomes das casas de Lys, um por pino */
  nomes: [] as (HTMLElement | null)[],
  avisar: null as (() => void) | null,
};
/** o alvo cobre este quadrado da pintura */
export const ALVO = { x: CARTA.x - CARTA.r, y: CARTA.y - CARTA.r, lado: CARTA.r * 2 };

/** a próxima estrela, a que pisca */
export const proxima = () => FIGURAS[carta.figura]?.[carta.passo];

export function ligar() {
  if (carta.figura > 1) return;
  sound.estrela(carta.passo + carta.figura * LEAO.length);
  carta.passo++;
  if (carta.passo === FIGURAS[carta.figura].length) {
    carta.figura++;
    carta.passo = 0;
    if (carta.figura === 2) {
      carta.presa = false;
      sound.cidade();
    } else sound.figura();
  }
  carta.avisar?.();
}
/** a mão passou em (x, y) da tela: perto da estrela que pisca, a linha chega nela */
export function passar(x: number, y: number) {
  const { x: x0, y: y0, lado } = carta.tela;
  const escala = ALVO.lado / lado;
  carta.mao.x = ALVO.x + (x - x0) * escala;
  carta.mao.y = ALVO.y + (y - y0) * escala;
  const p = proxima();
  // no celular a carta é pequena e o dedo é grande
  if (p && Math.hypot(carta.mao.x - p[0], carta.mao.y - p[1]) < Math.max(13, 20 * escala)) ligar();
}
export function apagar() {
  carta.figura = carta.passo = 0;
  carta.presa = false;
  carta.avisar?.();
}
