import { sound } from '../../lib/audio';

export const RUNAS = 16;
const DENTE = (Math.PI * 2) / RUNAS;
/** a roda na pintura da parede esquerda: o meio e até onde ela gira (igual ao anel de scripts/lugar.mjs) */
export const RODA = { x: 768.8, y: 540, r: 113.5 };

/** A roda de runas. Fora do React: quem desenha é a tinta da parede (tinta.ts), quem mexe é Leme.tsx, quem faz andar é Maquina.tsx. */
export const leme = {
  /** ângulo de agora e o que a mão pede; a roda é pesada e chega depois */
  giro: 0,
  alvo: 0,
  embalo: 0,
  presa: false,
  /** qual runa está debaixo do ponteiro de cima, contando as voltas */
  dente: 0,
  acesa: Array.from({ length: RUNAS }, () => false),
  quantas: 0,
  /** a subida, depois da última runa: 0 a 1 */
  subiu: false,
  sobe: 0,
  /** o alvo invisível que recebe a mão, posto em cima da roda a cada quadro */
  no: null as HTMLElement | null,
  avisar: null as ((quantas: number, subiu: boolean) => void) | null,
};

/** gira a roda `angulo` a mais, para o lado do relógio */
export function empurrar(angulo: number) {
  if (!leme.subiu) leme.alvo += angulo;
}
/** a runa que passa debaixo do ponteiro acende */
export function passar() {
  const agora = Math.round(-leme.giro / DENTE);
  if (agora === leme.dente) return;
  const lado = Math.sign(agora - leme.dente);
  for (let d = leme.dente; ; d += lado) {
    const i = ((d % RUNAS) + RUNAS) % RUNAS;
    if (!leme.acesa[i]) {
      leme.acesa[i] = true;
      sound.runa(leme.quantas++);
    }
    if (d === agora) break;
  }
  leme.dente = agora;
  if (leme.quantas === RUNAS && !leme.subiu) {
    leme.subiu = true;
    leme.presa = false;
    sound.levanta();
  }
  leme.avisar?.(leme.quantas, leme.subiu);
}
export function pousar() {
  leme.acesa.fill(false);
  leme.quantas = 0;
  leme.subiu = leme.presa = false;
  leme.embalo = 0;
  // volta a contar de onde a roda parou
  leme.alvo = leme.giro;
  leme.dente = Math.round(-leme.giro / DENTE);
  leme.avisar?.(0, false);
}
