import elencoJson from '../../content/elenco.json';
import npcsJson from '../../content/npcs.json';
import { antagonistas, personagens } from '../landing/data';
import { noteIdFromPath } from '../lib/slug';
import { allowed } from '../lib/spoiler';
import { viloes } from './viloes';

export type Situacao = 'ativo' | 'ausente' | 'morto' | 'oculto';

export interface Grupo {
  id: string;
  nome: string;
  texto: string;
  cor?: string;
  acento?: string;
}

interface Membro {
  id: string;
  grupo: string;
  nome: string;
  curto?: string;
  papel: string;
  nota: string;
  imagem: string;
  foco?: string;
  /** imagem de fundo branco: o branco some na parede da carta */
  mesclar?: boolean;
  busto?: string;
  desde: number | null;
  status?: 'ativo' | 'ausente' | 'morto';
  rotulo?: string;
  statusDesde?: number;
}

/** Quem aparece na grade, venha de personagens.json, antagonistas.json ou elenco.json. */
export interface Figurante {
  id: string;
  grupo: string;
  nome: string;
  /** como aparece ao pé de um rosto pequeno; sem ele, o primeiro nome */
  curto?: string;
  papel: string;
  nota: string;
  /** sessão em que aparece; o corte de spoiler esconde antes disso */
  desde: number | null;
  status: Situacao;
  rotulo?: string;
  statusDesde?: number;
  cor?: string;
  acento?: string;
  /** arte nova: busto recortado e a camada solta que entra no hover */
  busto?: string;
  solta?: string;
  /** arte antiga: nome do arquivo no vault e enquadramento */
  imagem?: string;
  foco?: string;
  mesclar?: boolean;
  /** a página conta um segredo desta sessão: antes dela, no corte de spoiler, não há para onde ir */
  paginaDesde?: number;
  fechada?: boolean;
}

/** uma coisa que pertence ao personagem, mostrada de perto na própria arte */
export interface Marca {
  id: string;
  nome: string;
  texto: string;
  sessao: number | null;
  /** centro do detalhe, em % do recorte */
  foco: [number, number];
  zoom: number;
}

/** Página própria (content/fichas/<id>.json). Cor, arte, efeito e ficha curta vêm de personagens.json. */
export interface Ficha {
  id: string;
  epiteto: string;
  nomeGrande: string;
  abertura: string;
  /** altura em vh; x (vw) e y (vh) a partir do lado do retrato e do topo */
  figura: { altura: number; x: number; y: number };
  /** no celular: altura e y em vh; x em vh a partir do meio da tela */
  celular: { altura: number; x: number; y: number };
  /** a arte acaba reta no topo (figura cortada na origem): some aos poucos no celular */
  topoCortado?: boolean;
  /** segunda arte, em pose: ocupa a lente inteira até alguém abrir um detalhe. Sem ela, a lente já abre no primeiro. eixo: onde passa o meio do corpo na imagem (% da largura); é ele que fica no centro */
  pose?: { src: string; altura?: number; eixo?: number };
  tituloMarcas: string;
  marcas: Marca[];
  /** arte clara do vault atrás da fala */
  fundoFrase?: string;
  tituloPassagens: string;
  passagens: { evento: string; nota: string }[];
  tituloLacos: string;
  lacos: { id: string; texto: string; sessao: number | null }[];
}

const arquivos = import.meta.glob<{ default: Ficha }>('../../content/fichas/*.json', { eager: true });
export const fichas = new Map(Object.values(arquivos).map((m) => [m.default.id, m.default]));

/** Página curta de quem não joga (content/npcs.json). O resto vem de elenco.json. */
export interface FichaNpc {
  id: string;
  abertura: string;
  cor?: string;
  acento?: string;
  /** arte nova em corpo inteiro: altura em % da moldura, x em % a partir do meio dela */
  recorte?: { src: string; altura: number; x: number };
  /** a mesma pessoa em paz: espera pequena na beira do retrato e troca de lugar com a primeira no clique */
  outra?: { src: string; altura: number; x: number };
  /** uma coisa da pessoa que existe em 3D: id no relicário e o que o link diz */
  objeto?: { id: string; texto: string };
  encontros: { evento: string; texto: string; com: string[] }[];
}
export const npcs = new Map((npcsJson.npcs as FichaNpc[]).map((n) => [n.id, n]));

