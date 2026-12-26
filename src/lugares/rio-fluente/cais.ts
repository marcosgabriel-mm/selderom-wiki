import { Vector3, type Camera } from 'three';
import { sound } from '../../lib/audio';

/** A última cena: quatro velas em barquinhos, uma por pessoa. O rio leva três. Quem escreve por quadro é Cais.tsx. */
export const QUEM = ['Mike', 'Paimon', 'Corvo', 'Kael'];
/** a água, em px da pintura: onde ela começa lá na outra margem e onde acaba no peitoril */
export const AGUA = { longe: 562, perto: 598, x0: 474, x1: 1062 };
/** o meio do arco do meio: é ali que a de Kael para */
const MEIO_DO_RIO = 772;
const ARCOS = [544, 767, 991];
/** a paisagem fica a esta distância, e a parede dos arcos a esta outra */
export const LONGE = 16;
export const PAREDE = 6;
export const MIRA = [768, 588] as const;
const FUGA = [768, 610] as const;

export interface Luzinha {
  x: number;
  y: number;
  forca: number;
}
export const cais = {
  luzes: QUEM.map((): Luzinha => ({ x: 0, y: 0, forca: 0 })),
  postas: 0,
  /** segundos desde a última; depois de um tempo sai o fecho */
  desde: 0,
  fim: false,
  olho: null as Camera | null,
  no: null as HTMLElement | null,
  avisar: null as (() => void) | null,
};

/** para onde o olho aponta, lá na paisagem. O mesmo cálculo está em tinta.ts: mudou um, mude o outro */
const [o, d] = [new Vector3(), new Vector3()];
const daParede = (v: Vector3) => v.set(v.z, v.y, -v.x);
export function naPaisagem(ndcX: number, ndcY: number): [number, number] {
  const olho = cais.olho!;
  d.set(ndcX, ndcY, 0.5).unproject(olho).sub(olho.position);
  o.copy(olho.position);
  daParede(d);
  daParede(o);
  const t = (-LONGE - o.z) / Math.min(-0.01, d.z);
  const anda = Math.max(0, -o.z);
  const cabe = (PAREDE / (PAREDE - anda)) * ((LONGE - anda) / LONGE);
  return [MIRA[0] + (FUGA[0] + (920 * (o.x + d.x * t)) / LONGE - MIRA[0]) / cabe, MIRA[1] + (FUGA[1] - (920 * (o.y + d.y * t)) / LONGE - MIRA[1]) / cabe];
}

/** a vela desce na água, no ponto mais perto da mão */
export function pousar(x: number, y: number) {
  if (cais.postas >= QUEM.length) return;
  const arco = ARCOS.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
  const l = cais.luzes[cais.postas];
  l.x = Math.max(arco - 56, Math.min(arco + 56, x));
  l.y = Math.max(AGUA.longe + 6, Math.min(AGUA.perto - 6, y));
  l.forca = 0.01;
  sound.vela(cais.postas);
  cais.postas++;
  cais.desde = 0;
  cais.avisar?.();
}
/** o botão e o teclado: cada uma sai de um lugar */
const DAQUI: [number, number][] = [[596, 588], [946, 578], [812, 590], [728, 580]];
export const soltarUma = () => pousar(...DAQUI[Math.min(3, cais.postas)]);

export function correr(dt: number, parado: boolean) {
  cais.luzes.forEach((l, i) => {
    if (i >= cais.postas) return;
    const perto = (l.y - AGUA.longe) / (AGUA.perto - AGUA.longe);
    if (parado) {
      // sem movimento: no fim só a de Kael está na água
      l.forca = cais.fim && i < 3 ? 0 : 1;
      if (i === 3) l.x = MEIO_DO_RIO;
      return;
    }
    l.forca = Math.min(1, l.forca + dt * 1.6);
    // a de Kael vai até o meio, e a corrente passa por ela
    if (i === 3) l.x += (MEIO_DO_RIO - l.x) * (1 - Math.exp(-dt * 0.45));
    else {
      l.x -= dt * (9 + 9 * perto);
      if (l.x < AGUA.x0) l.forca = Math.max(0, 1 - (AGUA.x0 - l.x) / 26);
    }
  });
  if (cais.postas < QUEM.length || cais.fim) return;
  cais.desde += dt;
  if (cais.desde > (parado ? 1.6 : 3.4)) {
    cais.fim = true;
    cais.avisar?.();
  }
}
export function recolher() {
  Object.assign(cais, { postas: 0, desde: 0, fim: false });
  cais.luzes.forEach((l) => (l.forca = 0));
  cais.avisar?.();
}
