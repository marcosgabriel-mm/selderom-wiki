import MiniSearch from 'minisearch';
import type { CanvasData, NoteBody, NoteMeta, SearchDoc, SiteIndex, TreeNode } from './content-types';
import { loadGraph } from '../graph/layout';

export { loadGraph };

/** Erro de "não encontrado" (404) para notas/canvas inexistentes. */
export class NotFoundError extends Error {
  readonly notFound = true as const;
  constructor(what: string) {
    super(`não encontrado: ${what}`);
    this.name = 'NotFoundError';
  }
}

async function getJson<T>(url: string, what: string): Promise<T> {
  const r = await fetch(url);
  const ct = r.headers.get('content-type') ?? '';
  // o fallback de SPA do Vite devolve HTML com 200 para caminhos inexistentes
  if (r.status === 404 || ct.includes('text/html')) throw new NotFoundError(what);
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
  return (await r.json()) as T;
}

function cached<A extends unknown[], T>(fn: (...a: A) => Promise<T>, key: (...a: A) => string = (...a) => String(a[0])) {
  const map = new Map<string, Promise<T>>();
  return (...a: A): Promise<T> => {
    const k = key(...a);
    let p = map.get(k);
    if (!p) {
      p = fn(...a);
      p.catch(() => map.delete(k)); // não guarda falhas (permite retry)
      map.set(k, p);
    }
    return p;
  };
}

export interface VaultIndex extends SiteIndex {
  metaById: Map<string, NoteMeta>;
}

let indexP: Promise<VaultIndex> | null = null;
export function getIndex(): Promise<VaultIndex> {
  indexP ??= getJson<SiteIndex>('/data/index.json', 'index').then((i) => ({
    ...i,
    metaById: new Map(i.notes.map((n) => [n.id, n])),
  }));
  indexP.catch(() => (indexP = null));
  return indexP;
}

export const getNote = cached((id: string) => getJson<NoteBody>(`/data/notes/${id}.json`, id));
export const getCanvas = cached((id: string) => getJson<CanvasData>(`/data/canvas/${id}.json`, id));

let searchP: Promise<SearchDoc[]> | null = null;
export function getSearch(): Promise<SearchDoc[]> {
  searchP ??= getJson<SearchDoc[]>('/data/search.json', 'search');
  searchP.catch(() => (searchP = null));
  return searchP;
}

/** remove acentos e põe em minúsculas, sem mudar o comprimento da string (para snippets) */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export interface SearchIndex {
  mini: MiniSearch<SearchDoc>;
  docs: Map<string, SearchDoc>;
}
let miniP: Promise<SearchIndex> | null = null;
export function getSearchIndex(): Promise<SearchIndex> {
  miniP ??= getSearch().then((docs) => {
    const mini = new MiniSearch<SearchDoc>({
      fields: ['title', 'aliases', 'tags', 'text'],
      storeFields: ['title', 'folder'],
      processTerm: (t) => fold(t),
      searchOptions: {
        boost: { title: 3, aliases: 2 },
        prefix: true,
        fuzzy: 0.2,
        processTerm: (t) => fold(t),
      },
    });
    mini.addAll(docs);
    return { mini, docs: new Map(docs.map((d) => [d.id, d])) };
  });
  miniP.catch(() => (miniP = null));
  return miniP;
}

/** filhos diretos de uma pasta da árvore, pelo path ("" = raiz) */
export function childrenOf(tree: TreeNode[], path: string): TreeNode[] {
  if (!path) return tree;
  const walk = (nodes: TreeNode[]): TreeNode[] | null => {
    for (const n of nodes) {
      if (n.type === 'folder') {
        if (n.path === path) return n.children ?? [];
        const r = walk(n.children ?? []);
        if (r) return r;
      }
    }
    return null;
  };
  return walk(tree) ?? [];
}

/** quantidade de notas/canvas dentro de uma pasta (recursivo) */
export function countNotes(node: TreeNode): number {
  if (node.type !== 'folder') return 1;
  return (node.children ?? []).reduce((a, c) => a + countNotes(c), 0);
}

/** pasta-pai (path de pastas) de uma nota, percorrendo a árvore */
export function ancestorsOf(tree: TreeNode[], id: string): string[] {
  const trail: string[] = [];
  const walk = (nodes: TreeNode[]): boolean => {
    for (const n of nodes) {
      if (n.type !== 'folder') {
        if (n.id === id) return true;
      } else {
        trail.push(n.path);
        if (walk(n.children ?? [])) return true;
        trail.pop();
      }
    }
    return false;
  };
  walk(tree);
  return trail;
}
