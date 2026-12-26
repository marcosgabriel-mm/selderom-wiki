import mapaJson from '../../../content/mapa.json';

interface Pino {
  id: string;
  nome: string;
  x: number;
  y: number;
  /** a sala dele, quando já dá para entrar */
  lugar?: string;
}
const mapas = (mapaJson as unknown as { mapas: { id: string; pinos: Pino[] }[] }).mapas;
/** As casas de Lys em que se entra, no lugar delas no mapa da mesa. */
export const PINOS = mapas.find((m) => m.id === 'serentia')!.pinos.filter((p) => p.lugar);
