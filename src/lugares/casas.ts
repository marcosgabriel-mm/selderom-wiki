import type { ComponentType, ReactElement } from 'react';
import type { FimLugar } from './dados';
import { igreja } from './igreja';
import type { Chama } from './palco/Brilhos';
import type { Clima } from './palco/estado';
import type { Sala } from './palco/sala';
import { taverna } from './taverna';

/** O pilar da roda: a forma dele e de que pedaço das pinturas sai a textura. */
export interface Coluna {
  /** de que pintura sai */
  parede: number;
  /** [raio ou meia largura, altura], de baixo para cima */
  perfil: [number, number][];
  /** poste de madeira em vez de coluna redonda */
  quadrada?: boolean;
  /** cada altura tem o seu pedaço: [altura de, até, y da pintura de, até, x do meio, meia largura], de baixo para cima */
  trechos: [number, number, number, number, number, number][];
  /** o que se vê entre os dois pilares de cada quina: um retângulo da pintura (de 0 a 1, y para cima), a que distância e com quantos graus */
  nicho: { parede: number; de: [number, number]; ate: [number, number]; raio: number; graus: number };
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
  /** até onde vai a mão com o lampião antes de esbarrar em quem está de pé */
  livre: (c: Clima) => number;
  /** o que só existe neste lugar: gente, objetos, o que se mexe na última cena */
  Dentro: ComponentType<{ base: string; paredes: Sala[]; baixo: boolean }>;
  /** o texto e o gesto da última cena */
  Fim: ComponentType<UltimaCena>;
  /** o desenho dela na fila de velas */
  icone: ReactElement;
  /** o entalhe da porta */
  selo: 'sol' | 'nascente';
}

export const casas: Record<string, Casa> = { igreja, taverna };
