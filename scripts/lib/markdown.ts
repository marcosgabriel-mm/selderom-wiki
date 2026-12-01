/** Markdown (Obsidian) -> HTML: wikilinks, embeds, tags, callouts, dataview, sessões, headings. */
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { renderDataview } from './dataview';
import { capitalize } from './html';
import { headingSlug } from './slug';
import { AUDIO_EXT, IMAGE_EXT, baseName, type NoteRecord, type Resolver } from './vault';
import type { AudioRef, Heading, MediaRef, NoteId } from '../../src/lib/content-types';

// ---------------------------------------------------------------- tipos

export interface RenderEnv {
  selfId: NoteId;
  resolver: Resolver;
  records: NoteRecord[];
  recordById: Map<NoteId, NoteRecord>;
  /** nome original em minúsculas -> ref */
  media: Map<string, MediaRef>;
  audio: Map<string, AudioRef>;
  sessionByNote: Map<NoteId, number>;
}

/** Resultado acumulado de uma renderização (um documento ou um canvas inteiro). */
export interface RenderState {
  links: Set<NoteId>;
  missing: string[];
  cover?: MediaRef;
  maxSession: number;
  headings: Heading[];
  text: string;
  excerpt: string;
}

export function newState(): RenderState {
  return { links: new Set(), missing: [], maxSession: 0, headings: [], text: '', excerpt: '' };
}

interface MdNode {
  type: string;
  value?: string;
  lang?: string | null;
  children?: MdNode[];
  data?: { hName?: string; hProperties?: Record<string, unknown> };
}
interface HNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HNode[];
}

// ---------------------------------------------------------------- pré-processamento

