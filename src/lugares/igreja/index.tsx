import type { Casa } from '../casas';
import { Fora, pares, type Chama } from '../palco/Brilhos';
import { NADA as BASE, type Clima } from '../palco/estado';
import { QUARTO } from '../palco/sala';
import { Almas } from './Almas';
import { Chapa } from './Chapa';
import { Cupula } from './Cupula';
import { Figuras } from './Figuras';

const NADA: Clima = {
  ...BASE,
  /** a coisa de pé no meio da nave, e se ela já abriu os olhos */
  vulto: 0,
  olhos: 0,
  /** o que espera do lado de fora */
  fora: 0,
  sonata: 0,
  pedra: 0,
  orbe: 0,
  lampiao: 0,
  almas: 0,
  /** a cor do brilho: do verde do orbe (0) ao ciano das almas (1) */
  ciano: 0,
};
const climas = {
  porta: { ...NADA, dia: 1, velas: 1 },
  dia: { ...NADA, dia: 1, velas: 1, passo: 0.12, horizonte: 0.29 },
  noite: { ...NADA, lua: 0.8, velas: 0.55, nevoa: 0.5, passo: 0.2, horizonte: 0.31, mao: 1, vulto: 1 },
  luta: { ...NADA, lua: 0.3, nevoa: 0.9, passo: 0.36, horizonte: 0.33, mao: 0.9, vulto: 1, olhos: 1, fora: 1 },
  pedra: { ...NADA, lua: 0.5, nevoa: 0.45, passo: 0.72, horizonte: 0.42, mao: 0.8, sonata: 1, pedra: 1, brilho: 1 },
  queda: { ...NADA, lua: 0.55, nevoa: 0.35, passo: 0.56, horizonte: 0.42, mao: 0.8, pedra: 1, orbe: 1, lampiao: 1, brilho: 0.75, ciano: 0.35 },
  almas: { ...NADA, dia: 0.92, velas: 1, passo: 0.34, horizonte: 0.17, mao: 0, lampiao: 1, almas: 1, brilho: 0.45, ciano: 1 },
  // a última: a sala vira para o vitral, e a chapa fecha sobre ele
  cupula: { ...NADA, lua: 0.4, velas: 1, passo: 0.12, horizonte: 0.25, mao: 1, vira: QUARTO, tampa: 1 },
} satisfies Record<string, Clima>;

const velas: Chama[] = [
  ...pares(0, [[327, 566], [235, 652], [52, 688]]),
  ...pares(1, [[327, 566], [271, 606], [231, 641]]),
  ...pares(2, [[327, 566], [275, 614]]),
  ...pares(3, [[308, 484], [259, 578], [178, 628], [208, 672], [136, 668], [80, 674], [30, 602], [0, 582]]),
];

/** olhos entre as colunas e, atrás, na porta aberta. Os da porta estão longe: levam 2.1 de tamanho */
// na nave, nenhum à esquerda de x 640: é onde fica o texto
const olhos: Chama[] = [
  ...[[648, 742], [905, 640], [930, 560], [886, 745], [945, 742], [990, 560], [1005, 748], [1062, 600], [1088, 762], [1160, 640], [1182, 770]].map(([x, y]) => [0, x, y] as Chama),
  ...[[706, 812], [742, 846], [790, 822], [826, 852], [722, 772], [806, 778], [768, 796], [762, 720], [832, 734], [700, 852], [784, 860], [560, 790], [450, 744], [975, 800], [1090, 750]].map(([x, y]) => [2, x, y, 2.1] as Chama),
  ...[[1, 450, 745], [1, 1085, 752], [3, 440, 700], [3, 1095, 712], [3, 768, 640]] as Chama[],
];

export const igreja: Casa = {
  climas,
  // atrás, a porta está aberta e a claridade vai até o chão
  ceu: [0.1, -0.1, -0.42, 0.1],
  velas,
  // a coluna azul da beira esquerda do vitral
  coluna: {
    parede: 1,
    perfil: [
      [0.064, -0.7], [0.064, -0.135], [0.068, -0.13], [0.068, -0.112], [0.058, -0.106], [0.061, -0.098], [0.061, -0.086], [0.049, -0.078],
      [0.049, -0.07], [0.0455, 0.385], [0.052, 0.389], [0.052, 0.398], [0.0465, 0.403], [0.048, 0.415], [0.056, 0.442], [0.069, 0.465],
      [0.073, 0.468], [0.073, 0.484], [0.06, 0.489], [0.06, 0.502], [0.064, 0.506], [0.064, 0.514], [0.052, 0.522], [0.052, 1.6],
    ],
    // plinto, base, fuste, capitel e arco
    trechos: [[-0.32, -0.106, 948, 797, 150, 66], [-0.106, -0.07, 794, 744, 150, 66], [-0.07, 0.385, 740, 122, 150, 66], [0.385, 0.489, 120, 14, 150, 66], [0.489, 1.6, 700, 130, 150, 66]],
    nicho: { parede: 0, de: [0.158, 0.075], ate: [0.36, 0.98], raio: 1.15, graus: 30 },
  },
  livre: (c) => 2.3 - 1.02 * Math.max(c.vulto, c.sonata) - 0.95 * Math.max(c.orbe, c.almas),
  Dentro: ({ base, paredes, baixo }) => (
    <>
      <Chapa sala={paredes[1]} />
      <Figuras base={base} />
      <Fora paredes={paredes} onde={olhos} />
      <Almas n={baixo ? 34 : 64} />
    </>
  ),
  Fim: Cupula,
  icone: (
    <>
      <circle r="7.5" />
      <path d="M0 -7.5V7.5M-7.5 0H7.5M-5.3 -5.3L5.3 5.3M5.3 -5.3L-5.3 5.3" />
      <circle r="3" className="lg-miolo" />
    </>
  ),
  selo: 'sol',
};