const elenco = elencoJson as unknown as { grupos: Grupo[]; membros: Membro[] };
export const grupos = elenco.grupos;

const NOTAS = ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'];
/** sessão em que cada Filha revelada aparece (as outras são "???" de qualquer jeito) */
const FILHA_DESDE: Record<string, number> = { sonata: 7, resonance: 71 };

const jogadores: Figurante[] = personagens.map((p) => ({
  id: p.id,
  grupo: 'mesa',
  nome: p.nome,
  papel: p.info['Raça'] ?? p.info['Papel'] ?? '',
  nota: p.nota,
  desde: p.primeiraSessao,
  status: p.status,
  rotulo: p.rotulo,
  statusDesde: p.ultimaSessao,
  cor: p.cor,
  acento: p.corAcento,
  busto: `/recortes/cartas/${p.id}.webp`,
  solta: p.camadas?.length ? `/recortes/cartas/${p.id}-solta.webp` : undefined,
}));

const filhas: Figurante[] = antagonistas.filhas.map((f, i) => ({
  id: f.id,
  grupo: 'desconhecido',
  nome: f.revelado ? f.nome : '???',
  papel: `A nota ${NOTAS[i]}`,
  nota: f.revelado ? f.nota : '',
  desde: FILHA_DESDE[f.id] ?? null,
  status: !f.revelado ? 'oculto' : f.morto ? 'morto' : 'ativo',
  statusDesde: f.id === 'sonata' ? 18 : undefined,
  busto: `/recortes/cartas/${f.id}.webp`,
  paginaDesde: viloes.get(f.id)?.desde,
}));

const outros: Figurante[] = elenco.membros.map((m) => ({ ...m, status: m.status ?? 'ativo' }));

export const todos: Figurante[] = [...jogadores, ...filhas, ...outros];
/** Elise era Sonata: não ganha carta na grade, mas aparece nos fios de quem a conheceu com esse nome. */
const elise: Figurante = {
  id: 'elise',
  grupo: 'desconhecido',
  nome: 'Elise',
  papel: 'Investigadora',
  nota: 'Personagens/Serentia/Elise.md',
  desde: 1,
  status: 'morto',
  statusDesde: 18,
  busto: '/recortes/cartas/elise.webp',
  paginaDesde: 18,
};
const porId = new Map([...todos, elise].map((f) => [f.id, f]));
export const figurante = (id: string) => porId.get(id) ?? null;

/** Como a pessoa aparece no corte atual: null = ainda não apareceu; a morte só conta depois que aconteceu. */
export function noCorte(f: Figurante, corte: number | null): Figurante | null {
  if (!allowed(f.desde, corte)) return null;
  const fechada = !allowed(f.paginaDesde, corte);
  if (f.status === 'oculto' || allowed(f.statusDesde, corte)) return fechada ? { ...f, fechada } : f;
  return { ...f, status: 'ativo', rotulo: undefined, fechada };
}

export const temPagina = (f: Figurante) => !f.fechada && (fichas.has(f.id) || npcs.has(f.id) || viloes.has(f.id) || f.id === 'elise');

/** "Kael'Tharis" → "Kael", "Rei Vesirion" → "Vesirion"; "Za'drak" é um nome só */
export const nomeCurto = (f: Figurante) => f.curto ?? f.nome.replace(/^(O|A|Dr\.|Rei|Capitã) /, '').split(/ |(?<=\w{3})'/)[0];

/** A letra de quem ainda não tem retrato: a mesma na carta, na página e nos fios. */
export const inicialDe = (f: Figurante) => nomeCurto(f).charAt(0);

/** Página própria, se já existe; senão a nota no wiki; senão nada. */
export function destino(f: Figurante): string | null {
  if (f.fechada) return null;
  if (temPagina(f)) return `/personagens/${f.id === 'elise' ? 'sonata' : f.id}`;
  return f.nota ? `/wiki/${noteIdFromPath(f.nota)}` : null;
}

export const STATUS: Record<Situacao, string> = {
  ativo: '',
  ausente: 'Seguiu outro caminho',
  morto: 'Descansa',
  oculto: '',
};
