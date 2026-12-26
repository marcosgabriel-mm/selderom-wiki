import type { Fase } from '../comum/Palco';

/** a portinhola: solta a trava aqui, e aberta de todo ali (radianos) */
export const TRAVA = 0.62;
export const ABERTA = 2.15;
/** até as almas irem embora e só uma ficar, em segundos */
export const DURACAO = 9.5;

/** Estado de quadro do lampião. */
export const lampiao = {
  fase: 'longe' as Fase,
  /** o pêndulo: para o lado e para a frente, em radianos */
  ax: 0,
  az: 0,
  vax: 0,
  vaz: 0,
  /** onde a mão o segura */
  puxaX: 0,
  puxaZ: 0,
  arrasta: false,
  /** o giro na corrente */
  giro: 0,
  vg: 0,
  zoom: 0,
  mouse: { x: 0, y: 0 },
  /** ângulo da portinhola, e onde a mão a quer */
  porta: 0,
  quer: 0,
  naMao: false,
  /** relógio das almas, 0 a DURACAO e além */
  t: 0,
  fechando: false,
  /** 0..1: quanto ainda há lá dentro */
  cheio: 1,
  acesa: 0,
  parado: false,
};

export function reinicia() {
  Object.assign(lampiao, { fase: 'longe', puxaX: 0, puxaZ: 0, arrasta: false, vg: 0, zoom: 0, quer: 0, naMao: false, t: 0, fechando: false });
}
