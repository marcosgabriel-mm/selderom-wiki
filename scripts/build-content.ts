/**
 * npm run content — vault/ -> public/data/*.json + public/media/*
 * Formatos definidos em src/lib/content-types.ts.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { assarRetratos } from './lib/assar';
import { naturalCompare } from './lib/html';
import { buildMedia } from './lib/media';
import { newState, renderMarkdown, type RenderEnv, type RenderState } from './lib/markdown';
import { noteIdFromPath } from './lib/slug';
import {
  baseName, dateToIso, listFiles, makeRecordIds, normalizeTags, parseFrontmatter, Resolver,
  sessionNumberOf, toStringArray, type NoteRecord,
} from './lib/vault';
import type {
  AudioRef, CanvasData, GraphData, MediaRef, NoteBody, NoteId, NoteMeta, SearchDoc, SiteIndex, TreeNode,
} from '../src/lib/content-types';

const ROOT = process.cwd();
const VAULT = path.join(ROOT, 'vault');
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(PUBLIC, 'data');

// ---------------------------------------------------------------- helpers

async function writeJson(rel: string, value: unknown): Promise<void> {
  const file = path.join(DATA, rel);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(value));
}

function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function groupOf(rec: NoteRecord, tags: string[], tipo: string | undefined): string {
  const [top = '', second = ''] = rec.path.split('/').map(norm);
  const t = norm(tipo ?? '');
  if (tags.includes('jogador')) return 'jogador';
  if (top === 'resumos') return 'resumo';
  if (top === 'sistema') return 'sistema';
  if (top === 'teorias') return 'teoria';
  if ((top === 'historia' && second === 'mapa') || t === 'local') return 'local';
  if ((top === 'historia' && (second === 'heidons' || second === 'heirs')) || t === 'deus' || t === 'entidade') return 'entidade';
  if (top === 'historia') return 'lore';
  if (top === 'personagens') return 'personagem';
  if (top === 'criacoes') return 'lore';
  return 'outro';
}

function buildTree(notes: NoteMeta[]): TreeNode[] {
  const root: TreeNode = { name: '', path: '', type: 'folder', children: [] };
  for (const n of notes) {
    const parts = n.path.split('/');
    let cur = root;
    parts.slice(0, -1).forEach((name, i) => {
      const p = parts.slice(0, i + 1).join('/');
      let next = cur.children!.find((c) => c.type === 'folder' && c.path === p);
      if (!next) cur.children!.push((next = { name, path: p, type: 'folder', children: [] }));
      cur = next;
    });
    cur.children!.push({ name: n.title, path: n.id, type: n.kind, id: n.id });
  }
  const sort = (nodes: TreeNode[]): void => {
    nodes.sort((a, b) => Number(b.type === 'folder') - Number(a.type === 'folder') || naturalCompare(a.name, b.name));
    nodes.forEach((n) => n.children && sort(n.children));
  };
  sort(root.children!);
  return root.children!;
}

// ---------------------------------------------------------------- main

interface Rendered {
  rec: NoteRecord;
  state: RenderState;
  html: string;
  canvas?: CanvasData;
}

async function main(): Promise<void> {
  const t0 = Date.now();
  await fs.access(VAULT).catch(() => {
    throw new Error('./vault não existe — rode `npm run sync` primeiro.');
  });

  await fs.rm(DATA, { recursive: true, force: true });
  await fs.mkdir(DATA, { recursive: true });

  const files = await listFiles(VAULT);
  const mediaResult = await buildMedia(VAULT, files, PUBLIC);
  const retratos = await assarRetratos(ROOT);

  // --- registros
  const contentFiles = files.filter((f) => /\.(md|canvas)$/i.test(f)).sort(naturalCompare);
  const ids = makeRecordIds(contentFiles);
  const records: NoteRecord[] = [];
  for (const rel of contentFiles) {
    const raw = await fs.readFile(path.join(VAULT, rel), 'utf8');
    const isCanvas = rel.toLowerCase().endsWith('.canvas');
    const { fm, body } = isCanvas ? { fm: {}, body: raw } : parseFrontmatter(raw, rel);
    const title = baseName(rel);
    records.push({
      id: ids.get(rel)!,
      path: rel,
      title,
      folder: rel.includes('/') ? rel.split('/')[0] : '',
      kind: isCanvas ? 'canvas' : 'note',
      fm,
      body,
      sessionNumber: isCanvas ? undefined : sessionNumberOf(title),
    });
  }
  const recordById = new Map(records.map((r) => [r.id, r]));
  const sessionByNote = new Map<NoteId, number>();
  for (const r of records) if (r.sessionNumber !== undefined) sessionByNote.set(r.id, r.sessionNumber);

  const resolver = new Resolver(records);
  const lowerKeys = <T>(obj: Record<string, T>) => new Map(Object.entries(obj).map(([k, v]) => [k.toLowerCase(), v]));
  const mediaMap = lowerKeys<MediaRef>(mediaResult.media);
  const audioMap = lowerKeys<AudioRef>(mediaResult.audio);
  const envFor = (selfId: NoteId): RenderEnv => ({
    selfId, resolver, records, recordById, media: mediaMap, audio: audioMap, sessionByNote,
  });

  // --- renderização
  const rendered: Rendered[] = [];
  const missingCount = new Map<string, { label: string; n: number }>();
  const countMissing = (state: RenderState) => {
    for (const label of state.missing) {
      const key = label.toLowerCase();
      const cur = missingCount.get(key) ?? { label, n: 0 };
      cur.n++;
      missingCount.set(key, cur);
    }
  };

  for (const rec of records) {
    const env = envFor(rec.id);
    if (rec.kind === 'note') {
      const state = newState();
      const html = await renderMarkdown(rec.body, env, state);
      countMissing(state);
      rendered.push({ rec, state, html });
    } else {
      rendered.push(await renderCanvas(rec, env, mediaMap, resolver, countMissing));
    }
  }

  // --- metadados
  const sessionSummaryLinks = new Map<NoteId, number[]>();
  for (const r of rendered) {
    const sn = r.rec.sessionNumber;
    if (sn === undefined) continue;
    for (const target of r.state.links) {
      const list = sessionSummaryLinks.get(target) ?? [];
      list.push(sn);
      sessionSummaryLinks.set(target, list);
    }
  }

  const backlinks = new Map<NoteId, Set<NoteId>>();
  for (const r of rendered) {
    for (const target of r.state.links) {
      if (!backlinks.has(target)) backlinks.set(target, new Set());
      backlinks.get(target)!.add(r.rec.id);
    }
  }

  const notes: NoteMeta[] = rendered.map(({ rec, state }) => {
    const fm = rec.fm;
    const tags = normalizeTags(fm.tags);
    const tipo = typeof fm.tipo === 'string' ? fm.tipo.trim() : undefined;
    const sessao = fm.sessao != null && Number.isFinite(Number(fm.sessao)) ? Number(fm.sessao) : undefined;
    const situacaoRaw = typeof fm.situacao === 'string' ? norm(fm.situacao).trim() : '';
    const updatedRaw = fm.atualizado ?? fm.updated;
    const candidates = [rec.sessionNumber ?? sessao, ...(sessionSummaryLinks.get(rec.id) ?? [])].filter(
      (n): n is number => n !== undefined,
    );
    const firstSession = rec.sessionNumber ?? (candidates.length ? Math.min(...candidates) : null);
    const links = [...state.links].filter((id) => id !== rec.id).sort();
    const back = [...(backlinks.get(rec.id) ?? [])].filter((id) => id !== rec.id).sort();

    const meta: NoteMeta = {
      id: rec.id,
      path: rec.path,
      title: rec.title,
      folder: rec.folder,
      kind: rec.kind,
      afiliacao: toStringArray(fm.afiliacao),
      aliases: toStringArray(fm.aliases),
      tags,
      firstSession,
      lastSession: state.maxSession || null,
      excerpt: state.excerpt,
      words: state.text ? state.text.split(/\s+/).length : 0,
      links,
      backlinks: back,
      group: groupOf(rec, tags, tipo),
    };
    if (tipo) meta.tipo = tipo;
    if (typeof fm.status === 'string') meta.status = fm.status.trim();
    if (situacaoRaw === 'vivo' || situacaoRaw === 'morto' || situacaoRaw === 'desconhecido') meta.situacao = situacaoRaw;
    if (sessao !== undefined) meta.sessao = sessao;
    if (rec.sessionNumber !== undefined) meta.sessionNumber = rec.sessionNumber;
    if (state.cover) meta.cover = state.cover;
    if (updatedRaw != null) meta.updated = updatedRaw instanceof Date ? dateToIso(updatedRaw) : String(updatedRaw);
    return meta;
  });
  const metaById = new Map(notes.map((n) => [n.id, n]));

  // --- grafo
  const seenPairs = new Set<string>();
  const graph: GraphData = {
    nodes: notes.map((n) => ({
      id: n.id, title: n.title, group: n.group, firstSession: n.firstSession, degree: n.links.length + n.backlinks.length,
    })),
    links: [],
  };
  for (const n of notes) {
    for (const target of n.links) {
      const key = [n.id, target].sort().join('\u0000');
      if (seenPairs.has(key) || !metaById.has(target)) continue;
      seenPairs.add(key);
      const a = n.firstSession ?? 0;
      const b = metaById.get(target)!.firstSession ?? 0;
      graph.links.push({ source: n.id, target, firstSession: Math.max(a, b) || null });
    }
  }

  // --- saída
  const maxSession = Math.max(0, ...notes.map((n) => n.sessionNumber ?? n.sessao ?? 0));
  const index: SiteIndex = {
    generatedAt: new Date().toISOString(),
    noteCount: notes.length,
    maxSession,
    notes,
    tree: buildTree(notes),
    media: mediaResult.media,
    audio: mediaResult.audio,
  };
  const search: SearchDoc[] = rendered.map(({ rec, state }) => {
    const meta = metaById.get(rec.id)!;
    return {
      id: rec.id,
      title: rec.title,
      aliases: meta.aliases.join(' '),
      tags: meta.tags.join(' '),
      folder: rec.folder,
      text: state.text.slice(0, 4000),
    };
  });

  await writeJson('index.json', index);
  await writeJson('graph.json', graph);
  await writeJson('search.json', search);
  for (const r of rendered) {
    if (r.canvas) await writeJson(`canvas/${r.rec.id}.json`, r.canvas);
    else {
      const body: NoteBody = { id: r.rec.id, html: r.html, headings: r.state.headings, text: r.state.text };
      await writeJson(`notes/${r.rec.id}.json`, body);
    }
  }

  // --- resumo
  const canvases = notes.filter((n) => n.kind === 'canvas').length;
  const unresolved = [...missingCount.values()].reduce((a, b) => a + b.n, 0);
  const top = [...missingCount.values()].sort((a, b) => b.n - a.n).slice(0, 20);
  const s = mediaResult.stats;
  console.log(`content: ${notes.length - canvases} notas, ${canvases} canvas, maxSession ${maxSession}`);
  console.log(`  mídia: ${s.images} imagens (${s.imagesEncoded} codificadas), ${s.audio} áudios (${s.audioEncoded} convertidos/copiados)`);
  console.log(`  retratos da landing: ${retratos.total} peças (${retratos.novas} redesenhadas)`);
  console.log(`  firstSession definido: ${notes.filter((n) => n.firstSession !== null).length}`);
  console.log(`  wikilinks sem alvo: ${unresolved} (${missingCount.size} alvos distintos)`);
  for (const m of top) console.log(`    ${String(m.n).padStart(3)}  ${m.label}`);
  console.log(`  ${Date.now() - t0} ms`);
}

// ---------------------------------------------------------------- canvas

interface RawCanvasNode {
  id: string; type: 'text' | 'file' | 'group' | 'link'; x: number; y: number; width: number; height: number;
  color?: string; label?: string; text?: string; file?: string; url?: string;
}

async function renderCanvas(
  rec: NoteRecord,
  env: RenderEnv,
  mediaMap: Map<string, MediaRef>,
  resolver: Resolver,
  countMissing: (s: RenderState) => void,
): Promise<Rendered> {
  const raw = JSON.parse(rec.body) as { nodes?: RawCanvasNode[]; edges?: CanvasData['edges'] };
  const total = newState();
  const texts: string[] = [];
  const nodes: CanvasData['nodes'] = [];

  for (const n of raw.nodes ?? []) {
    const out: CanvasData['nodes'][number] = { id: n.id, type: n.type, x: n.x, y: n.y, width: n.width, height: n.height };
    if (n.color) out.color = n.color;
    if (n.label) out.label = n.label;
    if (n.type === 'text') {
      const st = newState();
      out.html = await renderMarkdown(n.text ?? '', env, st);
      st.links.forEach((l) => total.links.add(l));
      total.missing.push(...st.missing);
      total.maxSession = Math.max(total.maxSession, st.maxSession);
      total.cover ??= st.cover;
      if (st.text) texts.push(st.text);
    } else if (n.type === 'file' && n.file) {
      const id = resolver.resolve(n.file);
      const media = mediaMap.get(n.file.split('/').pop()!.toLowerCase());
      if (id) {
        out.note = id;
        if (id !== rec.id) total.links.add(id);
      } else if (media) {
        out.media = media;
        total.cover ??= media;
      } else {
        total.missing.push(n.file);
      }
      out.label ??= baseName(n.file);
    } else if (n.type === 'link') {
      out.url = n.url;
    }
    nodes.push(out);
  }
  countMissing(total);
  total.text = texts.join('\n\n');
  const canvas: CanvasData = { id: rec.id, nodes, edges: raw.edges ?? [] };
  return { rec, state: total, html: '', canvas };
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack : err);
  process.exit(1);
});
