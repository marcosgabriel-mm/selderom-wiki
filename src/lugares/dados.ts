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
  cenas: CenaLugar[];
  cupula?: { arte: string; centro: [number, number]; titulo: string; texto: string; queima: string; fecho: string };
}

export const lugares = new Map((lugaresJson.lugares as unknown as Lugar[]).map((l) => [l.id, l]));
