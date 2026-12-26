import { Vector3 } from 'three';
import type { Casa } from '../casas';
import { pares, type Chama } from '../palco/Brilhos';
import { NADA as BASE, type Clima } from '../palco/estado';
import { Gente, type Pessoa } from '../palco/Gente';
import { QUARTO, type Sala } from '../palco/sala';
import { Brasas } from './Brasas';
import { Grade } from './Grade';
import { Portao } from './Portao';
import { tinta } from './tinta';

const NADA: Clima = {
  ...BASE,
  /** a tarde que cai, e a noite que troca o céu */
  tarde: 0,
  noite: 0,
  /** a explosão: a mancha no chão, a brasa nela, a fumaça e a pancada de quem chega */
  marca: 0,
  brasa: 0,
  fumaca: 0,
  pancada: 0,
  /** o fogo na cidade, antes da última cena */
  fogo: 0,
  /** quem está de pé, por cena (GENTE, abaixo) */
  soldados: 0,
  capita: 0,
  explosao: 0,
  acorda: 0,
  /** a última: a grade caída */
  grade: 0,
};
const climas = {
  porta: { ...NADA, dia: 1, velas: 0.4 },
  soldados: { ...NADA, dia: 1, velas: 0.4, passo: 0.45, horizonte: 0.25, emPe: 0.09, recua: 0.35, soldados: 1 },
  capita: { ...NADA, dia: 0.9, velas: 1, passo: 1.25, horizonte: 0.27, emPe: 0.07, recua: 0.7, capita: 1 },
  explosao: { ...NADA, dia: 0.55, tarde: 0.75, velas: 0.5, nevoa: 0.3, passo: 0.72, horizonte: 0.27, brilho: 1, marca: 1, brasa: 1, fumaca: 1, pancada: 1, emPe: 0.07, recua: 0.5, explosao: 1 },
  // Kael acorda no chão: a câmera deita com ele, e o portão fica alto
  acorda: { ...NADA, tampa: 1, dia: 0.14, tarde: 1, noite: 0.5, velas: 0.7, nevoa: 0.25, passo: 0.5, horizonte: 0.18, agacha: 0.2, vira: 2 * QUARTO, emPe: 0.09, recua: 0.35, marca: 1, brasa: 0.5, fogo: 0.5, acorda: 1 },
  grade: { ...NADA, tampa: 1, noite: 1, lua: 0.2, velas: 0.45, passo: 0.85, horizonte: 0.24, mao: 0.8, vira: 2 * QUARTO, recua: 0.95, marca: 1, brasa: 0.3, fogo: 0.5, grade: 1 },
} satisfies Record<string, Clima>;

const velas: Chama[] = [
  ...pares(0, [[56, 521], [45, 521]]),
  [3, 1008, 585, 2.2], [3, 512, 594], [3, 551, 594],
];
const CREPUSCULO = new Vector3(0.85, 0.42, 0.32);
/** quem esteve aqui, por cena */
const GENTE: Pessoa[] = [
  { quem: 'kael', quando: 'soldados', lado: 0, x: 905, z: 2.35, metros: 1.8, corpo: 0.96 },
  // Mike está perguntando pela capitã, longe da confusão
  { quem: 'mike', quando: 'soldados', lado: 1, x: 850, z: 2.5, metros: 1.8, corpo: 1 },
  { quem: 'mariah', quando: 'capita', lado: 0, x: 778, z: 3.1, metros: 1.75, corpo: 1 },
  { quem: 'mike', quando: 'capita', lado: 0, x: 905, z: 2.95, metros: 1.8, corpo: 1 },
  { quem: 'elise', quando: 'explosao', lado: 0, x: 742, z: 2.12, metros: 1.7, corpo: 1 },
  { quem: 'theo-figura', quando: 'explosao', lado: 0, x: 905, z: 1.86, metros: 1.24, corpo: 1 },
  { quem: 'weisel', quando: 'acorda', lado: 2, x: 742, z: 2.2, metros: 1.85, corpo: 1, contra: true },
  { quem: 'mathew', quando: 'acorda', lado: 2, x: 850, z: 2.35, metros: 1.78, corpo: 1, contra: true },
  { quem: 't-2', quando: 'acorda', lado: 2, x: 960, z: 2.42, metros: 2.45, corpo: 1, contra: true },
  // atrás de quem acorda, em cima do telhado do alojamento
  { quem: 'theo', quando: 'acorda', lado: 0, x: 905, y: 259, z: 5.4, metros: 2.1, corpo: 1 },
];

function Dentro({ base, paredes, baixo }: { base: string; paredes: Sala[]; baixo: boolean }) {
  return (
    <>
      <Portao base={base} paredes={paredes} />
      <Brasas n={baixo ? 46 : 110} />
      <Gente base={base} arte={paredes[0].arte} gente={GENTE} beira={CREPUSCULO} brilha />
    </>
  );
}

/** O pátio do quartel de Lys, a céu aberto: o alojamento, os alvos, o portão e a forja. */
export const quartel: Casa = {
  climas,
  ceu: [0.1, 0.1, 0.1, 0.1],
  velas,
  lampioes: { lustre: [[0, 768, 180]] },
  // o pilar de arenito que o pintor pôs na beira de cada parede
  coluna: {
    parede: 2,
    quadrada: true,
    claro: 2,
    perfil: [
      [0.078, -0.7], [0.078, -0.29], [0.072, -0.28], [0.072, -0.2], [0.064, -0.185], [0.064, -0.14], [0.057, -0.13], [0.057, 0.3],
      [0.064, 0.31], [0.064, 0.335], [0.072, 0.345], [0.072, 0.38], [0.08, 0.39], [0.08, 0.43], [0.06, 0.44], [0.06, 1.6],
    ],
    trechos: [[-0.7, -0.285, 948, 915, 44, 38], [-0.285, -0.19, 900, 805, 44, 38], [-0.19, -0.135, 790, 720, 44, 38], [-0.135, 0.305, 700, 160, 42, 38], [0.305, 0.44, 120, 22, 44, 38], [0.44, 1.6, 690, 170, 42, 38]],
    nicho: { parede: 2, de: [0.062, 0.32], ate: [0.106, 0.84], raio: 1.28, graus: 20 },
  },
  tinta,
  livre: (c) => c.passo + (c.capita > 0.5 ? 1.5 : 1.15),
  Dentro,
  Fim: Grade,
  icone: (
    <>
      <path d="M-6.6 8V-1.4A6.6 6.6 0 0 1 6.6 -1.4V8" />
      <path d="M-2.6 -7.2V6M2.6 -7.2V6M-6.6 -1.6H6.6M-6.6 3H6.6" />
      <circle r="1.9" cy="-1.6" className="lg-miolo" />
    </>
  ),
  selo: 'grade',
};
