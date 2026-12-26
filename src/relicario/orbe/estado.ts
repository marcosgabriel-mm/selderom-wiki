import { Quaternion } from 'three';

/** longe: gira na mão · perto: a câmera encosta no medalhão · aberto: vale desde que começa a abrir */
export type Fase = 'longe' | 'perto' | 'aberto';

/** passo da catraca dos anéis */
export const DENTE = Math.PI / 12;
/** de fora para dentro: raio interno e externo de cada anel, na escala do orbe */
export const ANEIS = [
  { r0: 0.288, r1: 0.383 },
  { r0: 0.196, r1: 0.284 },
  { r0: 0.122, r1: 0.192 },
];
/** onde os anéis começam, em dentes: longe do lugar, mas a poucos giros */
export const EMBARALHO = [7, -5, 10];
/** quanto dura a abertura, em segundos */
export const DURACAO = 8;

const comeco = () => EMBARALHO.map((d) => ({ ang: d * DENTE, alvo: d * DENTE, dente: d }));

/** Estado de quadro do orbe: muda a cada frame, então não é estado do React. */
export const orbe = {
  fase: 'longe' as Fase,
  aneis: comeco(),
  /** anel na mão, -1 se nenhum */
  naMao: -1,
  /** anel sob o mouse */
  sob: -1,
  /** até onde a luz já passou: 1 é só o anel de dentro, 4 é tudo */
  passa: 1,
  /** relógio da abertura, 0 a DURACAO; anda para trás ao fechar */
  t: 0,
  fechando: false,
  /** giro na mão */
  pose: new Quaternion(),
  vx: 0,
  vy: 0,
  /** aberto: a volta da mesa inteira e a altura do olhar */
  volta: 0,
  olhar: 0,
  arrasta: false,
  /** 0..1, aproximação pedida com a roda ou com a pinça */
  zoom: 0,
  mouse: { x: 0, y: 0 },
  /** 0..1: o lampião da sala acende quando o modelo chega */
  acesa: 0,
  parado: false,
};

export function reinicia() {
  Object.assign(orbe, { fase: 'longe', aneis: comeco(), naMao: -1, sob: -1, passa: 1, t: 0, fechando: false, vx: 0, vy: 0, volta: 0, olhar: 0, arrasta: false, zoom: 0 });
}

/** quantos trechos o caminho tem inteiros, do meio para fora */
export function trechos() {
  const [fora, meio, dentro] = orbe.aneis.map((a) => ((a.dente % 24) + 24) % 24);
  if (meio !== dentro) return 1;
  if (fora !== meio) return 2;
  return fora === 0 ? 4 : 3;
}
