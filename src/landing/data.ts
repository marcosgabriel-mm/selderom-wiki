import personagensJson from '../../content/personagens.json';
import antagonistasJson from '../../content/antagonistas.json';
import progressoJson from '../../content/progresso.json';

export type FxId =
  | 'arrows'
  | 'water'
  | 'shadows'
  | 'embers'
  | 'spectral'
  | 'spirits'
  | 'wind'
  | 'gold'
  | 'hellsmoke'
  | 'demonflame'
  | 'gears';

export interface Personagem {
  id: string;
  nome: string;
  nota: string;
  imagem: string;
  cor: string;
  corAcento: string;
  efeito: FxId;
  status: 'ativo' | 'ausente' | 'morto';
  info: Record<string, string>;
  descricao: string;
  frase: string;
  fraseSessao: number | null;
  primeiraSessao: number;
  ultimaSessao?: number;
  /** rótulo de status próprio (ex.: "Ainda dorme") */
  rotulo?: string;
  /** 'multiply' para imagens de fundo branco (o branco some na cor do personagem) */
  mesclar?: 'multiply';
  /** retrato com fundo transparente (public/recortes/...), tem prioridade sobre `imagem` */
  recorte?: string;
  /** aumenta o recorte dentro do arco (figuras deitadas, em paisagem, ficam pequenas) */
  escala?: number;
  /** esfuma as bordas do recorte (para imagens cortadas no topo, embaixo ou nos lados) */
  esfumar?: boolean;
  /** camadas extras por cima do recorte, cada uma numa profundidade (parallax) */
  camadas?: Camada[];
}

/** uma camada de parallax: posição e largura em % do arco, prof = quanto anda com o mouse (1 = igual à figura) */
export interface Camada {
  src: string;
  x: number;
  y: number;
  largura: number;
  prof: number;
  /** rotação em graus */
  giro?: number;
  /** deslocamento ao longo do trecho de scroll do jogador, em vw e vh */
  voo?: [number, number];
  /** desfoque em px (camada mais perto da câmera) */
  desfoque?: number;
  /** esfuma as bordas da camada (imagem cortada na borda) */
  esfumar?: boolean;
}

export interface Filha {
  id: string;
  nome: string;
  nota: string;
  revelado: boolean;
  morto: boolean;
  imagem: string;
  epigrafe: string;
  /** retrato com fundo transparente (public/recortes/filhas/...), tem prioridade sobre `imagem` */
  recorte?: string;
  /** camada que pulsa por cima do recorte (ex.: os olhos da Resonance) */
  brilho?: string;
}

export const personagens = personagensJson.personagens as unknown as Personagem[];
export const antagonistas = antagonistasJson as unknown as {
  titulo: string;
  subtitulo: string;
  filhas: Filha[];
};

export interface Arco {
  id: string;
  nome: string;
  inicio: number;
  fim: number | null;
  resumo: string;
}

/** sessão avulsa entre dois arcos (ex.: a noite de praia entre o II e o III) */
export interface Interludio {
  sessao: number;
  nome: string;
  /** id do arco que vem antes */
  depois: string;
}

export const progresso = progressoJson as unknown as {
  palpite: { porcentagem: number; atualizado: string; resumo: string; motivos: string[] };
  arcos: Arco[];
  interludios?: Interludio[];
};
