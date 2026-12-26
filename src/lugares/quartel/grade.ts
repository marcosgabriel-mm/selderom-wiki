import { sound } from '../../lib/audio';

/** Medidas do portão na pintura já nivelada (scripts/lib/quartel.mjs), em px. A grade é contada pela ponta dos dentes. */
export const VAO = { x: 768, meia: 147, arco: 367, alto: 129, soleira: 658 };
/** a distância do plano da grade, e onde ela para: como o pintor a deixou, no chão e lá em cima */
export const PLANO = 3.52;
export const PINTADA = 360;
export const CHAO_DELA = 657;
export const ERGUIDA = 226;
export const DENTES = 10;

/** A grade do portão. Fora do React: quem desenha é Portao.tsx, quem mexe é Grade.tsx. */
export const grade = {
  /** a ponta dos dentes, em px da pintura, e a velocidade dela na queda */
  y: PINTADA,
  vel: 0,
  /** já bateu no chão desde que esta cena começou */
  caiu: false,
  /** quanto a mão pede, de 0 a 1, e até onde a catraca segura */
  alvo: 0,
  dente: 0,
  presa: false,
  aberta: false,
  /** o que veio depois de abrir: a lua acaba de subir. De 0 a 1 */
  noite: 0,
  /** o alvo invisível que recebe a mão, posto em cima do vão a cada quadro, e quantos px de tela ele tem de altura */
  no: null as HTMLElement | null,
  alto: 400,
  avisar: null as ((dente: number, aberta: boolean) => void) | null,
};

/** ergue `quanto` a mais. A catraca prende a cada dente: soltou, ela não volta */
export function erguer(quanto: number) {
  if (grade.aberta || !grade.caiu) return;
  grade.alvo = Math.max(grade.dente / DENTES, Math.min(1, grade.alvo + quanto));
  const d = Math.floor(grade.alvo * DENTES + 1e-6);
  if (d <= grade.dente) return;
  grade.dente = d;
  sound.catraca(d);
  if (d === DENTES) {
    grade.aberta = true;
    grade.presa = false;
    sound.luaSobe();
  }
  grade.avisar?.(d, grade.aberta);
}
export function largar() {
  grade.presa = false;
  if (!grade.aberta) grade.alvo = grade.dente / DENTES;
}
/** ela cai outra vez, do alto */
export function descer() {
  grade.alvo = grade.dente = grade.vel = 0;
  grade.caiu = grade.presa = grade.aberta = false;
  grade.avisar?.(0, false);
}
