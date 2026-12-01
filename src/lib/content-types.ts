/**
 * Contrato entre o pipeline (scripts/build-content.ts) e o site.
 * Tudo em public/data/ é gerado; nunca editar à mão.
 */

export type NoteId = string; // slug estável do caminho: "personagens/arautos-do-desconhecido/sonata"

export interface MediaRef {
  /** URL pública otimizada (webp), ex.: "/media/sonata-3f2a.webp" */
  src: string;
  /** miniatura (~480px) */
  thumb: string;
  w: number;
  h: number;
  /** nome original no vault, ex.: "Sonata.png" */
  name: string;
  /** true se a imagem tem fundo transparente de verdade (vira recorte na landing) */
  alpha?: boolean;
}

export interface AudioRef {
  src: string; // "/media/audio/auri-1a2b.mp3"
  name: string;
}

export interface NoteMeta {
  id: NoteId;
  /** caminho relativo no vault, ex.: "Personagens/Arautos do Desconhecido/Sonata.md" */
  path: string;
  title: string;
  /** pasta de primeiro nível: "Personagens", "Historia", "Resumos", ... */
  folder: string;
  kind: 'note' | 'canvas';
  tipo?: string;
  status?: string; // confirmado | teoria
  situacao?: 'vivo' | 'morto' | 'desconhecido';
  afiliacao: string[];
  aliases: string[];
  tags: string[];
  /** frontmatter `sessao` */
  sessao?: number;
  /** número da sessão se a nota é um resumo de sessão */
  sessionNumber?: number;
  /** primeira sessão em que a nota aparece (para o anti-spoiler); null = sempre visível */
  firstSession: number | null;
  /** maior sessão citada no corpo */
  lastSession: number | null;
  excerpt: string;
  words: number;
  links: NoteId[];
  backlinks: NoteId[];
  /** grupo visual do grafo: personagem | jogador | local | deus | entidade | item | sistema | resumo | teoria | lore | outro */
  group: string;
  cover?: MediaRef;
  updated?: string;
}

export interface Heading {
  level: number;
  text: string;
  slug: string;
}

export interface NoteBody {
  id: NoteId;
  /**
   * HTML já renderizado. Convenções:
   * - wikilink resolvido: <a class="wl" data-note="{id}" href="/wiki/{id}#{slug}">texto</a>
   * - wikilink sem alvo: <span class="wl wl-missing">texto</span>
   * - blocos (p, li, tr, blockquote, details) que citam sessões recebem data-s="{maior sessão citada}"
   * - callout: <div class="callout" data-callout="note"> ou <details class="callout" ...> se recolhível
   * - tag: <span class="tag" data-tag="teoria">#teoria</span>
   * - imagem: <img class="embed" src loading="lazy" width height alt>
   * - áudio: <audio class="embed" controls preload="none" src>
   */
  html: string;
  headings: Heading[];
  /** texto puro (para IA e busca), sem frontmatter */
  text: string;
}

export interface TreeNode {
  name: string;
  /** "Personagens/Serentia" para pastas; id da nota para arquivos */
  path: string;
  type: 'folder' | 'note' | 'canvas';
  id?: NoteId;
  children?: TreeNode[];
}

export interface SiteIndex {
  generatedAt: string;
  noteCount: number;
  maxSession: number;
  notes: NoteMeta[];
  tree: TreeNode[];
  /** nome original da mídia -> ref (para as seções da landing e do mapa) */
  media: Record<string, MediaRef>;
  audio: Record<string, AudioRef>;
}

export interface GraphData {
  nodes: { id: NoteId; title: string; group: string; firstSession: number | null; degree: number }[];
  links: { source: NoteId; target: NoteId; firstSession: number | null }[];
}

export interface SearchDoc {
  id: NoteId;
  title: string;
  aliases: string;
  tags: string;
  folder: string;
  text: string; // texto puro truncado (~4000 chars)
}

/** Canvas do Obsidian já resolvido */
export interface CanvasData {
  id: NoteId;
  nodes: {
    id: string;
    type: 'text' | 'file' | 'group' | 'link';
    x: number;
    y: number;
    width: number;
    height: number;
    color?: string;
    label?: string;
    /** text: HTML renderizado; file: id da nota ou mídia */
    html?: string;
    note?: NoteId;
    media?: MediaRef;
    url?: string;
  }[];
  edges: {
    id: string;
    fromNode: string;
    toNode: string;
    fromSide?: string;
    toSide?: string;
    label?: string;
    color?: string;
  }[];
}
