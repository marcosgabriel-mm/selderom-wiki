import { Vector3 } from 'three';
import type { Casa } from '../casas';
import { pares, type Chama } from '../palco/Brilhos';
import { NADA as BASE, type Clima } from '../palco/estado';
import { Gente, type Pessoa } from '../palco/Gente';
import { QUARTO, type Sala } from '../palco/sala';
import { Escolha } from './Escolha';
import { Pedra } from './Pedra';
import { Salao } from './Salao';
import { tinta } from './tinta';

const NADA: Clima = {
  ...BASE,
  /** o sol das cinco, que entra pela porta */
  tarde: 0,
  /** o ouro do trono, com a Deusa na sala */
  trono: 0,
  /** o céu que muda de cor */
  ceu: 0,
  /** quem está de pé, por cena (GENTE, abaixo) */
  chegada: 0,
  banquete: 0,
  /** a última: o bloco no meio do salão dos heróis */
  herois: 0,
};
const climas = {
  porta: { ...NADA, dia: 1, velas: 0.5 },
  cinco: { ...NADA, dia: 0.62, tarde: 1, velas: 0.8, passo: 0.55, horizonte: 0.26, vira: -2 * QUARTO, recua: 0.45, chegada: 1 },
  banquete: { ...NADA, dia: 0.42, velas: 1, passo: 1.1, horizonte: 0.27, vira: -4 * QUARTO, recua: 0.6, trono: 1, banquete: 1 },
  ceu: { ...NADA, dia: 1, velas: 0.2, passo: 0.85, horizonte: 0.27, vira: -3 * QUARTO, recua: 0.55, ceu: 1 },
  herois: { ...NADA, tampa: 1, dia: 0.06, lua: 0.35, velas: 0.2, passo: 0.5, horizonte: 0.3, mao: 0.85, vira: -5 * QUARTO, recua: 0.3, herois: 1 },
} satisfies Record<string, Clima>;

const velas: Chama[] = [
  ...pares(0, [[317, 628], [330, 620], [343, 630], [459, 650], [476, 650], [555, 668], [586, 672]]),
  [2, 768, 368, 2], [2, 768, 434, 1.6], [2, 768, 480],
];
const TARDE = new Vector3(1, 0.7, 0.38);
/** quem esteve aqui, por cena */
const GENTE: Pessoa[] = [
  { quem: 'mike', quando: 'chegada', lado: 2, x: 716, z: 2.7, metros: 1.8, corpo: 1, contra: true },
  { quem: 'ophilia', quando: 'chegada', lado: 2, x: 842, z: 2.55, metros: 1.5, corpo: 0.9, contra: true },
  { quem: 'paimon', quando: 'banquete', lado: 0, x: 706, z: 3.05, metros: 2, corpo: 1 },
  { quem: 'ophilia', quando: 'banquete', lado: 0, x: 786, z: 2.95, metros: 1.5, corpo: 0.9 },
  // longe dos outros dois, e à vontade
  { quem: 'kael', quando: 'banquete', lado: 0, x: 906, z: 2.75, metros: 1.8, corpo: 1 },
];

function Dentro({ base, paredes }: { base: string; paredes: Sala[]; baixo: boolean }) {
  return (
    <>
      <Salao base={base} paredes={paredes} />
      <Pedra base={base} paredes={paredes} />
      <Gente base={base} arte={paredes[0].arte} gente={GENTE} beira={TARDE} brilha />
    </>
  );
}

/** O Palácio da Alvorada: o trono, a varanda que dá para o coliseu, a porta do jardim e o salão dos heróis. */
export const palacio: Casa = {
  climas,
  ceu: [0.1, 0.1, 0.1, 0.1],
  velas,
  lampioes: { lustre: [[0, 768, 180]] },
  // a coluna de mármore da beira da porta, com o capitel de ouro
  coluna: {
    parede: 2,
    inteira: true,
    claro: 0.82,
    perfil: [
      [0.068, -0.7], [0.068, -0.12], [0.074, -0.115], [0.074, -0.09], [0.058, -0.085], [0.06, -0.07], [0.056, -0.055], [0.047, -0.05],
      [0.0455, 0.36], [0.052, 0.363], [0.052, 0.378], [0.05, 0.385], [0.06, 0.43], [0.078, 0.462], [0.082, 0.466], [0.082, 0.486], [0.06, 0.492], [0.06, 1.6],
    ],
    trechos: [[-0.7, -0.118, 790, 702, 134, 52], [-0.118, -0.088, 699, 682, 134, 58], [-0.088, -0.052, 680, 662, 135, 48], [-0.052, 0.361, 655, 136, 136, 42], [0.361, 0.38, 130, 108, 136, 46], [0.38, 0.464, 104, 32, 137, 54], [0.464, 0.489, 26, 12, 137, 66], [0.489, 1.6, 640, 140, 30, 24]],
    nicho: { parede: 2, de: [0.004, 0.2], ate: [0.05, 0.95], raio: 1.28, graus: 20 },
  },
  tinta,
  livre: (c) => c.passo + (c.herois > 0.5 ? 1.4 : 1.3),
  Dentro,
  Fim: Escolha,
  icone: (
    <>
      <path d="M-6 8H6M-4.6 8V4.4H4.6V8" />
      <path d="M-3.4 4.4C-3.4 .6 -2.4 -.4 0 -.4S3.4 .6 3.4 4.4" />
      <circle r="2.6" cy="-4" className="lg-miolo" />
    </>
  ),
  selo: 'louro',
};
