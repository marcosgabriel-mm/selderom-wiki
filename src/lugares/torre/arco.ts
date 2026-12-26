import { sound } from '../../lib/audio';

/** As cinco cordas da porta, em px da pintura, da esquerda para a direita. Uma pauta em pé: a corda é a linha, e a altura é o tempo. */
export const CORDAS = [748, 758, 768.5, 778.8, 789];
/** O tema da Morgana (src/lib/audio.ts), nota por nota: o som, a linha da pauta em que ela fica e a altura na porta */
export const PARTITURA = [67, 70, 74, 79, 78, 74, 70, 74].map((som, i) => ({ som, corda: [1, 2, 3, 4, 4, 3, 2, 3][i], y: 466 + i * 28 }));
/** onde a mão pega: a caixa da porta na pintura */
export const PORTA = { x0: 672, x1: 865, y0: 436, y1: 712 };
/** quanto de arco cada nota pede, em px da pintura, e quanto ela perdoa de altura */
const ARCADA = 78;
const PERDOA = 21;

export type Fase = 'toca' | 'aberta' | 'breu' | 'acorda';
/** A porta e quem a toca. Fora do React: quem desenha é Torre.tsx, quem mexe é Partitura.tsx. */
export const porta = {
  fase: 'toca' as Fase,
  nota: 0,
  /** quanto do arco já passou na nota da vez (0 a 1) */
  passada: 0,
  /** quanto cada corda ainda treme */
  treme: [0, 0, 0, 0, 0],
  /** as cordas inteiras (1) ou recolhidas (0), as folhas abertas (1), e quanto a câmera já andou até a pedra */
  cordas: 1,
  abre: 0,
  chega: 0,
  /** há quantos segundos está escuro */
  breu: 0,
  /** quanto de arco passou fora de qualquer nota */
  fora: 0,
  /** o alvo invisível da mão, em cima da porta; o da pedra; e o arco que segue a mão */
  no: null as HTMLElement | null,
  pedra: null as HTMLElement | null,
  avisar: null as (() => void) | null,
};

function soou() {
  const n = PARTITURA[porta.nota];
  sound.arco(n.som);
  porta.treme[n.corda] = 1;
  porta.nota++;
  porta.passada = 0;
  if (porta.nota === PARTITURA.length) {
    porta.fase = 'aberta';
    porta.treme.fill(1);
    sound.cede();
  }
  porta.avisar?.();
}
/** o arco andou `dx` na altura `y`, os dois em px da pintura */
export function passar(dx: number, x: number, y: number, perdoa = PERDOA) {
  if (porta.fase !== 'toca' || Math.abs(x - 768.5) > 92) return;
  const n = PARTITURA[porta.nota];
  const quanto = Math.min(40, Math.abs(dx));
  if (Math.abs(y - n.y) < perdoa) {
    porta.fora = 0;
    porta.passada += quanto / ARCADA;
    porta.treme[n.corda] = Math.max(porta.treme[n.corda], 0.5);
    if (porta.passada >= 1) soou();
    return;
  }
  porta.fora += quanto;
  if (porta.fora < 130) return;
  porta.fora = 0;
  sound.raspa();
  for (let i = 0; i < 5; i++) porta.treme[i] = Math.max(porta.treme[i], 0.35);
}
/** uma nota inteira de uma vez: o botão e o teclado */
export function arcada() {
  if (porta.fase === 'toca') soou();
}
export function pegar() {
  if (porta.fase !== 'aberta' || porta.abre < 0.9) return;
  porta.fase = 'breu';
  porta.breu = 0;
  sound.escuro();
  porta.avisar?.();
}
export function acordar() {
  porta.fase = 'acorda';
  porta.avisar?.();
}
/** a porta fechada outra vez, com as cinco cordas */
export function fechar() {
  Object.assign(porta, { fase: 'toca', nota: 0, passada: 0, cordas: 1, abre: 0, chega: 0, breu: 0, fora: 0 });
  porta.treme.fill(0);
  porta.avisar?.();
}
