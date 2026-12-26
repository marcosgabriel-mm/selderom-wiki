import { Vector3 } from 'three';
import type { Casa } from '../casas';
import { pares, type Chama } from '../palco/Brilhos';
import { NADA as BASE, type Clima } from '../palco/estado';
import { Gente, type Pessoa } from '../palco/Gente';
import { QUARTO, type Sala } from '../palco/sala';
import { Partitura } from './Partitura';
import { tinta } from './tinta';
import { Torre } from './Torre';

const NADA: Clima = {
  ...BASE,
  /** o salão claro no fim do corredor, e quem chega por ele */
  salao: 0.35,
  corredor: 0,
  /** Kael na frente da vitrine */
  violinos: 0,
  /** a última: as notas nas cordas. `plateia` é quem está perto da porta, e quem escreve é Torre.tsx */
  partitura: 0,
  plateia: 0,
};
const climas = {
  porta: { ...NADA, dia: 0.3, velas: 1, lua: 0.6 },
  janela: { ...NADA, dia: 0.03, velas: 0.4, lua: 1, tampa: 1, passo: 1.1, horizonte: 0.24, mao: 0.6, vira: 2 * QUARTO, recua: 0.9 },
  corredor: { ...NADA, dia: 0.05, velas: 0.55, lua: 0.7, tampa: 1, passo: 0.4, horizonte: 0.25, mao: 0.6, vira: QUARTO, recua: 0.3, baixa: -0.07, salao: 1, corredor: 1 },
  violinos: { ...NADA, dia: 0.05, velas: 0.8, lua: 0.6, tampa: 1, passo: 2, horizonte: 0.25, mao: 0.5, vira: -QUARTO, recua: 0.7, baixa: -0.08, violinos: 1 },
  partitura: { ...NADA, dia: 0.03, velas: 0.6, lua: 0.6, tampa: 1, passo: 2.2, horizonte: 0.24, mao: 0.35, recua: 0.9, baixa: -0.06, partitura: 1 },
} satisfies Record<string, Clima>;

const LUSTRE: [number, number][] = [[37, 74], [78, 84], [108, 100], [129, 114], [140, 134]];
const velas: Chama[] = [
  ...pares(0, [[190, 498], [197, 636]]), [0, 462, 616],
  ...LUSTRE.flatMap(([d, y]) => [0, 3].flatMap((l) => [[l, 768 - d, y, 0.55], [l, 768 + d, y, 0.55]] as Chama[])),
  ...pares(1, [[211, 494], [130, 568], [101, 600]]), [1, 1035, 680, 1.4],
  ...pares(2, [[308, 440], [334, 560]]),
  ...pares(3, [[264, 428], [186, 538], [344, 596]]),
];
const SALAO = new Vector3(0.7, 0.82, 1);
/** quem esteve aqui, por cena */
const GENTE: Pessoa[] = [
  { quem: 'kael', quando: 'corredor', lado: 1, x: 716, z: 3.75, metros: 1.8, corpo: 0.96, contra: true },
  { quem: 'mike', quando: 'corredor', lado: 1, x: 776, z: 4.3, metros: 1.8, corpo: 1, contra: true },
  { quem: 'morgana', quando: 'corredor', lado: 1, x: 834, z: 3.6, metros: 1.75, corpo: 1, contra: true },
  { quem: 'kael', quando: 'violinos', lado: 3, x: 668, z: 4, metros: 1.8, corpo: 0.96 },
  { quem: 'morgana', quando: 'violinos', lado: 3, x: 886, z: 4.6, metros: 1.75, corpo: 1, espelho: true },
  { quem: 'morgana', quando: 'plateia', lado: 0, x: 896, z: 5.6, metros: 1.75, corpo: 1, espelho: true },
  { quem: 'kael', quando: 'plateia', lado: 0, x: 640, z: 5.3, metros: 1.8, corpo: 0.96 },
];

function Dentro({ base, paredes }: { base: string; paredes: Sala[]; baixo: boolean }) {
  return (
    <>
      <Torre base={base} paredes={paredes} />
      <Gente base={base} arte={paredes[0].arte} gente={GENTE} beira={SALAO} brilha />
    </>
  );
}

/** A biblioteca no alto da torre do rei: a porta sem maçaneta, o corredor, Mirlana pela janela e os cinco violinos. */
export const torre: Casa = {
  climas,
  ceu: [0.1, 0.1, 0.1, 0.1],
  velas,
  lampioes: { lustre: [[0, 768, 110]] },
  piso: true,
  // o pilar de pedra que o pintor pôs na beira de cada parede
  coluna: {
    parede: 0,
    quadrada: true,
    lisa: true,
    claro: 1.1,
    perfil: [[0.086, -0.7], [0.086, -0.27], [0.079, -0.255], [0.079, -0.2], [0.086, -0.19], [0.086, -0.172], [0.068, -0.155], [0.068, 1.6]],
    trechos: [[-0.7, -0.255, 912, 850, 90, 58], [-0.255, -0.19, 838, 728, 90, 58], [-0.19, -0.155, 720, 686, 90, 58], [-0.155, 0.62, 676, 20, 90, 58], [0.62, 1.6, 20, 676, 90, 58]],
    nicho: { parede: 0, de: [0.14, 0.34], ate: [0.27, 0.98], raio: 1.28, graus: 20 },
  },
  tinta,
  livre: (c) => c.passo + 1.25,
  Dentro,
  Fim: Partitura,
  icone: (
    <>
      <path d="M0 -8.4V-2M-1.6 -7.2H1.6" />
      <path d="M0 -3.4C-3.2 -3.4 -4 -1.6 -3.4 -0.2C-3 1 -2.4 1.4 -3 2.4C-4.6 3.4 -5 8 0 8S4.6 3.4 3 2.4C2.4 1.4 3 1 3.4 -0.2C4 -1.6 3.2 -3.4 0 -3.4Z" />
      <circle r="1.1" cy="4.6" className="lg-miolo" />
    </>
  ),
  selo: 'cordas',
};
