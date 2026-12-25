import { QUARTO } from './sala';

/** Como a sala está em cada noite. Tudo é número: a rolagem mistura uma noite na outra. */
export interface Clima {
  /** sol pela rosácea (0 a 1) */
  dia: number;
  lua: number;
  velas: number;
  nevoa: number;
  /** quanto a câmera andou nave adentro */
  passo: number;
  /** altura do horizonte na tela: 0 embaixo, 1 em cima */
  horizonte: number;
  /** o lampião de quem visita */
  mao: number;
  /** a coisa de pé no meio da nave, e se ela já abriu os olhos */
  vulto: number;
  olhos: number;
  /** o que espera do lado de fora */
  fora: number;
  sonata: number;
  pedra: number;
  orbe: number;
  lampiao: number;
  almas: number;
  /** luz que sai das coisas: verde do orbe ou ciano das almas */
  brilho: number;
  ciano: number;
  /** para que parede a cena olha, em radianos a partir da nave: a sala vira sozinha até lá */
  vira: number;
  /** a chapa de metal sobre o vitral (1 fechada) */
  chapa: number;
}
const NADA: Clima = { dia: 0, lua: 0, velas: 0, nevoa: 0, passo: 0, horizonte: 0.27, mao: 0, vulto: 0, olhos: 0, fora: 0, sonata: 0, pedra: 0, orbe: 0, lampiao: 0, almas: 0, brilho: 0, ciano: 0, vira: 0, chapa: 0 };

export const CLIMAS = {
  porta: { ...NADA, dia: 1, velas: 1 },
  dia: { ...NADA, dia: 1, velas: 1, passo: 0.12, horizonte: 0.29 },
  noite: { ...NADA, lua: 0.8, velas: 0.55, nevoa: 0.5, passo: 0.2, horizonte: 0.31, mao: 1, vulto: 1 },
  luta: { ...NADA, lua: 0.3, nevoa: 0.9, passo: 0.36, horizonte: 0.33, mao: 0.9, vulto: 1, olhos: 1, fora: 1 },
  pedra: { ...NADA, lua: 0.5, nevoa: 0.45, passo: 0.72, horizonte: 0.42, mao: 0.8, sonata: 1, pedra: 1, brilho: 1 },
  queda: { ...NADA, lua: 0.55, nevoa: 0.35, passo: 0.56, horizonte: 0.42, mao: 0.8, pedra: 1, orbe: 1, lampiao: 1, brilho: 0.75, ciano: 0.35 },
  almas: { ...NADA, dia: 0.92, velas: 1, passo: 0.34, horizonte: 0.17, mao: 0, lampiao: 1, almas: 1, brilho: 0.45, ciano: 1 },
  // a última: a sala vira para o vitral, e a chapa fecha sobre ele
  cupula: { ...NADA, lua: 0.4, velas: 1, passo: 0.12, horizonte: 0.25, mao: 1, vira: QUARTO, chapa: 1 },
} satisfies Record<string, Clima>;
export type NomeClima = keyof typeof CLIMAS;

/** O que muda a cada quadro. Fora do React de propósito. */
export const cena = {
  /** onde a rolagem está, em cenas: 2,5 é meio caminho entre a terceira e a quarta */
  alvo: 0,
  em: 0,
  agora: { ...NADA } as Clima,
  mouse: { x: 0.15, y: 0.1, mexeu: false },
  reduzido: false,
  /** atrás da porta fechada tudo é desenhado uma vez: compila e sobe para a placa antes de alguém ver */
  aquecendo: true,
  /** para onde quem visita quer olhar, em radianos: 0 é o órgão, e cada quarto de volta é uma parede, para a direita */
  giro: 0,
  /** em que cena estava quando virou: rolar para longe dela traz o olhar de volta */
  virouEm: 0,
  /** para onde a câmera está olhando agora, já com o balanço do mouse */
  olhar: 0,
  /** o último arrasto virou a sala: o clique que vem no fim dele não conta */
  arrastou: false,
  /** a chapa do vitral: aberta é o pedido de quem visita; abre e feixe andam de 0 a 1. Posições de -1 a 1 na tela */
  sol: { aberta: false, abre: 0, feixe: 0, lenha: { x: -0.6, y: -0.3, meia: 0.04 }, vao: { x: 0, y: 0, alto: 0 } },
};

/** a mesma direção, entre -π e π */
export const volta = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

const suave = (t: number) => t * t * (3 - 2 * t);
/** Mistura as duas noites vizinhas. Cada uma fica parada um pouco antes de virar a outra. */
export function misturar(noites: NomeClima[], em: number, saida: Clima) {
  const i = Math.max(0, Math.min(noites.length - 1, Math.floor(em)));
  const a = CLIMAS[noites[i]];
  const b = CLIMAS[noites[Math.min(noites.length - 1, i + 1)]];
  const t = suave(Math.max(0, Math.min(1, (em - i - 0.2) / 0.6)));
  for (const k of Object.keys(saida) as (keyof Clima)[]) saida[k] = a[k] + (b[k] - a[k]) * t;
  return saida;
}
