/** Como a sala está em cada noite. Tudo é número: a rolagem mistura uma noite na outra. */
export interface Clima {
  /** sol que entra na sala (0 a 1) */
  dia: number;
  lua: number;
  velas: number;
  nevoa: number;
  /** quanto a câmera andou na direção da cena */
  passo: number;
  /** altura do horizonte na tela: 0 embaixo, 1 em cima */
  horizonte: number;
  /** o lampião de quem visita */
  mao: number;
  /** a luz que sai de uma coisa só (`luz.uBrilhoEm`) */
  brilho: number;
  /** para onde a cena olha, em radianos a partir da frente: a sala vira sozinha até lá */
  vira: number;
  /** na tela em pé, onde cabe menos sala: quanto a mais ela vira e quanto a câmera recua */
  emPe: number;
  recua: number;
  /** e quanto o horizonte dela desce, quando o que interessa está no alto da parede */
  baixa: number;
  /** quanto a câmera desce do olho em direção ao chão: quem caiu vê a sala de baixo */
  agacha: number;
  /** nenhuma claridade entra por cima (1) */
  tampa: number;
  /** o que só existe naquela casa: figuras, objetos, olhos. Cada casa parte de um NADA com todos os seus */
  [dela: string]: number;
}
export const NADA: Clima = { dia: 0, lua: 0, velas: 0, nevoa: 0, passo: 0, horizonte: 0.27, mao: 0, brilho: 0, vira: 0, emPe: 0, recua: 0, baixa: 0, agacha: 0, tampa: 0 };

/** O que muda a cada quadro. Fora do React de propósito. */
export const cena = {
  /** onde a rolagem está, em cenas: 2,5 é meio caminho entre a terceira e a quarta */
  alvo: 0,
  em: 0,
  agora: { ...NADA } as Clima,
  mouse: { x: 0.15, y: 0.1, mexeu: false },
  reduzido: false,
  /** atrás da porta fechada tudo é desenhado uma vez: compila e sobe para a placa antes de alguém ver */
  aquecendo: true,
  /** para onde quem visita quer olhar, em radianos: 0 é o órgão, e cada quarto de volta é uma parede, para a direita */
  giro: 0,
  /** em que cena estava quando virou: rolar para longe dela traz o olhar de volta */
  virouEm: 0,
  /** o quanto a própria cena já virou além do clima dela (o amanhecer da taverna leva o olhar à janela) */
  desvio: 0,
  /** quanto do passo da câmera ela desfaz enquanto isso (0 a 1). Negativo: avança mais */
  recuo: 0,
  /** quanto a câmera desce em qualquer direção (o `agacha` do clima só vale de frente para a cena): quem virou sapo olha em volta do chão */
  desce: 0,
  /** para onde a câmera está olhando agora, já com o balanço do mouse */
  olhar: 0,
  /** o último arrasto virou a sala: o clique que vem no fim dele não conta */
  arrastou: false,
};

/** a mesma direção, entre -π e π */
export const volta = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

const suave = (t: number) => t * t * (3 - 2 * t);
/** Mistura as duas noites vizinhas. Cada uma fica parada um pouco antes de virar a outra. */
export function misturar(noites: Clima[], em: number, saida: Clima) {
  const i = Math.max(0, Math.min(noites.length - 1, Math.floor(em)));
  const a = noites[i];
  const b = noites[Math.min(noites.length - 1, i + 1)];
  const t = suave(Math.max(0, Math.min(1, (em - i - 0.2) / 0.6)));
  for (const k in a) saida[k] = a[k] + (b[k] - a[k]) * t;
  // giro de mais de uma parede: no caminho a câmera volta para o meio, senão o pilar passa colado no rosto
  saida.passo *= 1 - 0.8 * Math.sin(Math.PI * t) * Math.max(0, Math.min(1, Math.abs(b.vira - a.vira) - 1.7));
  return saida;
}
