import lugaresJson from '../../content/lugares.json';

export interface CenaLugar {
  /** id em content/linha-do-tempo.json: é a sessão dele que o corte de spoiler lê */
  evento: string;
  /** a hora desta cena, quando a do evento é outra */
  quando?: string;
  /** um dos climas da casa (src/lugares/<id>/index.tsx) */
  clima: string;
  titulo: string;
  texto: string;
  /** o que só se soube numa sessão mais tarde */
  depois?: { sessao: number; texto: string };
  com: string[];
  dica?: string;
  /** o que se ouviu, palavra por palavra. Fica escrito no ar da sala, e a luz é que acha */
  falas?: { quem: string; texto: string }[];
}
/** A última cena: a sala vira sozinha para outra parede, e quem visita mexe em alguma coisa. */
export interface FimLugar {
  clima: string;
  /** quando ela conta algo que aconteceu: antes desta sessão a sala acaba na cena anterior */
  sessao?: number;
  /** o nome dela na fila de velas */
  rotulo: string;
  titulo: string;
  texto: string;
  /** a igreja: a palavra do texto que o sol queima */
  queima?: string;
  dica?: string;
  /** a torre: o que se vê quando a porta cede, antes do fecho */
  abre?: string;
  fecho: string;
  /** de quem é o fecho, quando ele é uma frase dita */
  assina?: string;
  /** continuação do fecho, só para quem já passou desta sessão */
  depois?: { sessao: number; texto: string };
  /** o palácio: de quem é o pedestal, a partir da sessão em que se soube. `texto` continua o da cena; `fecho` é o dela, `outro` é o de qualquer outra estátua */
  campea?: { quem: string; sessao: number; texto: string; fecho: string; outro: string };
  /** a história continua em outro lugar: aparece junto com o `depois` */
  segue?: { lugar: string; texto: string };
}
export interface Lugar {
  id: string;
  nome: string;
  onde: string;
  nota: string;
  /** cidade do mapa em que fica o pino */
  mapa: string;
  /** o que diz o link que leva de volta ao mapa; sem ele, "Voltar para a rua" */
  saida?: string;
  abertura: string;
  /** continuação da abertura, só para quem já passou desta sessão */
  aberturaDepois?: { sessao: number; texto: string };
  /** o que há em cada parede: de frente, à direita, atrás e à esquerda */
  paredes: [string, string, string, string];
  cenas: CenaLugar[];
  fim: FimLugar;
}

export const lugares = new Map((lugaresJson.lugares as unknown as Lugar[]).map((l) => [l.id, l]));
