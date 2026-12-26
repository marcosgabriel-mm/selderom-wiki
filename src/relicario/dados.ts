import relicarioJson from '../../content/relicario.json';

export interface Objeto {
  id: string;
  nome: string;
  /** o corte de spoiler cobre o objeto antes dela */
  sessao: number;
  /** para quem não vê o modelo */
  descricao: string;
  fechado: string;
  gesto: string;
  aberto: { titulo: string; texto: string; sessao: number; antes: { titulo: string; texto: string } };
  porta?: { para: string; texto: string; sessao: number };
}
export const objetos = relicarioJson.objetos as Objeto[];
