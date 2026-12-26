import viloesJson from '../../content/viloes.json';

/** papel = antes de saberem quem era; tinta = depois do nome */
export type Lado = 'papel' | 'tinta';

export interface Cara {
  nome: string;
  papel: string;
  texto: string;
  nota: string;
  /** altura em vh (e no celular); rosto = [x, y] do rosto na arte, de 0 a 1 */
  arte: { src: string; alt: string; altura: number; alturaCel: number; rosto: [number, number] };
  /** centro de cada olho que acende quando esta cara toma o quadro */
  olhos?: [number, number][];
  brasas?: boolean;
}

/** Página de vilão (content/viloes.json). Nome, papel, grupo e situação vêm de elenco.json ou antagonistas.json. */
export interface FichaVilao {
  id: string;
  acento: string;
  /** a nota das Filhas que toca na página */
  nota?: number;
  /** a página só existe a partir desta sessão no corte de spoiler; sem isso, vale a sessão em que a pessoa aparece */
  desde?: number;
  /** viveu com dois nomes e dois rostos: o topo é a lâmina */
  duasCaras?: Record<Lado, Cara>;
  arte?: { src: string; brilho?: string; alt: string; altura: number; x: number };
  abertura?: string;
  titulo: string;
  sub: string;
  /** o que vai escrito no alto de cada metade */
  lados?: [string, string];
  linha: { lado: Lado; evento: string; com: string[]; texto: string }[];
  fim: { evento: string; com: string[]; texto: string; morte?: boolean };
  tituloFicou?: string;
  /** objeto: id no relicário (`/relicario/:id`), quando a coisa existe em 3D */
  ficou: { id?: string; nome: string; objeto?: string; sessao: number; texto: string }[];
  eco?: { frase: string; de: string };
  /** a segunda imagem de cada nome, em pé no papel que fecha a página */
  fecho?: { src: string; alt: string }[];
}

export const viloes = new Map((viloesJson.viloes as unknown as FichaVilao[]).map((v) => [v.id, v]));
