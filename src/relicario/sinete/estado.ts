import { Quaternion } from 'three';
import type { Fase } from '../comum/Palco';

/** quanto a mão desce, em fração da altura do palco, para o anel chegar ao fundo da cera */
export const CURSO = 0.3;

/** Estado de quadro do sinete. */
export const sinete = {
  fase: 'longe' as Fase,
  pose: new Quaternion(),
  vx: 0,
  vy: 0,
  arrasta: false,
  zoom: 0,
  mouse: { x: 0, y: 0 },
  /** 0..1: a cera que já caiu na carta */
  poca: 0,
  /** 0..1: quanto o anel desceu (0 no ar, 1 no fundo) */
  desce: 0,
  /** onde a mão quer que ele esteja */
  quer: 0,
  naMao: false,
  /** o mais fundo que ele já foi: é a marca que fica */
  marca: 0,
  /** aperta sozinho, para quem usa o botão */
  sozinho: false,
  /** segundos no fundo */
  fundo: 0,
  /** 0..1: a cera esfria */
  fria: 0,
  /** 0..1: o anel sai de cima e deita ao lado */
  sai: 0,
  acesa: 0,
  parado: false,
};

export function reinicia() {
  Object.assign(sinete, { fase: 'longe', vx: 0, vy: 0, arrasta: false, zoom: 0, poca: 0, desce: 0, quer: 0, naMao: false, marca: 0, sozinho: false, fundo: 0, fria: 0, sai: 0 });
}
