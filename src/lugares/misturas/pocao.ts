import { sound } from '../../lib/audio';
import { cena } from '../palco/estado';

/** As três cores nos bulbos de vidro da parede dos alambiques, da esquerda para a direita. `cor` é luz, não tela */
export const CORES = [
  { id: 'roxo', nome: 'Roxo', cor: [0.34, 0.075, 0.5] },
  { id: 'ambar', nome: 'Âmbar', cor: [0.92, 0.36, 0.05] },
  { id: 'verde', nome: 'Verde', cor: [0.16, 0.46, 0.08] },
] as const;
/** a cor em que tudo acaba, seja qual for a ordem */
export const DE_SAPO = [0.2, 0.62, 0.04] as const;

/** A receita e quem a bebeu. Fora do React: quem desenha é Loja.tsx, quem mexe é Receita.tsx. */
export const pocao = {
  /** quanto de cada cor já correu do bulbo até o balão (0 a 1) */
  corre: [0, 0, 0],
  /** em que ordem foram abertas: corre uma de cada vez */
  ordem: [] as number[],
  /** as três chegaram no balão */
  pronta: false,
  bebeu: false,
  /** quanto do balão já foi embora */
  gole: 0,
  /** 0 é gente, 1 é sapo. `volta`: pagou, e está crescendo */
  sapo: 0,
  volta: false,
  /** o pulo: altura, velocidade e o quanto amassou no chão */
  salto: { y: 0, v: 0, amassa: 0 },
  /** onde a mão pega na tela: os três bulbos e o balão */
  alvos: [] as (HTMLElement | null)[],
  avisar: null as (() => void) | null,
};

export function abrir(i: number) {
  if (pocao.ordem.includes(i) || pocao.bebeu) return;
  pocao.ordem.push(i);
  pocao.avisar?.();
}
export function beber() {
  if (!pocao.pronta || pocao.bebeu) return;
  pocao.bebeu = true;
  sound.gole();
  pocao.avisar?.();
}
export function pular() {
  const { salto } = pocao;
  if (pocao.sapo < 1 || pocao.volta || salto.y > 0 || salto.v > 0) return;
  sound.coaxo();
  // sem movimento, ele só coaxa
  if (!cena.reduzido) salto.v = 0.8;
}
export function pagar() {
  if (pocao.sapo < 1 || pocao.volta) return;
  pocao.volta = true;
  sound.moedas(7);
  pocao.avisar?.();
}
/** tudo de volta no bulbo */
export function lavar() {
  Object.assign(pocao, { corre: [0, 0, 0], ordem: [], pronta: false, bebeu: false, gole: 0, sapo: 0, volta: false });
  Object.assign(pocao.salto, { y: 0, v: 0, amassa: 0 });
  pocao.avisar?.();
}
