/**
 * Estado mutável compartilhado entre DOM (GSAP/ScrollTrigger) e WebGL (useFrame).
 * Não é estado React de propósito: muda a cada frame.
 */
export const live = {
  /** 0..8: quantas letras de SELDEROM já se formaram no loader */
  intro: 0,
  /** 0..1: mergulho para dentro do "O" */
  zoom: 0,
  /** 0..1: opacidade geral da cena do hero (some depois do mergulho) */
  heroVisible: 1,
  /** mouse em NDC (-1..1) e em pixels */
  mouse: { x: 0, y: 0, px: 0, py: 0, moved: false },
  /** jogador ativo (índice em personagens.json) e progresso 0..1 dentro da seção */
  player: { index: -1, progress: 0, visible: 0 },
  /** centro do "O" em coordenadas de tela (px), atualizado pelo WebGL para o portal DOM */
  oScreen: { x: 0, y: 0, r: 0 },
  /** a pessoa já passou da tela de entrada */
  dentro: false,
  reducedMotion: false,
  tier: 'high' as 'high' | 'low',
};

export function detectTier(): 'high' | 'low' {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(innerWidth, innerHeight) < 700;
  const cores = navigator.hardwareConcurrency ?? 4;
  return coarse || small || cores <= 4 ? 'low' : 'high';
}
