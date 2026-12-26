import { useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { Casa } from '../casas';
import { pares, type Chama } from '../palco/Brilhos';
import { NADA as BASE, type Clima } from '../palco/estado';
import { Gente, type Pessoa } from '../palco/Gente';
import { QUARTO, type Sala } from '../palco/sala';
import { Constelacoes } from './Constelacoes';
import { Falas } from './Falas';
import { Leme } from './Leme';
import { Maquina } from './Maquina';
import { tinta } from './tinta';

const NADA: Clima = {
  ...BASE,
  /** as runas do teto e as da roda */
  teto: 0,
  runas: 0,
  /** a maca que vira tubo, e quem está deitado nela */
  tubo: 0,
  corpo: 0,
  /** o céu lá fora: noite (1), e o quanto o navio corre */
  escuro: 0,
  vento: 0.15,
  /** quem está de pé, por cena (GENTE, abaixo) */
  corredor: 0,
  papeis: 0,
  maca: 0,
  voo: 0,
  falas: 0,
  vazio: 0,
  /** a última: a roda na mão de quem visita */
  leme: 0,
};
const climas = {
  porta: { ...NADA, dia: 1, velas: 0.6, teto: 0.3 },
  // atracado: a porta do convés aberta
  corredor: { ...NADA, dia: 0.75, velas: 0.8, teto: 0.3, passo: 0.5, vira: 2 * QUARTO, recua: 0.1, corredor: 1 },
  papeis: { ...NADA, tampa: 1, velas: 1, teto: 0.5, runas: 0.35, passo: 0.7, horizonte: 0.3, mao: 0.7, vira: 3 * QUARTO, recua: 0.2, papeis: 1 },
  maca: { ...NADA, tampa: 1, lua: 0.3, velas: 0.6, passo: 0.75, mao: 0.4, brilho: 1, vira: 5 * QUARTO, recua: 0.6, tubo: 1, corpo: 1, maca: 1 },
  // em voo: longe o bastante para as camas da frente não esticarem; em pé, encosta na janela
  voo: { ...NADA, dia: 0.9, velas: 0.3, teto: 0.6, passo: 0.2, vira: 4 * QUARTO, recua: -0.5, vento: 1, corpo: 1, voo: 1 },
  falas: { ...NADA, lua: 0.8, velas: 0.18, passo: 0.3, mao: 1, vira: 4 * QUARTO, escuro: 1, vento: 0.5, corpo: 1, falas: 1 },
  vazio: { ...NADA, tampa: 1, lua: 0.6, velas: 0.4, passo: 0.6, mao: 0.4, brilho: 0.45, vira: 5 * QUARTO, emPe: 0.05, recua: 0.55, tubo: 0.5, corpo: 1, escuro: 0.6, vazio: 1 },
  leme: { ...NADA, lua: 0.4, velas: 0.12, passo: 0.9, mao: 0.8, vira: 7 * QUARTO, recua: 0.1, escuro: 1, corpo: 1, leme: 1 },
} satisfies Record<string, Clima>;

const velas: Chama[] = [
  ...pares(0, [[358, 343], [213, 461], [148, 505]]),
  ...pares(1, [[380, 340], [223, 472]]),
  ...pares(2, [[358, 343]]),
  [2, 768, 447, 0.8], [2, 768, 496, 0.7], [2, 768, 537, 0.6],
  ...pares(3, [[358, 343], [213, 461]]),
  // os lampiões a óleo das duas pranchetas
  [3, 397, 600, 0.8], [3, 1143, 600, 0.8],
];
const CEU = new Vector3(0.86, 0.85, 0.95);
/** quem esteve aqui, por cena */
const GENTE: Pessoa[] = [
  { quem: 't-2', quando: 'corredor', lado: 2, x: 765, z: 2.55, metros: 2.5, corpo: 1 },
  { quem: 'eddie', quando: 'corredor', lado: 2, x: 880, z: 1.62, metros: 1.7, corpo: 1 },
  { quem: 'mathew', quando: 'corredor', lado: 2, x: 1030, z: 1.62, metros: 1.78, corpo: 1 },
  { quem: 'ophilia', quando: 'papeis', lado: 3, x: 640, z: 2.2, metros: 1.6, corpo: 0.88 },
  { quem: 'weisel', quando: 'papeis', lado: 3, x: 890, z: 2.3, metros: 1.85, corpo: 1 },
  { quem: 'mike', quando: 'papeis', lado: 3, x: 990, z: 2, metros: 1.8, corpo: 1 },
  { quem: 'mia', quando: 'maca', lado: 1, x: 1030, z: 2.2, metros: 1.69, corpo: 1 },
  { quem: 'mike', quando: 'voo', lado: 0, x: 715, z: 3, metros: 1.8, corpo: 1, contra: true },
  { quem: 'kael', quando: 'voo', lado: 0, x: 838, z: 2.9, metros: 1.8, corpo: 0.96, contra: true },
  { quem: 'mike', quando: 'vazio', lado: 1, x: 940, z: 1.9, metros: 1.8, corpo: 1 },
];

function Dentro({ base, paredes }: { base: string; paredes: Sala[] }) {
  const emPe = useThree((s) => s.size.width < s.size.height * 0.9);
  return (
    <>
      <Maquina paredes={paredes} />
      <Gente base={base} arte={paredes[0].arte} gente={GENTE} beira={CEU} />
      <Constelacoes sala={paredes[3]} emPe={emPe} />
      <Falas sala={paredes[0]} emPe={emPe} />
    </>
  );
}

/** O dirigível por dentro: a ala médica, o convés e a oficina. */
export const criaTrilhas: Casa = {
  climas,
  ceu: [0.1, 0.1, 0.1, 0.1],
  velas,
  // a placa de runas do teto, no lugar de um lustre
  lampioes: { lustre: [[0, 768, 180]] },
  // a costela de madeira que segura o casco, com as cintas de latão
  coluna: {
    parede: 2,
    quadrada: true,
    perfil: [
      [0.06, -0.7], [0.06, -0.128], [0.054, -0.122], [0.046, -0.118], [0.046, 0.18], [0.053, 0.184],
      [0.053, 0.236], [0.046, 0.24], [0.046, 1.6],
    ],
    trechos: [[-0.7, -0.122, 958, 908, 122, 16], [-0.122, 0.182, 890, 400, 120, 13], [0.182, 0.238, 129, 97, 117, 9], [0.238, 1.6, 330, 165, 126, 11]],
    nicho: { parede: 2, de: [0.002, 0.24], ate: [0.05, 0.86], raio: 1.28, graus: 20 },
  },
  tinta,
  livre: (c) => c.passo + 1.2,
  Dentro,
  Fim: Leme,
  icone: (
    <>
      <circle r="6.6" />
      <path d="M0 -8.4V-2.2M0 8.4V2.2M-8.4 0H-2.2M8.4 0H2.2M-5.2 -5.2L-1.6 -1.6M5.2 5.2L1.6 1.6M5.2 -5.2L1.6 -1.6M-5.2 5.2L-1.6 1.6" />
      <circle r="2.1" className="lg-miolo" />
    </>
  ),
  selo: 'leme',
};
