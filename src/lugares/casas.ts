import type { ComponentType, ReactElement } from 'react';
import type { IUniform } from 'three';
import { biblioteca } from './biblioteca';
import { criaTrilhas } from './cria-trilhas';
import type { FimLugar } from './dados';
import { igreja } from './igreja';
import { misturas } from './misturas';
import type { Chama } from './palco/Brilhos';
import type { Clima } from './palco/estado';
import type { Sala } from './palco/sala';
import { palacio } from './palacio';
import { quartel } from './quartel';
import { taverna } from './taverna';
import { rioFluente } from './rio-fluente';
import { torre } from './torre';

/** O pilar da roda: a forma dele e de que pedaço das pinturas sai a textura. */
export interface Coluna {
  /** de que pintura sai */
  parede: number;
  /** [raio ou meia largura, altura], de baixo para cima */
  perfil: [number, number][];
  /** poste de madeira em vez de coluna redonda */
  quadrada?: boolean;
  /** a coluna pintada cabe inteira no pilar, de beira a beira, na cor dela (pedra clara). Sem isto, a pintura entra no tamanho em que está */
  inteira?: boolean;
  /** pedra lisa: sem o veio de madeira nem o grão que o poste ganha */
  lisa?: boolean;
  /** quanto clarear o pedaço da pintura que está na sombra; menos de 1 escurece a pedra clara */
  claro?: number;
  /** cada altura tem o seu pedaço: [altura de, até, y da pintura de, até, x do meio, meia largura], de baixo para cima */
  trechos: [number, number, number, number, number, number][];
  /** o que se vê entre os dois pilares de cada quina: um retângulo da pintura (de 0 a 1, y para cima), a que distância e com quantos graus */
  nicho: { parede: number; de: [number, number]; ate: [number, number]; raio: number; graus: number };
}

/** O que só uma casa faz com a própria pintura. Vai para dentro do shader das paredes (palco/Nave.tsx), com `PAREDE` valendo de 0 a 3. */
export interface Tinta {
  uniforms: Record<string, IUniform>;
  /**
   * Três funções. `mover(uv)`: de onde vem cada ponto da pintura. `apagar(a, marca, uv)`: a tinta antes da luz.
   * `acender(soma, a, marca, uv, p)`: a cor pronta. `marca` é a máscara luz-n.webp: chama, claridade de fora e o azul, que é da casa.
   */
  glsl: string;
}

export interface UltimaCena {
  c: FimLugar;
  /** a rolagem está nesta cena */
  aqui: boolean;
  virado: boolean;
  corte: number | null;
  /** a cena virou sozinha para outra parede: quantos quartos de volta a mais */
  aoVirar: (quartos: number) => void;
}

/** O que muda de um lugar para outro. O palco (paredes, pilares, luz, câmera) é um só. */
export interface Casa {
  /** `porta` é a entrada; os outros são escolhidos em content/lugares.json */
  climas: Record<string, Clima>;
  /** onde começa o céu em cada parede, para o luar das janelas. Só vale sem `lampioes` */
  ceu: [number, number, number, number];
  /** as chamas pintadas: [parede, x, y, tamanho] */
  velas: Chama[];
  /** a casa tem luz própria: as chamas pintadas iluminam a parede de noite, e `luz-n.webp` diz o que é fogo e o que é vidro */
  lampioes?: { lustre: Chama[] };
  coluna: Coluna;
  /** precisa de `lampioes`: é na máscara deles que ela se orienta */
  tinta?: Tinta;
  /** até onde vai a mão com o lampião antes de esbarrar em quem está de pé */
  livre: (c: Clima, emPe: boolean) => number;
  /** a câmera desce até o chão nesta casa: o ladrilho continua até debaixo de quem olha */
  piso?: boolean;
  /** o que só existe neste lugar: gente, objetos, o que se mexe na última cena */
  Dentro: ComponentType<{ base: string; paredes: Sala[]; baixo: boolean }>;
  /** o texto e o gesto da última cena */
  Fim: ComponentType<UltimaCena>;
  /** o desenho dela na fila de velas */
  icone: ReactElement;
  /** o entalhe da porta */
  selo: 'sol' | 'nascente' | 'leme' | 'grade' | 'estrela' | 'louro' | 'frasco' | 'cordas' | 'rio';
}

export const casas: Record<string, Casa> = { igreja, taverna, 'cria-trilhas': criaTrilhas, quartel, biblioteca, palacio, misturas, torre, 'rio-fluente': rioFluente };
