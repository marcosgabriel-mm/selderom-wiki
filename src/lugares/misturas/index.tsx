import { Vector3 } from 'three';
import type { Casa } from '../casas';
import type { Chama } from '../palco/Brilhos';
import { NADA as BASE, type Clima } from '../palco/estado';
import { Gente, type Pessoa } from '../palco/Gente';
import { QUARTO, type Sala } from '../palco/sala';
import { Ar } from './Ar';
import { Loja } from './Loja';
import { Receita } from './Receita';
import { Sapo } from './Sapo';
import { tinta } from './tinta';

const NADA: Clima = {
  ...BASE,
  /** quem está de pé, por cena (GENTE, abaixo), e o que a cena põe no ar */
  nariz: 0,
  perfumes: 0,
  norte: 0,
  /** a última: as três cores, o balão e o chão */
  sapo: 0,
};
const climas = {
  porta: { ...NADA, dia: 0.95, velas: 0.6 },
  nariz: { ...NADA, dia: 0.34, velas: 1, passo: 0.45, horizonte: 0.25, mao: 0.5, recua: 0.25, nariz: 1 },
  perfumes: { ...NADA, dia: 0.14, velas: 0.75, passo: 0.42, horizonte: 0.26, mao: 0.85, vira: -QUARTO, emPe: 0.085, recua: 0.42, perfumes: 1 },
  norte: { ...NADA, dia: 0.14, velas: 0.5, passo: 0.85, horizonte: 0.25, mao: 0.3, vira: -2 * QUARTO, emPe: -0.08, recua: 0.4, norte: 1 },
  sapo: { ...NADA, tampa: 1, dia: 0.05, velas: 0.5, passo: 0.72, horizonte: 0.27, mao: 0.75, vira: -3 * QUARTO, recua: 0.6, baixa: 0.07, sapo: 1 },
} satisfies Record<string, Clima>;

const velas: Chama[] = [
  [0, 475, 365], [0, 1065, 365], [0, 1054, 690, 1.6],
  [1, 477, 346], [1, 1059, 346], [1, 616, 558, 1.4], [1, 924, 558, 1.4], [1, 769, 648],
  [2, 250, 300, -1.5], [2, 1288, 300, -1.5],
  [3, 486, 304], [3, 1054, 304], [3, 768, 400, 2.2],
];
const TARDE = new Vector3(0.9, 0.55, 0.5);
/** quem esteve aqui, por cena */
const GENTE: Pessoa[] = [
  { quem: 'mike', quando: 'nariz', lado: 0, x: 652, z: 2.2, metros: 1.8, corpo: 1 },
  { quem: 'kael', quando: 'nariz', lado: 0, x: 786, z: 1.92, metros: 1.8, corpo: 0.96 },
  { quem: 'melissa', quando: 'nariz', lado: 0, x: 896, z: 1.86, metros: 1.68, corpo: 1, espelho: true },
  { quem: 'melissa', quando: 'perfumes', lado: 3, x: 990, z: 1.27, metros: 1.68, corpo: 1, espelho: true },
  { quem: 'melissa-figura', quando: 'norte', lado: 2, x: 618, z: 1.55, metros: 1.68, corpo: 0.87 },
  { quem: 'melissa', quando: 'sapo', lado: 1, x: 990, z: 2.02, metros: 1.68, corpo: 1, espelho: true },
];

function Dentro({ base, paredes, baixo }: { base: string; paredes: Sala[]; baixo: boolean }) {
  return (
    <>
      <Loja base={base} paredes={paredes} />
      <Ar base={base} paredes={paredes} baixo={baixo} />
      <Gente base={base} arte={paredes[0].arte} gente={GENTE} beira={TARDE} brilha />
      <Sapo base={base} />
    </>
  );
}

/** Misturas de Melissa: o caldeirão, os alambiques, a porta que dá para o norte e a parede de gavetas. */
export const misturas: Casa = {
  climas,
  ceu: [0.1, 0.1, 0.1, 0.1],
  velas,
  lampioes: { lustre: [[0, 768, 180]] },
  piso: true,
  // o pilar de pedra lisa que o pintor pôs na beira de cada parede
  coluna: {
    parede: 0,
    quadrada: true,
    lisa: true,
    claro: 1.35,
    perfil: [[0.082, -0.7], [0.082, -0.25], [0.076, -0.235], [0.076, -0.2], [0.066, -0.185], [0.066, 1.6]],
    trechos: [[-0.7, -0.25, 985, 840, 70, 60], [-0.25, -0.185, 832, 772, 70, 60], [-0.185, 0.6, 765, 20, 70, 60], [0.6, 1.6, 20, 765, 70, 60]],
    nicho: { parede: 0, de: [0.136, 0.36], ate: [0.27, 0.98], raio: 1.28, graus: 20 },
  },
  tinta,
  // na tela em pé a câmera recua, e a mão precisa ir mais longe para alcançar a bruma
  livre: (c, emPe) => c.passo + (c.perfumes > 0.5 ? (emPe ? 0.72 + c.recua : 0.72) : 1),
  Dentro,
  Fim: Receita,
  icone: (
    <>
      <path d="M-2 -7.4H2M-1.4 -7.4V-2.2A5.4 5.4 0 1 0 1.4 -2.2V-7.4" />
      <path d="M-5.2 3.4Q-2.6 2 0 3.4T5.2 3.4" />
      <circle r="1.3" cy="5.6" className="lg-miolo" />
    </>
  ),
  selo: 'frasco',
};
