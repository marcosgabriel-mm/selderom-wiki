import type { Fase } from '../comum/Palco';

/** as pedras, de baixo para cima */
export const PEDRAS = ['pedra_braco', 'pedra_pulso', 'pedra_mao'] as const;
export const NOMES = ['Braço', 'Pulso', 'Mão'];
/** quantas notas a luva toca antes de esperar a resposta */
export const FRASE = 4;
/** da resposta certa até a pauta inteira, em segundos */
export const DURACAO = 5.4;

/** Estado de quadro da luva. */
export const luva = {
  fase: 'longe' as Fase,
  giro: 0,
  vg: 0,
  /** inclinação da mão que a segura */
  tomba: 0,
  arrasta: false,
  zoom: 0,
  mouse: { x: 0, y: 0 },
  /** 0..1 por pedra: a luz que ainda resta do último toque */
  luz: [0, 0, 0],
  /** onde cada pedra está na tela, em px do palco, e o raio dela */
  tela: [0, 1, 2].map(() => ({ x: -999, y: -999, r: 1 })),
  /** 0..1 por dedo: a flexão do último toque, do polegar ao mínimo */
  dedos: [0, 0, 0, 0, 0],
  /** 0..1 por linha: quanto ainda vibra */
  fios: [0, 0, 0, 0, 0],
  /** os pontos da frente de cada linha, na tela: é onde a mão pega */
  pega: [0, 1, 2, 3, 4].map(() => new Float32Array(PEGA() * 2)),
  /** encolhe de susto quando a resposta sai errada */
  susto: 0,
  /** relógio da abertura */
  t: 0,
  fechando: false,
  acesa: 0,
  parado: false,
};

export function PEGA() {
  return 26;
}

export function reinicia() {
  Object.assign(luva, { fase: 'longe', vg: 0, tomba: 0, arrasta: false, zoom: 0, susto: 0, t: 0, fechando: false });
  luva.luz.fill(0);
  luva.dedos.fill(0);
  luva.fios.fill(0);
}

/** uma linha é tocada: ela vibra e o dedo dela desce */
export function toca(i: number, forca = 1) {
  luva.fios[i] = Math.max(luva.fios[i], forca);
  luva.dedos[i] = Math.max(luva.dedos[i], forca);
}

/** quatro notas, sem repetir a pedra anterior e passando pelas três */
export function sorteia() {
  for (;;) {
    const f: number[] = [];
    while (f.length < FRASE) {
      const n = Math.floor(Math.random() * 3);
      if (n !== f[f.length - 1]) f.push(n);
    }
    if (new Set(f).size === 3) return f;
  }
}
