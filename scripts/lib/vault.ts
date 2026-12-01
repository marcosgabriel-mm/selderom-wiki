/** Leitura do vault: arquivos, frontmatter, resolução de wikilinks. */
import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import { noteIdFromPath } from './slug';
import type { NoteId } from '../../src/lib/content-types';

export const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
export const AUDIO_EXT = new Set(['.mp3', '.ogg', '.m4a', '.wav']);

export type Frontmatter = Record<string, unknown>;

export interface NoteRecord {
  id: NoteId;
  /** caminho relativo no vault, com extensão */
  path: string;
  title: string;
  folder: string;
  kind: 'note' | 'canvas';
  fm: Frontmatter;
  /** corpo markdown sem frontmatter (ou JSON bruto do canvas) */
  body: string;
  sessionNumber?: number;
}

export async function listFiles(root: string, base = ''): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await fs.readdir(path.join(root, base), { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...(await listFiles(root, rel)));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

export function baseName(p: string): string {
  return path.posix.basename(p).replace(/\.[^.]+$/, '');
}

const SESSION_RE = /^Resumo (?:da Sessão|LLM Sessão) (\d+)/i;
export function sessionNumberOf(name: string): number | undefined {
  const m = SESSION_RE.exec(name);
  return m ? Number(m[1]) : undefined;
}

export function parseFrontmatter(raw: string, file: string): { fm: Frontmatter; body: string } {
  const text = raw.replace(/^﻿/, '').replace(/^\s+/, '');
  try {
    const parsed = matter(text);
    return { fm: parsed.data as Frontmatter, body: parsed.content };
  } catch (err) {
    console.warn(`  aviso: frontmatter inválido em ${file}: ${(err as Error).message.split('\n')[0]}`);
    return { fm: {}, body: text.replace(/^---[\s\S]*?\n---\s*\n?/, '') };
  }
}

export function toStringArray(v: unknown): string[] {
  if (v == null) return [];
  const items = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\s*,\s*/) : [v];
  return items
    .map((x) => (x instanceof Date ? dateToIso(x) : String(x)))
    .map((s) => s.replace(/^\[\[|\]\]$/g, '').replace(/^.*\|/, '').trim())
    .filter(Boolean);
}

export function normalizeTags(v: unknown): string[] {
  const items = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,]+/) : [];
  return [...new Set(items.map((t) => String(t).trim().replace(/^#/, '')).filter(Boolean))];
}

export function dateToIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Resolve `[[alvo]]` como o Obsidian (sem diferenciar maiúsculas). */
export class Resolver {
  private byPath = new Map<string, NoteId>();
  private byBase = new Map<string, NoteRecord[]>();
  private byAlias = new Map<string, NoteRecord[]>();
  private records: NoteRecord[];

  constructor(records: NoteRecord[]) {
    this.records = records;
    // notas têm prioridade sobre canvas quando o caminho sem extensão colide
    const sorted = [...records].sort((a, b) => Number(a.kind === 'canvas') - Number(b.kind === 'canvas'));
    for (const r of sorted) {
      const lower = r.path.toLowerCase();
      const noExt = lower.replace(/\.[^./]+$/, '');
      this.byPath.set(lower, r.id);
      if (!this.byPath.has(noExt)) this.byPath.set(noExt, r.id);
      const base = baseName(r.path).toLowerCase();
      this.push(this.byBase, base, r);
      this.push(this.byBase, path.posix.basename(lower), r);
      for (const alias of toStringArray(r.fm.aliases)) this.push(this.byAlias, alias.toLowerCase(), r);
    }
  }

  private push(map: Map<string, NoteRecord[]>, key: string, r: NoteRecord): void {
    const list = map.get(key) ?? [];
    if (!list.includes(r)) list.push(r);
    map.set(key, list);
  }

  private shortest(list: NoteRecord[] | undefined): NoteId | null {
    if (!list?.length) return null;
    return [...list].sort((a, b) => Number(a.kind === 'canvas') - Number(b.kind === 'canvas') || a.path.length - b.path.length)[0].id;
  }

  resolve(target: string): NoteId | null {
    const key = target.trim().replace(/^\/+/, '').toLowerCase();
    if (!key) return null;
    const exact = this.byPath.get(key);
    if (exact) return exact;
    if (key.includes('/')) {
      const suffix = `/${key}`;
      const hits = this.records.filter((r) => {
        const p = r.path.toLowerCase();
        return p.endsWith(suffix) || p.replace(/\.[^./]+$/, '').endsWith(suffix);
      });
      const found = this.shortest(hits);
      if (found) return found;
    }
    return this.shortest(this.byBase.get(key)) ?? this.shortest(this.byAlias.get(key));
  }
}

export function makeRecordIds(paths: string[]): Map<string, NoteId> {
  const used = new Set<string>();
  const ids = new Map<string, NoteId>();
  for (const p of paths) {
    let id = noteIdFromPath(p);
    for (let n = 2; used.has(id); n++) id = `${noteIdFromPath(p)}-${n}`;
    used.add(id);
    ids.set(p, id);
  }
  return ids;
}
