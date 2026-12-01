import MiniSearch from 'minisearch';
import type { CanvasData, NoteBody, NoteMeta, SearchDoc, SiteIndex, TreeNode } from '../lib/content-types';
import { allowed, useSpoiler } from '../lib/spoiler';
import type { ToolCall, ToolDef } from './types';

/* ------------------------------------------------------------------ definições */

export const TOOL_DEFS: ToolDef[] = [
  {
    name: 'buscar_notas',
    description:
      'Busca por texto nas notas do vault (título, apelidos, tags e conteúdo). Devolve as notas mais relevantes com id, título, pasta e um trecho. Use ids retornados em ler_nota.',
    parameters: {
      type: 'object',
      properties: {
        consulta: { type: 'string', description: 'Termos de busca, ex.: "Sonata" ou "morte do Kael".' },
        limite: { type: 'number', description: 'Máximo de resultados (padrão 8, máximo 20).' },
      },
      required: ['consulta'],
    },
  },
  {
    name: 'ler_nota',
    description:
      'Lê o conteúdo de uma nota pelo id (ex.: "personagens/arautos-do-desconhecido/sonata"): metadados, texto e as notas que ela cita. Respeita o corte de spoiler do leitor.',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Id da nota, como retornado por buscar_notas.' } },
      required: ['id'],
    },
  },
  {
    name: 'backlinks',
    description: 'Lista as notas que citam a nota indicada (útil para ver onde um personagem ou conceito aparece).',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Id da nota.' } },
      required: ['id'],
    },
  },
  {
    name: 'listar_pasta',
    description:
      'Lista o conteúdo de uma pasta do vault. Use "" (vazio) para ver as pastas de primeiro nível; ex.: "Personagens", "Resumos", "Personagens/Serentia".',
    parameters: {
      type: 'object',
      properties: { caminho: { type: 'string', description: 'Caminho da pasta; vazio = raiz.' } },
      required: ['caminho'],
    },
  },
];

/* ------------------------------------------------------------------ utilidades */

/** minúsculas sem acento, preservando o comprimento (para mapear posições no texto original). */
export function fold(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const n = c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    out += n.length === 1 ? n : c.toLowerCase().length === 1 ? c.toLowerCase() : c;
  }
  return out;
}

const MAX_NOTE_CHARS = 12000;

