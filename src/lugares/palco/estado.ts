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
}
const NADA: Clima = { dia: 0, lua: 0, velas: 0, nevoa: 0, passo: 0, horizonte: 0.27, mao: 0, vulto: 0, olhos: 0, fora: 0, sonata: 0, pedra: 0, orbe: 0, lampiao: 0, almas: 0, brilho: 0, ciano: 0 };

export const CLIMAS = {
  porta: { ...NADA, dia: 1, velas: 1 },
  dia: { ...NADA, dia: 1, velas: 1, passo: 0.12, horizonte: 0.29 },
  noite: { ...NADA, lua: 0.8, velas: 0.55, nevoa: 0.5, passo: 0.2, horizonte: 0.31, mao: 1, vulto: 1 },
  luta: { ...NADA, lua: 0.3, nevoa: 0.9, passo: 0.36, horizonte: 0.33, mao: 0.9, vulto: 1, olhos: 1, fora: 1 },
  pedra: { ...NADA, lua: 0.5, nevoa: 0.45, passo: 0.46, horizonte: 0.42, mao: 0.8, sonata: 1, pedra: 1, brilho: 1 },
  queda: { ...NADA, lua: 0.55, nevoa: 0.35, passo: 0.56, horizonte: 0.42, mao: 0.8, pedra: 1, orbe: 1, lampiao: 1, brilho: 0.75, ciano: 0.35 },
  almas: { ...NADA, dia: 0.92, velas: 1, passo: 0.34, horizonte: 0.17, mao: 0, lampiao: 1, almas: 1, brilho: 0.45, ciano: 1 },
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
};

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
