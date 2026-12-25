import artesJson from '../../content/artes.json';

/** [largura, deslocamento do meio, topo] */
type Lugar = [number, number, number];
export interface CamadaQuadro {
  arq: string;
  /** quanto anda com o mouse, em % da largura */
  prof: number;
  /** sem lugar, cobre o quadro inteiro */
  alto?: Lugar;
  largo?: Lugar;
}
export interface QuadroArte {
  id: string;
  arco?: string;
  rotulo: string;
  titulo: string;
  sessao: number;
  texto: string;
  /** para quem não vê a imagem */
  descricao: string;
  com: string[];
  porta?: { para: string; texto: string };
  camadas: CamadaQuadro[];
}
export const quadros = artesJson.quadros as unknown as QuadroArte[];
export const quadroDe = (id: string) => quadros.find((q) => q.id === id)!;