function snippet(text: string, terms: string[], width = 220): string {
  const folded = fold(text);
  let at = -1;
  for (const t of terms) {
    const i = folded.indexOf(fold(t));
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  const start = Math.max(0, at < 0 ? 0 : at - 60);
  const s = text.slice(start, start + width).replace(/\s+/g, ' ').trim();
  return `${start > 0 ? '…' : ''}${s}${start + width < text.length ? '…' : ''}`;
}

const BLOCKS = new Set([
  'P', 'LI', 'TR', 'BLOCKQUOTE', 'DIV', 'DETAILS', 'SUMMARY', 'UL', 'OL', 'TABLE', 'PRE', 'SECTION',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR', 'BR',
]);

/** Converte o HTML (já podado) em texto simples com estrutura mínima. */
function htmlToText(root: Element, blockedLink: (id: string) => boolean): string {
  const out: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      out.push((node.textContent ?? '').replace(/\s+/g, ' '));
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const tag = el.tagName;
    if (tag === 'IMG' || tag === 'AUDIO' || tag === 'SCRIPT' || tag === 'STYLE') return;
    if (tag === 'A' && el.classList.contains('wl')) {
      const id = el.getAttribute('data-note');
      out.push(id && blockedLink(id) ? '[nota bloqueada por spoiler]' : (el.textContent ?? ''));
      return;
    }
    const block = BLOCKS.has(tag);
    if (block) out.push('\n');
    if (/^H[1-6]$/.test(tag)) out.push('#'.repeat(Number(tag[1])) + ' ');
    else if (tag === 'LI') out.push('- ');
    else if (tag === 'TD' || tag === 'TH') out.push(' | ');
    for (const c of Array.from(el.childNodes)) walk(c);
    if (block) out.push('\n');
  };
  walk(root);
  return out
    .join('')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/* ------------------------------------------------------------------ toolkit */

export interface ToolkitDeps {
  fetchJson: <T>(url: string) => Promise<T>;
  getCutoff: () => number | null;
  parseHtml: (html: string) => Document;
}

export interface Toolkit {
  loadIndex(): Promise<SiteIndex>;
  getCutoff(): number | null;
  noteMeta(id: string): NoteMeta | undefined;
  isAllowed(id: string): boolean;
  /** id exato, ou "/wiki/x", "x.md", ou título/apelido único -> id canônico */
  resolveNoteId(raw: string): string | null;
  execute(name: string, args: Record<string, unknown>): Promise<string>;
  describeCall(call: ToolCall, done: boolean): string;
}

export function createToolkit(deps: ToolkitDeps): Toolkit {
  let indexP: Promise<SiteIndex> | null = null;
  let searchP: Promise<{ mini: MiniSearch<SearchDoc>; docs: Map<string, SearchDoc> }> | null = null;
  let byId = new Map<string, NoteMeta>();
  let byName = new Map<string, string[]>();

  const loadIndex = () => {
    indexP ??= deps.fetchJson<SiteIndex>('/data/index.json').then((idx) => {
      byId = new Map(idx.notes.map((n) => [n.id, n]));
      byName = new Map();
      for (const n of idx.notes) {
        for (const name of [n.title, ...n.aliases]) {
          const k = fold(name).trim();
          if (!k) continue;
          const arr = byName.get(k) ?? [];
          if (!arr.includes(n.id)) arr.push(n.id);
          byName.set(k, arr);
        }
      }
      return idx;
    });
    indexP.catch(() => (indexP = null));
    return indexP;
  };

  const loadSearch = () => {
    searchP ??= deps.fetchJson<SearchDoc[]>('/data/search.json').then((docs) => {
      const mini = new MiniSearch<SearchDoc>({
        fields: ['title', 'aliases', 'tags', 'text'],
        storeFields: ['title', 'folder'],
        processTerm: (t) => fold(t),
        searchOptions: { boost: { title: 3, aliases: 2 }, prefix: true, fuzzy: 0.2, combineWith: 'OR' },
      });
      mini.addAll(docs);
      return { mini, docs: new Map(docs.map((d) => [d.id, d])) };
    });
    searchP.catch(() => (searchP = null));
    return searchP;
  };

  const allowedNote = (id: string) => allowed(byId.get(id)?.firstSession, deps.getCutoff());
  const title = (id: string) => byId.get(id)?.title ?? id;

  const resolveNoteId = (raw: string): string | null => {
    let s = raw.trim().replace(/^\/?wiki\//, '').replace(/^\/+/, '').replace(/\.md$/i, '').replace(/#.*$/, '');
    if (byId.has(s)) return s;
    const low = s.toLowerCase();
    if (byId.has(low)) return low;
    const byTitle = byName.get(fold(s));
    return byTitle && byTitle.length === 1 ? byTitle[0] : null;
  };

  /* ---- ferramentas ---- */

  async function buscarNotas(args: Record<string, unknown>): Promise<string> {
    const q = String(args.consulta ?? '').trim();
    if (!q) return 'Erro: informe uma consulta.';
    const limit = Math.min(20, Math.max(1, Math.floor(Number(args.limite) || 8)));
    await loadIndex();
    const { mini, docs } = await loadSearch();
    const cutoff = deps.getCutoff();
    const terms = q.split(/\s+/).filter(Boolean);
    const hits = mini
      .search(q, { filter: (r) => allowed(byId.get(r.id)?.firstSession, cutoff) })
      .slice(0, limit);
    if (!hits.length) return JSON.stringify({ resultados: [], aviso: 'Nenhuma nota encontrada para essa consulta.' });
    return JSON.stringify({
      resultados: hits.map((h) => {
        const meta = byId.get(h.id);
        const doc = docs.get(h.id);
        // trecho só se a nota inteira cabe no corte (o texto do índice não é podado por bloco)
        const safe = !meta || allowed(meta.lastSession, cutoff);
        return {
          id: h.id,
          titulo: meta?.title ?? (h as { title?: string }).title ?? h.id,
          pasta: meta?.folder ?? (h as { folder?: string }).folder,
          trecho: safe && doc ? snippet(doc.text, terms) : '(use ler_nota para ver o conteúdo liberado)',
        };
      }),
    });
  }

  async function lerNota(args: Record<string, unknown>): Promise<string> {
    await loadIndex();
    const raw = String(args.id ?? '');
    const id = resolveNoteId(raw);
    if (!id) return `Erro: nota "${raw}" não encontrada. Use buscar_notas para achar o id.`;
    const meta = byId.get(id)!;
    const cutoff = deps.getCutoff();
    if (!allowed(meta.firstSession, cutoff)) return 'bloqueada por spoiler';

    const blocked = (nid: string) => byId.has(nid) && !allowedNote(nid);
    let body = '';
    const links = new Map<string, string>();

    if (meta.kind === 'canvas') {
      const cv = await deps.fetchJson<CanvasData>(`/data/canvas/${id}.json`);
      const parts: string[] = [];
      for (const n of cv.nodes) {
        if (n.type === 'text' && n.html) {
          const doc = deps.parseHtml(n.html);
          pruneBlocks(doc, cutoff);
          parts.push(htmlToText(doc.body, blocked));
          collectLinks(doc.body, links);
        } else if (n.label) parts.push(n.label);
        if (n.type === 'file' && n.note && !blocked(n.note)) links.set(n.note, title(n.note));
      }
      body = parts.filter(Boolean).join('\n\n');
    } else {
      const note = await deps.fetchJson<NoteBody>(`/data/notes/${id}.json`);
      const doc = deps.parseHtml(note.html);
      pruneBlocks(doc, cutoff);
      body = htmlToText(doc.body, blocked);
      collectLinks(doc.body, links);
    }

    let truncated = false;
    if (body.length > MAX_NOTE_CHARS) {
      body = body.slice(0, MAX_NOTE_CHARS);
      truncated = true;
    }

    const sess = [
      meta.firstSession != null ? `aparece desde a sessão ${meta.firstSession}` : null,
      meta.lastSession != null ? `citada até a sessão ${cutoff === null ? meta.lastSession : Math.min(meta.lastSession, cutoff)}` : null,
    ].filter(Boolean);
    const head = [
      `# ${meta.title} (id: ${id})`,
      meta.tipo && `tipo: ${meta.tipo}`,
      meta.status && `status: ${meta.status}`,
      meta.situacao && `situação: ${meta.situacao}`,
      meta.afiliacao.length && `afiliação: ${meta.afiliacao.join(', ')}`,
      meta.aliases.length && `apelidos: ${meta.aliases.join(', ')}`,
      sess.length && `sessões: ${sess.join('; ')}`,
    ]
      .filter(Boolean)
      .join('\n');
    const linkList = [...links.entries()]
      .filter(([lid]) => lid !== id && !blocked(lid))
      .map(([lid, t]) => `${lid} | ${t}`)
      .join('\n');
    return `${head}\n\n---\n${body}${truncated ? '\n[…texto truncado]' : ''}\n---\n${linkList ? `Notas citadas (id | título):\n${linkList}` : 'Sem links para outras notas.'}`;
  }

  async function backlinksTool(args: Record<string, unknown>): Promise<string> {
    await loadIndex();
    const raw = String(args.id ?? '');
    const id = resolveNoteId(raw);
    if (!id) return `Erro: nota "${raw}" não encontrada.`;
    if (!allowedNote(id)) return 'bloqueada por spoiler';
    const list = byId
      .get(id)!
      .backlinks.filter(allowedNote)
      .map((b) => ({ id: b, titulo: title(b) }));
    return JSON.stringify({ nota: id, citada_por: list });
  }

  async function listarPasta(args: Record<string, unknown>): Promise<string> {
    const idx = await loadIndex();
    const segs = String(args.caminho ?? '')
      .split('/')
      .map((s) => fold(s).trim())
      .filter(Boolean);
    let level: TreeNode[] = idx.tree;
    for (const seg of segs) {
      const next = level.find((n) => n.type === 'folder' && fold(n.name) === seg);
      if (!next) {
        return `Erro: pasta não encontrada. Pastas disponíveis aqui: ${level
          .filter((n) => n.type === 'folder')
          .map((n) => n.name)
          .join(', ') || '(nenhuma)'}.`;
      }
      level = next.children ?? [];
    }
    const items = level
      .filter((n) => n.type === 'folder' || !n.id || allowedNote(n.id))
      .slice(0, 300)
      .map((n) =>
        n.type === 'folder' ? { tipo: 'pasta', nome: n.name, caminho: n.path } : { tipo: n.type === 'canvas' ? 'canvas' : 'nota', id: n.id, titulo: n.name },
      );
    return JSON.stringify({ caminho: segs.length ? String(args.caminho) : '(raiz)', itens: items });
  }

  const handlers: Record<string, (a: Record<string, unknown>) => Promise<string>> = {
    buscar_notas: buscarNotas,
    ler_nota: lerNota,
    backlinks: backlinksTool,
    listar_pasta: listarPasta,
  };

  return {
    loadIndex,
    getCutoff: deps.getCutoff,
    noteMeta: (id) => byId.get(id),
    isAllowed: allowedNote,
    resolveNoteId,
    async execute(name, args) {
      const h = handlers[name];
      if (!h) return `Erro: ferramenta "${name}" não existe.`;
      return h(args ?? {});
    },
    describeCall(call, done) {
      const a = call.args ?? {};
      const nm = (v: unknown) => {
        const id = resolveNoteId(String(v ?? ''));
        return id ? title(id) : String(v ?? '');
      };
      switch (call.name) {
        case 'buscar_notas':
          return `${done ? 'busquei' : 'buscando'} “${String(a.consulta ?? '')}”${done ? '' : '…'}`;
        case 'ler_nota':
          return `${done ? 'li' : 'lendo'} ${nm(a.id)}${done ? '' : '…'}`;
        case 'backlinks':
          return `${done ? 'vi' : 'vendo'} quem cita ${nm(a.id)}${done ? '' : '…'}`;
        case 'listar_pasta':
          return `${done ? 'listei' : 'listando'} ${String(a.caminho || 'raiz')}${done ? '' : '…'}`;
        default:
          return call.name;
      }
    },
  };
}

function pruneBlocks(doc: Document, cutoff: number | null) {
  if (cutoff === null) return;
  for (const el of Array.from(doc.querySelectorAll('[data-s]'))) {
    const s = Number(el.getAttribute('data-s'));
    if (Number.isFinite(s) && s > cutoff) el.remove();
  }
}

function collectLinks(root: Element, into: Map<string, string>) {
  for (const a of Array.from(root.querySelectorAll('a.wl[data-note]'))) {
    const id = a.getAttribute('data-note');
    if (id && !into.has(id)) into.set(id, a.textContent ?? id);
  }
}

/* ------------------------------------------------------------------ instância do app */

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao carregar ${url} (${res.status})`);
  return res.json() as Promise<T>;
}

export const toolkit = createToolkit({
  fetchJson,
  getCutoff: () => useSpoiler.getState().cutoff,
  parseHtml: (html) => new DOMParser().parseFromString(html, 'text/html'),
});