/** Remove %%comentários%% e converte ` ^bloco` no fim de linha em âncora, fora de blocos de código. */
export function preprocess(src: string): string {
  const chunks: { code: boolean; text: string }[] = [];
  let fence: { ch: string; len: number } | null = null;
  let buf: string[] = [];
  const flush = (code: boolean) => {
    if (buf.length) chunks.push({ code, text: buf.join('\n') });
    buf = [];
  };
  for (const line of src.split('\n')) {
    const m = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (!fence && m) {
      flush(false);
      fence = { ch: m[1][0], len: m[1].length };
      buf.push(line);
    } else if (fence) {
      buf.push(line);
      if (m && m[1][0] === fence.ch && m[1].length >= fence.len && /^\s*[`~]+\s*$/.test(line)) {
        flush(true);
        fence = null;
      }
    } else buf.push(line);
  }
  flush(Boolean(fence));

  return chunks
    .map(({ code, text }) => {
      if (code) return text;
      return text
        .replace(/%%[\s\S]*?%%/g, '')
        .split('\n')
        .map((line) => {
          if (line.trimStart().startsWith('|')) return line;
          const m = /^(.*\S)[ \t]+\^([A-Za-z0-9-]+)[ \t]*$/.exec(line);
          if (m) return `${m[1]} <span class="block-id" id="^${m[2]}"></span>`;
          const alone = /^\^([A-Za-z0-9-]+)[ \t]*$/.exec(line);
          return alone ? `<span class="block-id" id="^${alone[1]}"></span>` : line;
        })
        .join('\n');
    })
    .join('\n');
}

// ---------------------------------------------------------------- remark (mdast)

const HEX_COLOR = /^(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const INLINE_RE =
  /(!?)\[\[([^[\]]+?)\]\]|==(?=\S)([^=\n]*?\S)==|(?<![\p{L}\p{N}_&/#])#([\p{L}\p{N}_][\p{L}\p{N}_/-]*)/gu;
const SKIP_TYPES = new Set(['link', 'linkReference', 'inlineCode', 'code', 'html', 'math', 'inlineMath', 'definition']);

function el(tag: string, props: Record<string, unknown>, children: MdNode[] = [], type = 'obsidian'): MdNode {
  return { type, data: { hName: tag, hProperties: props }, children };
}
const text = (value: string): MdNode => ({ type: 'text', value });

function splitTarget(raw: string): { target: string; frag: string; alias: string | null } {
  const pipe = raw.indexOf('|');
  const head = (pipe === -1 ? raw : raw.slice(0, pipe)).replace(/\\+$/, '');
  const alias = pipe === -1 ? null : raw.slice(pipe + 1).trim();
  const hash = head.indexOf('#');
  const target = (hash === -1 ? head : head.slice(0, hash)).trim();
  const fragRaw = hash === -1 ? '' : head.slice(hash + 1);
  const frag = fragRaw.split('#').pop()!.trim();
  return { target, frag, alias };
}

class Transformer {
  constructor(
    private env: RenderEnv,
    private state: RenderState,
  ) {}

  run(tree: MdNode): void {
    this.callouts(tree);
    this.walk(tree);
  }

  // --- callouts
  private callouts(node: MdNode): void {
    if (!node.children) return;
    node.children.forEach((c) => this.callouts(c));
    node.children = node.children.map((c) => (c.type === 'blockquote' ? this.toCallout(c) : c));
  }

  private toCallout(bq: MdNode): MdNode {
    const kids = bq.children ?? [];
    const first = kids[0];
    const lead = first?.type === 'paragraph' ? first.children?.[0] : undefined;
    const m = lead?.type === 'text' ? /^\[!([\w-]+)\]([+-])?[ \t]*/.exec(lead.value ?? '') : null;
    if (!first || !lead || !m) return bq;

    const type = m[1].toLowerCase();
    const inlines = [...(first.children ?? [])];
    inlines[0] = text((lead.value ?? '').slice(m[0].length));

    const title: MdNode[] = [];
    const bodyInline: MdNode[] = [];
    let inBody = false;
    for (const node of inlines) {
      if (inBody) bodyInline.push(node);
      else if (node.type === 'text' && node.value?.includes('\n')) {
        const nl = node.value.indexOf('\n');
        title.push(text(node.value.slice(0, nl)));
        bodyInline.push(text(node.value.slice(nl + 1)));
        inBody = true;
      } else if (node.type === 'break') inBody = true;
      else title.push(node);
    }
    const titleNodes = title.filter((n) => n.type !== 'text' || n.value);
    if (!titleNodes.length) titleNodes.push(text(capitalize(type)));

    const body: MdNode[] = [];
    if (bodyInline.some((n) => n.type !== 'text' || n.value?.trim())) body.push({ type: 'paragraph', children: bodyInline });
    body.push(...kids.slice(1));

    const fold = m[2];
    const bodyEl = el('div', { className: ['callout-body'] }, body);
    if (fold) {
      return el('details', { className: ['callout'], dataCallout: type, open: fold === '+' }, [
        el('summary', { className: ['callout-title'] }, titleNodes),
        bodyEl,
      ]);
    }
    return el('div', { className: ['callout'], dataCallout: type }, [
      el('div', { className: ['callout-title'] }, titleNodes),
      bodyEl,
    ]);
  }

  // --- inline
  private walk(node: MdNode): void {
    if (!node.children) return;
    const out: MdNode[] = [];
    for (const child of node.children) {
      if (child.type === 'code' && child.lang === 'dataview') {
        out.push({ type: 'html', value: renderDataview(child.value ?? '', this.env.records) });
      } else if (child.type === 'text') {
        out.push(...this.inline(child.value ?? ''));
      } else {
        if (!SKIP_TYPES.has(child.type)) this.walk(child);
        out.push(child);
      }
    }
    node.children = out;
  }

  private inline(value: string, allowHighlight = true): MdNode[] {
    const out: MdNode[] = [];
    let last = 0;
    for (const m of value.matchAll(INLINE_RE)) {
      const index = m.index!;
      if (m[2] !== undefined) {
        if (index > last) out.push(text(value.slice(last, index)));
        out.push(m[1] ? this.embed(m[2]) : this.wikilink(m[2]));
      } else if (m[3] !== undefined) {
        if (!allowHighlight) continue;
        if (index > last) out.push(text(value.slice(last, index)));
        out.push(el('mark', {}, this.inline(m[3], false)));
      } else {
        const tag = m[4];
        if (HEX_COLOR.test(tag) || !/\p{L}/u.test(tag)) continue;
        if (index > last) out.push(text(value.slice(last, index)));
        out.push(el('span', { className: ['tag'], dataTag: tag }, [text(`#${tag}`)]));
      }
      last = index + m[0].length;
    }
    if (last < value.length) out.push(text(value.slice(last)));
    return out;
  }

  private missing(label: string, shown: string): MdNode {
    this.state.missing.push(label);
    return el('span', { className: ['wl', 'wl-missing'] }, [text(shown)]);
  }

  private noteHref(id: NoteId, frag: string): string {
    if (!frag) return `/wiki/${id}`;
    return `/wiki/${id}#${frag.startsWith('^') ? frag : headingSlug(frag)}`;
  }

  private wikilink(raw: string): MdNode {
    const { target, frag, alias } = splitTarget(raw);
    const shown = alias || (target ? `${target.replace(/\.md$/i, '')}${frag && !frag.startsWith('^') ? ` > ${frag}` : ''}` : frag);
    const id = target ? this.env.resolver.resolve(target) : this.env.selfId;
    if (!id) {
      const key = baseNameLower(target);
      const file = this.env.media.get(key) ?? this.env.audio.get(key);
      if (file) return el('a', { className: ['wl', 'wl-media'], href: 'src' in file ? file.src : '' }, [text(shown)]);
      return this.missing(target, shown || target);
    }
    if (id !== this.env.selfId) this.state.links.add(id);
    return el('a', { className: ['wl'], dataNote: id, href: this.noteHref(id, frag) }, [text(shown)]);
  }

  private embed(raw: string): MdNode {
    const { target, frag, alias } = splitTarget(raw);
    const ext = /\.[A-Za-z0-9]+$/.exec(target)?.[0].toLowerCase() ?? '';
    const key = baseNameLower(target);

    if (IMAGE_EXT.has(ext)) {
      const ref = this.env.media.get(key);
      if (!ref) return this.missing(target, target);
      this.state.cover ??= ref;
      const props: Record<string, unknown> = { className: ['embed'], src: ref.src, loading: 'lazy' };
      let width = ref.w;
      let height = ref.h;
      const dims = alias ? /^(\d+)(?:x(\d+))?$/.exec(alias) : null;
      if (dims) {
        width = Number(dims[1]);
        height = dims[2] ? Number(dims[2]) : Math.round((ref.h * width) / ref.w);
      }
      Object.assign(props, { width, height, alt: alias && !dims ? alias : baseName(target) });
      return el('img', props);
    }
    if (AUDIO_EXT.has(ext)) {
      const ref = this.env.audio.get(key);
      if (!ref) return this.missing(target, target);
      return el('audio', { className: ['embed'], controls: true, preload: 'none', src: ref.src });
    }

    const id = target ? this.env.resolver.resolve(target) : this.env.selfId;
    if (!id) return this.missing(target, target || raw);
    if (id !== this.env.selfId) this.state.links.add(id);
    const title = this.env.recordById.get(id)?.title ?? target;
    return el('a', { className: ['wl', 'wl-embed'], dataNote: id, href: this.noteHref(id, frag) }, [text(alias || title)]);
  }
}

function baseNameLower(target: string): string {
  return target.split('/').pop()!.toLowerCase();
}

// ---------------------------------------------------------------- rehype (hast)

function classes(node: HNode): string[] {
  const c = node.properties?.className;
  return Array.isArray(c) ? (c as string[]) : [];
}

function plainText(node: HNode): string {
  if (node.type === 'text') return node.value ?? '';
  return (node.children ?? []).map(plainText).join('');
}

const BLOCK_TAGS = new Set([
  'p', 'li', 'tr', 'div', 'blockquote', 'ul', 'ol', 'table', 'details', 'summary',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'pre', 'hr', 'section',
]);

function flatText(node: HNode, out: string[]): void {
  if (node.type === 'text') out.push(node.value ?? '');
  else if (node.type === 'element') {
    const tag = node.tagName ?? '';
    if (tag === 'br') out.push('\n');
    const block = BLOCK_TAGS.has(tag);
    if (block) out.push('\n');
    for (const c of node.children ?? []) flatText(c, out);
    if (block) out.push('\n');
    else if (tag === 'td' || tag === 'th') out.push(' ');
  } else for (const c of node.children ?? []) flatText(c, out);
}

export function toPlainText(node: HNode): string {
  const out: string[] = [];
  flatText(node, out);
  return out.join('').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const EXCERPT_SKIP = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'details', 'table', 'pre', 'hr']);

