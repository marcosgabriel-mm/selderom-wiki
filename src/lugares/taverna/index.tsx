import { Vector3 } from 'three';
import type { Casa } from '../casas';
import { Fora, pares, type Chama } from '../palco/Brilhos';
import { NADA as BASE, type Clima } from '../palco/estado';
import { Gente, type Pessoa } from '../palco/Gente';
import { QUARTO } from '../palco/sala';
import { Alaude } from './Alaude';
import { Cordas } from './Cordas';
import { LUSTRE } from './cordas';
import { Mural } from './Mural';

const NADA: Clima = {
  ...BASE,
  horizonte: 0.27,
  /** os sete lampiões do lustre, juntos */
  lustre: 0,
  /** quem está de pé, por cena (GENTE, abaixo) */
  escada: 0,
  balcao: 0,
  manha: 0,
  madrugada: 0,
  mesa: 0,
  /** os olhos em brasa, na rua */
  fora: 0,
  /** a melodia nas folhas do mural */
  notas: 0,
  /** o palco: as sete cordas entre o lustre e o alaúde */
  cordas: 0,
};
const climas = {
  porta: { ...NADA, dia: 1, velas: 1, lustre: 1 },
  // a escada, à esquerda da janela
  noite: { ...NADA, lua: 0.8, velas: 1, lustre: 1, passo: 0.4, horizonte: 0.27, mao: 0.55, vira: -0.3, recua: -0.22, escada: 1, balcao: 1 },
  manha: { ...NADA, dia: 1, velas: 0.35, passo: 0.36, horizonte: 0.29, emPe: 0.035, manha: 1 },
  // só o balcão ainda tem luz, e a porta está uma parede à direita
  madrugada: { ...NADA, lua: 0.55, velas: 0.62, nevoa: 0.25, passo: 0.72, horizonte: 0.32, mao: 0.9, vira: QUARTO, emPe: 0.05, recua: 0.1, madrugada: 1, balcao: 1, fora: 1 },
  mesa: { ...NADA, dia: 0.62, lua: 0.2, velas: 0.9, lustre: 0.5, passo: 0.55, horizonte: 0.3, mao: 0.5, vira: 3 * QUARTO - 0.3, emPe: 0.05, recua: 0.1, mesa: 1, balcao: 1, notas: 1 },
  // a última: a casa vazia e escura, o palco e o alaúde
  palco: { ...NADA, lua: 0.7, velas: 0.16, passo: 0.4, horizonte: 0.2, mao: 0.8, vira: 3 * QUARTO + 0.24, emPe: -0.075, recua: 0.4, cordas: 1, brilho: 0.55 },
} satisfies Record<string, Clima>;

const postes: [number, number][] = [[535, 390]];
const velas: Chama[] = [
  ...pares(0, postes),
  [0, 1030, 575, 0.6], [0, 1062, 537, 0.7], [0, 1124, 514, 0.85], [0, 1242, 498, 1],
  ...pares(1, [[422, 525], [193, 524], [0, 512]]),
  // o forno, lá dentro
  [1, 772, 636, 1.5],
  [2, 768, 408, 1.1],
  ...pares(3, postes),
  [3, 770, 712, 1.9],
  [3, 682, 566, 0.5], [3, 650, 577, 0.4], [3, 849, 567, 0.5], [3, 878, 580, 0.4],
];
const olhos: Chama[] = [[2, 744, 622, 6.5]];
const BRASA = new Vector3(1, 0.36, 0.1);
const SOL = new Vector3(1, 0.72, 0.36);
/** quem esteve aqui, por cena */
const GENTE: Pessoa[] = [
  // a noite da chegada: Mike e Kael descem, Bhalin sobe
  { quem: 'kael', quando: 'escada', lado: 0, x: 392, z: 2.7, y: 552, metros: 1.8, corpo: 0.96 },
  { quem: 'mike', quando: 'escada', lado: 0, x: 318, z: 2.13, y: 716, metros: 1.8, corpo: 1 },
  { quem: 'bhalin', quando: 'escada', lado: 0, x: 492, z: 1.98, metros: 1.35, corpo: 1, espelho: true },
  { quem: 'rycard', quando: 'balcao', lado: 1, x: 676, z: 2.3, metros: 1.86, corpo: 1 },
  { quem: 'luca', quando: 'balcao', lado: 1, x: 1010, z: 1.86, metros: 1.79, corpo: 1, espelho: true },
  // a manhã: os quatro contra a janela
  { quem: 'kael', quando: 'manha', lado: 0, x: 660, z: 2.3, metros: 1.8, corpo: 0.96, contra: true },
  { quem: 'mike', quando: 'manha', lado: 0, x: 748, z: 2.05, metros: 1.8, corpo: 1, contra: true },
  { quem: 'bhalin', quando: 'manha', lado: 0, x: 852, z: 1.95, metros: 1.35, corpo: 1, contra: true },
  { quem: 'annatar', quando: 'manha', lado: 0, x: 938, z: 2.2, metros: 1.8, corpo: 0.91, contra: true },
  { quem: 'annatar', quando: 'madrugada', lado: 1, x: 800, z: 1.92, metros: 1.8, corpo: 0.91, espelho: true },
  { quem: 'paimon', quando: 'madrugada', lado: 1, x: 905, z: 1.72, metros: 1.9, corpo: 0.96 },
  { quem: 'lucien', quando: 'mesa', lado: 3, x: 448, z: 1.8, metros: 1.83, corpo: 1 },
  { quem: 'weisel', quando: 'mesa', lado: 3, x: 590, z: 1.7, metros: 1.85, corpo: 1, espelho: true },
];

export const taverna: Casa = {
  climas,
  ceu: [0.1, 0.1, 0.1, 0.1],
  velas,
  lampioes: { lustre: LUSTRE },
  // o poste de madeira da entrada, do lado esquerdo da porta
  coluna: {
    parede: 2,
    quadrada: true,
    perfil: [
      [0.066, -0.7], [0.066, -0.155], [0.06, -0.149], [0.06, -0.04], [0.066, -0.037], [0.066, -0.026], [0.048, -0.0153],
      [0.042, -0.0153], [0.042, 0.214], [0.054, 0.219], [0.054, 0.2526], [0.042, 0.2526], [0.042, 1.6],
    ],
    trechos: [[-0.7, -0.149, 970, 908, 135, 26], [-0.149, -0.04, 902, 706, 135, 26], [-0.04, -0.0153, 700, 662, 133, 20], [-0.0153, 0.214, 656, 246, 137, 25], [0.214, 0.2526, 243, 172, 135, 22], [0.2526, 1.6, 250, 650, 137, 25]],
    nicho: { parede: 2, de: [-0.055, 0.04], ate: [0.055, 1.38], raio: 1.28, graus: 20 },
  },
  livre: () => 1.8,
  Dentro: ({ base, paredes }) => (
    <>
      <Gente base={base} arte={paredes[0].arte} gente={GENTE} beira={SOL} />
      <Mural sala={paredes[2]} />
      <Fora paredes={paredes} onde={olhos} cor={BRASA} foge={0.4} />
      <Cordas paredes={paredes} />
    </>
  ),
  Fim: Alaude,
  icone: (
    <>
      <path d="M-5.5 7.5C-9 4 -5 -0.5 -1.5 0.5L5.5 -6.5M-5.5 7.5C-2 9 1.5 4.5 0.5 1.5L7 -5M4.6 -7.4L7.8 -4.2" />
      <circle cx="-3" cy="4.4" r="1.6" className="lg-miolo" />
    </>
  ),
  selo: 'nascente',
};
