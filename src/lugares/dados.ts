import lugaresJson from '../../content/lugares.json';
import type { NomeClima } from './palco/estado';

export interface CenaLugar {
  /** id em content/linha-do-tempo.json: é a sessão dele que o corte de spoiler lê */
  evento: string;
  clima: NomeClima;
  titulo: string;
  texto: string;
  /** o que só se soube numa sessão mais tarde */
  depois?: { sessao: number; texto: string };
  com: string[];
  dica?: string;
}
export interface Lugar {
  id: string;
  nome: string;
  onde: string;
  nota: string;
  /** cidade do mapa em que fica o pino */
  mapa: string;
  abertura: string;
  /** continuação da abertura, só para quem já passou desta sessão */
  aberturaDepois?: { sessao: number; texto: string };
  /** o que há em cada parede: de frente, à direita, atrás e à esquerda */
  paredes: [string, string, string, string];
  cenas: CenaLugar[];
  /** a última cena, no vitral: a chapa que quem visita abre e a palavra que o sol queima */
  cupula?: { titulo: string; texto: string; queima: string; fecho: string };
}

export const lugares = new Map((lugaresJson.lugares as unknown as Lugar[]).map((l) => [l.id, l]));