function buildExcerpt(root: HNode): string {
  const parts: string[] = [];
  let len = 0;
  for (const node of root.children ?? []) {
    if (len >= 200) break;
    if (node.type !== 'element' || !node.tagName) continue;
    if (EXCERPT_SKIP.has(node.tagName) || classes(node).includes('callout')) continue;
    if (!['p', 'ul', 'ol'].includes(node.tagName)) continue;
    const t = toPlainText(node).replace(/\s+/g, ' ');
    if (!t || /^Registro de \d/.test(t)) continue;
    parts.push(t);
    len += t.length + 1;
  }
  const full = parts.join(' ');
  if (full.length <= 200) return full;
  const cut = full.slice(0, 200);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 120)).trimEnd()}…`;
}

const CITING_TAGS = new Set(['p', 'li', 'tr', 'blockquote', 'details']);
const SESSION_TEXT = [/\bS(\d{2,3})\b/g, /Sessão (\d+)/g];

function annotateSessions(node: HNode, env: RenderEnv): number {
  if (node.type === 'text') {
    let max = 0;
    for (const re of SESSION_TEXT) for (const m of (node.value ?? '').matchAll(re)) max = Math.max(max, Number(m[1]));
    return max;
  }
  let max = 0;
  const linked = node.type === 'element' && node.tagName === 'a' ? node.properties?.dataNote : undefined;
  if (typeof linked === 'string') max = env.sessionByNote.get(linked) ?? 0;
  for (const c of node.children ?? []) max = Math.max(max, annotateSessions(c, env));
  if (node.type === 'element' && max > 0) {
    const isCallout = node.tagName === 'div' && classes(node).includes('callout');
    if (CITING_TAGS.has(node.tagName ?? '') || isCallout) node.properties = { ...node.properties, dataS: String(max) };
  }
  return max;
}

function assignHeadingIds(root: HNode, state: RenderState): void {
  const seen = new Map<string, number>();
  const visit = (node: HNode): void => {
    if (node.type === 'element' && /^h[1-6]$/.test(node.tagName ?? '')) {
      const label = plainText(node).trim();
      const base = headingSlug(label);
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      const slug = n ? `${base}-${n}` : base;
      node.properties = { ...node.properties, id: slug };
      state.headings.push({ level: Number(node.tagName![1]), text: label, slug });
    }
    node.children?.forEach(visit);
  };
  visit(root);
}

// ---------------------------------------------------------------- API

/** Renderiza markdown para HTML e acumula links/sessões/headings/texto em `state`. */
export async function renderMarkdown(source: string, env: RenderEnv, state: RenderState): Promise<string> {
  const remarkObsidian = () => (tree: unknown) => new Transformer(env, state).run(tree as MdNode);
  const rehypeAnalyze = () => (tree: unknown) => {
    const root = tree as HNode;
    assignHeadingIds(root, state);
    state.maxSession = Math.max(state.maxSession, annotateSessions(root, env));
    state.text = toPlainText(root);
    state.excerpt = buildExcerpt(root);
  };

  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkObsidian)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeAnalyze)
    .use(rehypeKatex)
    .use(rehypeStringify)
    .process(preprocess(source));
  return String(file);
}

