/** Subconjunto estático do Dataview: TABLE [WITHOUT ID] ... FROM "Pasta" [WHERE campo] [SORT campo [ASC|DESC], ...]. */
import { escapeHtml, naturalCompare } from './html';
import { baseName, dateToIso, toStringArray, type NoteRecord } from './vault';

export const DATAVIEW_FALLBACK =
  '<div class="callout" data-callout="info"><div class="callout-title">Consulta dinâmica do Obsidian</div></div>';

interface Column {
  expr: string;
  label: string;
}
interface Query {
  withoutId: boolean;
  columns: Column[];
  from: string | null;
  where: string | null;
  sort: { expr: string; desc: boolean }[];
}

function splitTopLevel(s: string, sep: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let inQuote = false;
  for (const ch of s) {
    if (ch === '"') inQuote = !inQuote;
    if (ch === sep && !inQuote) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

const FIELD_RE = /^[\p{L}_][\p{L}\p{N}_.-]*$/u;

function parseQuery(src: string): Query | null {
  const flat = src.replace(/\s+/g, ' ').trim();
  const m = /^TABLE\s+(WITHOUT ID\s+)?(.*)$/i.exec(flat);
  if (!m) return null;
  const clauseRe = /\s(FROM|WHERE|SORT)\s(?=(?:[^"]*"[^"]*")*[^"]*$)/gi;
  const rest = ` ${m[2]}`;
  const marks = [...rest.matchAll(clauseRe)];
  const head = rest.slice(0, marks[0]?.index ?? rest.length).trim();
  const clauses: Record<string, string> = {};
  marks.forEach((mk, i) => {
    clauses[mk[1].toUpperCase()] = rest.slice(mk.index + mk[0].length, marks[i + 1]?.index ?? rest.length).trim();
  });

  const columns: Column[] = [];
  for (const part of splitTopLevel(head, ',')) {
    const cm = /^(\S+?)(?:\s+AS\s+"([^"]*)")?$/i.exec(part);
    if (!cm || !FIELD_RE.test(cm[1])) return null;
    columns.push({ expr: cm[1], label: cm[2] ?? cm[1] });
  }
  if (!columns.length) return null;

  let from: string | null = null;
  if (clauses.FROM !== undefined) {
    const fm = /^"([^"]+)"$/.exec(clauses.FROM);
    if (!fm) return null;
    from = fm[1].replace(/^\/|\/$/g, '');
  }
  let where: string | null = null;
  if (clauses.WHERE !== undefined) {
    if (!FIELD_RE.test(clauses.WHERE)) return null;
    where = clauses.WHERE;
  }
  const sort: Query['sort'] = [];
  if (clauses.SORT !== undefined) {
    for (const part of splitTopLevel(clauses.SORT, ',')) {
      const sm = /^(\S+)(?:\s+(ASC|DESC))?$/i.exec(part);
      if (!sm || !FIELD_RE.test(sm[1])) return null;
      sort.push({ expr: sm[1], desc: sm[2]?.toUpperCase() === 'DESC' });
    }
  }
  return { withoutId: Boolean(m[1]), columns, from, where, sort };
}

type Value = string | string[] | null;

function fieldValue(rec: NoteRecord, expr: string): Value {
  const key = expr.toLowerCase();
  if (key === 'file.name') return baseName(rec.path);
  if (key === 'file.link') return baseName(rec.path);
  if (key.startsWith('file.')) return null;
  const hit = Object.entries(rec.fm).find(([k]) => k.toLowerCase() === key);
  if (!hit || hit[1] == null || hit[1] === '') return null;
  const v = hit[1];
  if (Array.isArray(v)) return v.length ? toStringArray(v) : null;
  return v instanceof Date ? dateToIso(v) : String(v);
}

function toText(v: Value): string {
  return Array.isArray(v) ? v.join(', ') : (v ?? '');
}

function renderCell(rec: NoteRecord, expr: string): string {
  if (expr.toLowerCase() === 'file.link') {
    return `<a class="wl" data-note="${rec.id}" href="/wiki/${rec.id}">${escapeHtml(baseName(rec.path))}</a>`;
  }
  const text = toText(fieldValue(rec, expr));
  return text ? escapeHtml(text) : '—';
}

/** Retorna o HTML da tabela, ou o callout genérico se a consulta não for suportada. */
export function renderDataview(source: string, records: NoteRecord[]): string {
  const q = parseQuery(source);
  if (!q) return DATAVIEW_FALLBACK;

  const prefix = q.from ? `${q.from.toLowerCase()}/` : '';
  let rows = records.filter((r) => r.kind === 'note' && (!prefix || r.path.toLowerCase().startsWith(prefix)));
  if (q.where) {
    const where = q.where;
    rows = rows.filter((r) => fieldValue(r, where) !== null);
  }
  const cmp = (a: NoteRecord, b: NoteRecord): number => {
    for (const s of q.sort) {
      const r = naturalCompare(toText(fieldValue(a, s.expr)), toText(fieldValue(b, s.expr)));
      if (r) return s.desc ? -r : r;
    }
    return naturalCompare(a.path, b.path);
  };
  rows = [...rows].sort(cmp);

  const columns = q.withoutId ? q.columns : [{ expr: 'file.link', label: 'File' }, ...q.columns];
  const head = columns.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('');
  const body = rows
    .map((r) => `<tr>${columns.map((c) => `<td>${renderCell(r, c.expr)}</td>`).join('')}</tr>`)
    .join('');
  return `<table class="dataview"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}
