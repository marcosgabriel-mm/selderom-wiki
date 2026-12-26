import relicarioJson from '../../content/relicario.json';

export interface Objeto {
  id: string;
  nome: string;
  /** na fila de objetos */
  curto: string;
  /** o corte de spoiler cobre o objeto antes dela */
  sessao: number;
  /** para quem não vê o modelo */
  descricao: string;
  fechado: string;
  /** o botão de encostar */
  chega: string;
  gesto: string;
  aberto: { titulo: string; texto: string; sessao: number; antes?: { titulo: string; texto: string } };
  /** o botão que desfaz */
  fecha: string;
  porta?: { para: string; texto: string; sessao: number };
}
export const objetos = relicarioJson.objetos as Objeto[];
