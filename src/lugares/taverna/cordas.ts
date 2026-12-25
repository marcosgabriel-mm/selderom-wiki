import { sound } from '../../lib/audio';
import type { Chama } from '../palco/Brilhos';

export const NOTAS = ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'];
/** os sete do lustre, da esquerda para a direita: valem para as quatro paredes */
export const LUSTRE: Chama[] = [[0, 657, 190], [0, 691, 157], [0, 712, 212], [0, 768, 137], [0, 827, 212], [0, 845, 157], [0, 879, 190]];
const sete = <T,>(v: T) => NOTAS.map(() => v);

/** O que as sete cordas estão fazendo. Fora do React: quem desenha é Cordas.tsx, quem escuta a mão é Alaude.tsx. */
export const cordas = {
  /** quanto cada uma vibra, e onde está a luz que sobe por ela (0 no alaúde, 1 no lustre; -1 parada) */
  bate: sete(0),
  sobe: sete(-1),
  acesa: sete(false),
  luz: sete(0),
  quando: sete(0),
  /** o sol, depois da sétima: 0 a 1. Ele nasce devagar e se põe depressa */
  sol: 0,
  nasceu: false,
  /** alguém já passou a mão: para de chamar */
  tocou: false,
  /** as pontas na tela, de -1 a 1: no lustre (x, y) e no alaúde (x, y) */
  pontas: NOTAS.map(() => [0, 0, 0, 0]),
  avisar: null as ((acesas: boolean[], amanheceu: boolean) => void) | null,
};

export function tocar(i: number, forca = 1) {
  const agora = performance.now();
  if (agora - cordas.quando[i] < 110) return;
  cordas.quando[i] = agora;
  cordas.tocou = true;
  cordas.bate[i] = Math.min(1, forca);
  if (!cordas.acesa[i] && cordas.sobe[i] < 0) cordas.sobe[i] = 0;
  sound.alaude(i, 0.5 + forca * 0.5);
}
export function calar() {
  cordas.acesa.fill(false);
  cordas.sobe.fill(-1);
  cordas.nasceu = false;
  cordas.avisar?.([...cordas.acesa], false);
}

/** a que distância (na altura da tela, 2 é a tela toda) o ponto está da corda i */
export function perto(i: number, x: number, y: number, aspecto: number) {
  const [ax, ay, bx, by] = cordas.pontas[i];
  const [dx, dy, px, py] = [(bx - ax) * aspecto, by - ay, (x - ax) * aspecto, y - ay];
  const k = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - dx * k, py - dy * k);
}
/** onde a mão estava, e de que lado de cada corda */
const mao = { x: 0, y: 0, lados: sete(0) };
const lado = ([ax, ay, bx, by]: number[], x: number, y: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
/** a mão chegou, ou passou sem tocar: só guarda onde está */
export function pousar(x: number, y: number) {
  [mao.x, mao.y] = [x, y];
  cordas.pontas.forEach((q, i) => (mao.lados[i] = lado(q, x, y)));
}
/** toca toda corda que trocou de lado desde a última vez. A sala balança com a mão, então a corda também pode passar por ela */
export function passar(x: number, y: number) {
  const forca = 0.35 + Math.min(0.65, Math.hypot(x - mao.x, y - mao.y) * 6);
  cordas.pontas.forEach((q, i) => {
    const [antes, agora] = [mao.lados[i], lado(q, x, y)];
    if (antes * agora >= 0) return;
    // o ponto em que cruzou tem de cair na corda, e não na continuação dela
    const k = antes / (antes - agora);
    const [ax, ay, bx, by] = q;
    const [px, py] = [mao.x + (x - mao.x) * k - ax, mao.y + (y - mao.y) * k - ay];
    const t = (px * (bx - ax) + py * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1);
    if (t > 0 && t < 1) tocar(i, forca);
  });
  pousar(x, y);
}
