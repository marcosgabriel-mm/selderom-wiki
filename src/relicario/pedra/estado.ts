import type { Fase } from '../comum/Palco';

/** quanto tempo a mão precisa ficar, em segundos */
export const SEGURA = 2.9;
/** quanto dura a quebra */
export const DURACAO = 5.2;

/** Estado de quadro da pedra negra. */
export const pedra = {
  fase: 'longe' as Fase,
  /** a mão está encostada */
  segura: false,
  /** 0..1: quanto ela já respondeu */
  forca: 0,
  /** relógio da quebra, 0 a DURACAO; anda para trás ao juntar */
  t: 0,
  fechando: false,
  giro: 0,
  vx: 0,
  inclina: 0,
  vy: 0,
  arrasta: false,
  zoom: 0,
  /** o ponteiro, de -1 a 1, dentro do palco */
  mouse: { x: 0, y: 0 },
  /** segundos sem mexer: é quando as luzes viram para quem olha */
  quieta: 0,
  acesa: 0,
  parado: false,
};

export function reinicia() {
  Object.assign(pedra, { fase: 'longe', segura: false, forca: 0, t: 0, fechando: false, vx: 0, vy: 0, arrasta: false, zoom: 0, quieta: 0 });
}
