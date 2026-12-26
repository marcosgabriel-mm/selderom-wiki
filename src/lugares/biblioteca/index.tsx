import { Vector3 } from 'three';
import type { Casa } from '../casas';
import { pares, type Chama } from '../palco/Brilhos';
import { NADA as BASE, type Clima } from '../palco/estado';
import { Gente, type Pessoa } from '../palco/Gente';
import { QUARTO, type Sala } from '../palco/sala';
import { Ceu } from './Ceu';
import { Estrelas } from './Estrelas';
import { tinta } from './tinta';

const NADA: Clima = {
  ...BASE,
  /** a porta da rua: aberta (0) ou fechada, com alguém esperando do lado de fora (1) */
  fechada: 0,
  /** o céu escuro na cúpula */
  noite: 0,
  /** quem está de pé, por cena (GENTE, abaixo) */
  balcao: 0,
  devolve: 0,
  /** a última: a carta na mão de quem visita */
  estrelas: 0,
};
const climas = {
  porta: { ...NADA, dia: 1, velas: 0.5 },
  balcao: { ...NADA, dia: 0.3, velas: 1, passo: 1.15, horizonte: 0.27, mao: 0.5, vira: -QUARTO, emPe: 0.02, recua: 0.55, balcao: 1 },
  escada: { ...NADA, dia: 0.34, velas: 0.1, passo: 1, horizonte: 0.25, mao: 0.75, vira: -2 * QUARTO, recua: 0.55, fechada: 1 },
  devolve: { ...NADA, dia: 1, velas: 0.4, passo: 1, horizonte: 0.25, vira: -2 * QUARTO, recua: 0.55, devolve: 1 },
  estrelas: { ...NADA, tampa: 1, lua: 0.3, velas: 0.12, passo: 0.8, horizonte: 0.23, mao: 0.75, vira: -3 * QUARTO, recua: 1.2, noite: 1, estrelas: 1 },
} satisfies Record<string, Clima>;

const velas: Chama[] = [
  ...pares(0, [[526, 344], [624, 712], [237, 360]]),
  ...pares(1, [[286, 364], [271, 548]]),
  ...pares(2, [[506, 378]]),
  [3, 880, 506, 2],
];
const MANHA = new Vector3(1, 0.93, 0.82);
/** quem esteve aqui, por cena */
const GENTE: Pessoa[] = [
  // atrás do balcão só aparece da cintura para cima, e do tamanho da cadeira dele: o pintor fez os móveis enormes
  { quem: 'wilhen', quando: 'balcao', lado: 3, x: 778, y: 728, z: 3.62, metros: 3.8, corpo: 1 },
  { quem: 'mike', quando: 'devolve', lado: 2, x: 738, z: 2.75, metros: 1.8, corpo: 1 },
  { quem: 'wilhen-figura', quando: 'devolve', lado: 2, x: 905, z: 2.55, metros: 1.78, corpo: 1 },
];

function Dentro({ base, paredes, baixo }: { base: string; paredes: Sala[]; baixo: boolean }) {
  return (
    <>
      <Ceu base={base} paredes={paredes} baixo={baixo} />
      <Gente base={base} arte={paredes[0].arte} gente={GENTE} beira={MANHA} />
    </>
  );
}

/** A biblioteca pública de Lys: a torre do relógio, a carta das estrelas, a porta da rua e o balcão de Wilhen. */
export const biblioteca: Casa = {
  climas,
  ceu: [0.1, 0.1, 0.1, 0.1],
  velas,
  lampioes: { lustre: [[0, 768, 180]] },
  // a coluna clara que o pintor pôs na beira de cada parede, com o pedestal alto
  coluna: {
    parede: 3,
    inteira: true,
    claro: 0.8,
    perfil: [
      [0.08, -0.7], [0.08, -0.33], [0.072, -0.32], [0.072, -0.12], [0.08, -0.11], [0.08, -0.085], [0.066, -0.075], [0.066, -0.055],
      [0.058, -0.045], [0.06, -0.03], [0.052, -0.02], [0.05, 1.6],
    ],
    trechos: [[-0.7, -0.115, 800, 690, 213, 18], [-0.115, -0.08, 683, 669, 214, 20], [-0.08, -0.052, 667, 654, 183, 37], [-0.052, -0.02, 652, 635, 184, 32], [-0.02, 1.6, 628, 40, 184, 28]],
    nicho: { parede: 3, de: [0.004, 0.2], ate: [0.06, 0.95], raio: 1.28, graus: 20 },
  },
  tinta,
  livre: (c) => c.passo + 1.25,
  Dentro,
  Fim: Estrelas,
  icone: (
    <>
      <path d="M-7 3.6L-2.6 -4.8L3 -1.6L6.8 -6.6M3 -1.6L5.4 6" />
      <circle r="1.6" cx="-7" cy="3.6" className="lg-miolo" />
      <circle r="1.9" cx="-2.6" cy="-4.8" className="lg-miolo" />
      <circle r="1.6" cx="3" cy="-1.6" className="lg-miolo" />
      <circle r="1.4" cx="6.8" cy="-6.6" className="lg-miolo" />
      <circle r="1.4" cx="5.4" cy="6" className="lg-miolo" />
    </>
  ),
  selo: 'estrela',
};
