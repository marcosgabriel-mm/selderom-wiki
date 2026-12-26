import { Vector3 } from 'three';
import type { Casa } from '../casas';
import type { Chama } from '../palco/Brilhos';
import { NADA as BASE, type Clima } from '../palco/estado';
import { Gente, type Pessoa } from '../palco/Gente';
import { QUARTO, type Sala } from '../palco/sala';
import { Cais } from './Cais';
import { tinta } from './tinta';
import { Velas } from './Velas';

const NADA: Clima = {
  ...BASE,
  /** a claridade em cima do que a cena mostra */
  foco: 0,
  /** Theo e os outros no balcão; o poste da ponte; o fogo e quem chegou por ele; as velas na água */
  balcao: 0,
  poste: 0,
  lareira: 0,
  luzes: 0,
};
const climas = {
  porta: { ...NADA, dia: 0.3, velas: 1, lua: 0.6 },
  balcao: { ...NADA, dia: 0.03, tampa: 1, velas: 0.8, lua: 0.8, passo: 1.45, horizonte: 0.25, mao: 0.6, recua: 0.55, emPe: 0.06, baixa: -0.07, foco: 0.85, balcao: 1 },
  poste: { ...NADA, dia: 0.03, tampa: 1, velas: 0.6, lua: 0.9, passo: 1.2, horizonte: 0.25, mao: 0.5, vira: 2 * QUARTO, recua: 0.3, baixa: -0.07, foco: 0.35, poste: 1 },
  lareira: { ...NADA, dia: 0.02, tampa: 1, velas: 0.3, lua: 0.8, passo: 2.7, horizonte: 0.27, mao: 0.5, vira: -QUARTO, recua: 1, baixa: -0.07, foco: 0.8, lareira: 1 },
  luzes: { ...NADA, dia: 0.02, tampa: 1, velas: 0.45, lua: 1, passo: 3.6, horizonte: 0.36, mao: 0.35, vira: QUARTO, recua: 0.4, luzes: 1 },
} satisfies Record<string, Clima>;

/** a mesma chama dos dois lados da pintura */
const dois = (l: number, pts: [number, number][]) => pts.flatMap(([x, y]) => [[l, x, y], [l, 1536 - x, y]] as Chama[]);
const LUSTRE: Chama[] = [[619, 164], [649, 130], [708, 107], [828, 107], [886, 130], [917, 164]].flatMap(([x, y]) => [0, 1, 3].map((l) => [l, x, y, 0.5] as Chama));
const velas: Chama[] = [
  ...LUSTRE,
  // a roda de pilares passa na frente destes: iluminam a parede, sem halo (o tamanho negativo)
  ...[0, 1, 2].flatMap((l) => [[l, 157, 682, -1], [l, 1415, 682, -1]] as Chama[]), [3, 99, 682, -1], [3, 1441, 682, -1], [3, 224, 350, -1], [3, 1313, 350, -1],
  ...[0, 1].flatMap((l) => [[l, 241, 388, -1], [l, 1295, 388, -1]] as Chama[]),
  ...dois(0, [[402, 470]]), ...dois(0, [[694, 512], [560, 522]]),
  ...dois(1, [[440, 487], [650, 485]]), [1, 640, 597, 0.7], [1, 768, 597, 0.7], [1, 896, 597, 0.7],
  ...dois(2, [[448, 430]]),
  [3, 622, 536, 0.5], [3, 928, 536, 0.5], [3, 886, 584, 0.5], [3, 358, 574, 0.6], [3, 1164, 464, 0.6], [3, 770, 602, 1.1],
];
const LUA = new Vector3(0.6, 0.72, 1);
/** quem esteve aqui, por cena */
const GENTE: Pessoa[] = [
  { quem: 'theo', quando: 'balcao', lado: 0, x: 682, z: 4.15, metros: 1.8, corpo: 1 },
  { quem: 'ophilia', quando: 'balcao', lado: 0, x: 738, z: 3.9, metros: 1.7, corpo: 1, espelho: true },
  { quem: 'kael', quando: 'balcao', lado: 0, x: 838, z: 3.7, metros: 1.8, corpo: 0.96, espelho: true },
  { quem: 'mike', quando: 'balcao', lado: 0, x: 884, z: 4, metros: 1.8, corpo: 1, espelho: true },
  { quem: 'annatar', quando: 'balcao', lado: 0, x: 922, z: 4.3, metros: 1.85, corpo: 1, espelho: true },
  { quem: 'mike', quando: 'poste', lado: 2, x: 722, z: 3.4, metros: 1.8, corpo: 1, contra: true },
  // nesta pintura a mobília é maior do que nas outras: a gente acompanha a cadeira e a lareira, não o metro
  { quem: 'mike', quando: 'lareira', lado: 3, x: 694, z: 4.55, metros: 2.75, corpo: 1 },
  { quem: 'paimon', quando: 'lareira', lado: 3, x: 846, z: 4.35, metros: 2.75, corpo: 1, espelho: true },
];

function Dentro({ base, paredes }: { base: string; paredes: Sala[]; baixo: boolean }) {
  return (
    <>
      <Cais base={base} paredes={paredes} />
      <Gente base={base} arte={paredes[0].arte} gente={GENTE} beira={LUA} />
    </>
  );
}

/** A taverna de Mirlana na beira da água: o balcão redondo, os três arcos do rio, a ponte pela porta e a lareira. */
export const rioFluente: Casa = {
  climas,
  ceu: [0.1, 0.1, 0.1, 0.1],
  velas,
  lampioes: { lustre: [[0, 768, 150]] },
  piso: true,
  // o poste de madeira da entrada do salão
  coluna: {
    parede: 2,
    quadrada: true,
    perfil: [[0.07, -0.7], [0.07, 0.40], [0.08, 0.41], [0.08, 0.47], [0.07, 0.48], [0.07, 1.6]],
    trechos: [[-0.7, 0.41, 620, 270, 1384, 20], [0.41, 0.47, 244, 206, 1386, 22], [0.47, 1.6, 190, 10, 1389, 20]],
    nicho: { parede: 2, de: [0.128, 0.36], ate: [0.186, 0.98], raio: 1.28, graus: 20 },
  },
  tinta,
  livre: (c) => c.passo + 1.2,
  Dentro,
  Fim: Velas,
  icone: (
    <>
      <path d="M-8.5 1.500L-4.5 3.500H4.500L8.5 1.500L5.5 7.500H-5.500Z" />
      <path d="M0 3.500V-1.5" />
      <path d="M0 -8C2 -5.5 2.2 -4.3 1.5 -2.900A1.7 1.7 0 0 1 -1.5 -2.900C-2.2 -4.3 -2 -5.5 0 -8Z" className="lg-miolo" />
    </>
  ),
  selo: 'rio',
};
