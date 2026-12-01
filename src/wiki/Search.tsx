import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fold, getSearchIndex, type SearchIndex } from '../lib/vault-client';
import { useSpoiler } from '../lib/spoiler';
import { useIndexData } from './ctx';
import { Icon } from './icons';
import { useNav } from './nav';
import { useWiki } from './store';

export interface Hit {
  id: string;
  title: string;
  folder: string;
  snippet: ReactNode | null;
  locked: boolean;
  firstSession: number | null;
  score: number;
}

function useSearchIndex() {
  const [idx, setIdx] = useState<SearchIndex | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    getSearchIndex().then((i) => alive && setIdx(i), () => alive && setError(true));
    return () => {
      alive = false;
    };
  }, []);
  return { idx, error };
}

function highlight(text: string, terms: string[]): ReactNode {
  if (!terms.length) return text;
  const f = fold(text);
  const ranges: [number, number][] = [];
  for (const t of terms) {
    if (!t) continue;
    let i = f.indexOf(t);
    while (i >= 0 && ranges.length < 40) {
      ranges.push([i, i + t.length]);
      i = f.indexOf(t, i + t.length);
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  const out: ReactNode[] = [];
  let pos = 0;
  merged.forEach(([a, b], k) => {
    out.push(text.slice(pos, a), <mark key={k}>{text.slice(a, b)}</mark>);
    pos = b;
  });
  out.push(text.slice(pos));
  return <Fragment>{out}</Fragment>;
}

function snippetFor(text: string, terms: string[]): ReactNode | null {
  if (!text) return null;
  const f = fold(text);
  let at = -1;
  for (const t of terms) {
    const i = f.indexOf(t);
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  const start = Math.max(0, (at < 0 ? 0 : at) - 50);
  const end = Math.min(text.length, start + 170);
  const slice = text.slice(start, end).replace(/\s+/g, ' ');
  return (
    <>
      {start > 0 && '…'}
      {highlight(slice, terms)}
      {end < text.length && '…'}
    </>
  );
}

export function useSearch(query: string, limit: number): { hits: Hit[]; ready: boolean; error: boolean; total: number } {
  const { idx, error } = useSearchIndex();
  const index = useIndexData();
  const cutoff = useSpoiler((s) => s.cutoff);
  const revealed = useWiki((s) => s.revealed);

  return useMemo(() => {
    const q = query.trim();
    if (!idx || !q) return { hits: [], ready: !!idx, error, total: 0 };
    const res = idx.mini.search(q);
    const terms = [...new Set(res.flatMap((r) => r.terms))].sort((a, b) => b.length - a.length);
    const qTerms = fold(q).split(/\s+/).filter(Boolean);
    const all = terms.length ? terms : qTerms;
    const hits: Hit[] = res.slice(0, limit).map((r) => {
      const meta = index.metaById.get(r.id);
      const first = meta?.firstSession ?? null;
      const locked = cutoff !== null && first !== null && first > cutoff && !revealed[r.id];
      const doc = idx.docs.get(r.id);
      return {
        id: r.id,
        title: (r.title as string) ?? meta?.title ?? r.id,
        folder: (r.folder as string) ?? '',
        snippet: locked ? null : snippetFor(doc?.text ?? '', all),
        locked,
        firstSession: first,
        score: r.score,
      };
    });
    return { hits, ready: true, error, total: res.length };
  }, [idx, error, query, limit, index, cutoff, revealed]);
}

export function highlightTitle(title: string, query: string): ReactNode {
  return highlight(title, fold(query).split(/\s+/).filter(Boolean));
}

function folderPath(id: string, index: ReturnType<typeof useIndexData>): string {
  const m = index.metaById.get(id);
  const parts = (m?.path ?? '').split('/').slice(0, -1);
  return parts.join(' / ') || m?.folder || '';
}

/** Quick switcher (Ctrl+K / Ctrl+O) */
export function QuickSwitcher({ onClose }: { onClose: () => void }) {
  const index = useIndexData();
  const { openKey } = useNav();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const recent = useWiki((s) => s.recent);
  const revealed = useWiki((s) => s.revealed);
  const cutoff = useSpoiler((s) => s.cutoff);
  const { hits, ready, error } = useSearch(q, 12);
  const listRef = useRef<HTMLUListElement>(null);

  const recentHits: Hit[] = useMemo(
    () =>
      recent
        .map((id) => index.metaById.get(id))
        .filter((m): m is NonNullable<typeof m> => !!m)
        .slice(0, 8)
        .map((m) => ({
          id: m.id,
          title: m.title,
          folder: m.folder,
          snippet: null,
          locked: cutoff !== null && m.firstSession !== null && m.firstSession > cutoff && !revealed[m.id],
          firstSession: m.firstSession,
          score: 0,
        })),
    [recent, index, cutoff, revealed],
  );
  const list = q.trim() ? hits : recentHits;

  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    listRef.current?.children[sel]?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  function go(h: Hit | undefined, newTab: boolean) {
    if (!h) return;
    const meta = index.metaById.get(h.id);
    openKey(meta?.kind === 'canvas' ? `canvas:${h.id}` : `note:${h.id}`, { newTab });
    onClose();
  }

  return (
    <div className="qs-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="qs" role="dialog" aria-modal="true" aria-label="Busca rápida">
        <div className="qs-input">
          <Icon name="search" size={18} />
          <input
            autoFocus
            value={q}
            placeholder="Buscar notas, personagens, lugares…"
            aria-label="Buscar"
            aria-controls="qs-list"
            role="combobox"
            aria-expanded
            aria-activedescendant={list[sel] ? `qs-${sel}` : undefined}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') (e.preventDefault(), setSel((s) => Math.min(list.length - 1, s + 1)));
              else if (e.key === 'ArrowUp') (e.preventDefault(), setSel((s) => Math.max(0, s - 1)));
              else if (e.key === 'Enter') (e.preventDefault(), go(list[sel], e.ctrlKey || e.metaKey));
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <ul className="qs-list" id="qs-list" role="listbox" ref={listRef}>
          {!q.trim() && recentHits.length > 0 && <li className="qs-group" role="presentation">Recentes</li>}
          {list.map((h, i) => (
            <li
              key={h.id}
              id={`qs-${i}`}
              role="option"
              aria-selected={i === sel}
              className={`qs-item${i === sel ? ' is-sel' : ''}${h.locked ? ' is-locked' : ''}`}
              onMouseMove={() => setSel(i)}
              onMouseDown={(e) => (e.preventDefault(), go(h, e.ctrlKey || e.metaKey || e.button === 1))}
            >
              <div className="qs-title">
                <span className={h.locked ? 'blur-text' : ''}>{q.trim() && !h.locked ? highlightTitle(h.title, q) : h.title}</span>
                {h.locked && (
                  <span className="qs-lock">
                    <Icon name="lock" size={12} /> S{String(h.firstSession).padStart(3, '0')}
                  </span>
                )}
                <span className="qs-path">{folderPath(h.id, index)}</span>
              </div>
              {h.snippet && <div className="qs-snippet">{h.snippet}</div>}
            </li>
          ))}
          {!q.trim() && !recentHits.length && <li className="qs-empty">Digite para buscar em títulos, apelidos, tags e texto.</li>}
          {q.trim() && ready && !list.length && <li className="qs-empty">Nada encontrado para “{q}”.</li>}
          {q.trim() && !ready && !error && <li className="qs-empty">Carregando índice…</li>}
          {error && <li className="qs-empty">Falha ao carregar a busca.</li>}
        </ul>
        <div className="qs-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> navegar</span>
          <span><kbd>↵</kbd> abrir</span>
          <span><kbd>Ctrl</kbd>+<kbd>↵</kbd> nova aba</span>
        </div>
      </div>
    </div>
  );
}

/** Painel de busca completa na barra lateral */
export function SearchPane({ onNavigate }: { onNavigate?: () => void }) {
  const index = useIndexData();
  const { openKey } = useNav();
  const [q, setQ] = useState('');
  const { hits, total, ready, error } = useSearch(q, 60);
  return (
    <div className="side-panel">
      <div className="side-head">
        <span className="side-title">Buscar</span>
        {q.trim() && ready && <span className="side-sub">{total} resultados</span>}
      </div>
      <div className="side-filter">
        <Icon name="search" size={14} />
        <input autoFocus type="search" placeholder="Buscar em todas as notas…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar em todas as notas" />
      </div>
      <div className="tree results">
        {!q.trim() && <p className="empty-note">Digite para buscar em títulos, apelidos, tags e texto. Aceita erros de digitação e ignora acentos.</p>}
        {error && <p className="empty-note">Falha ao carregar a busca.</p>}
        {q.trim() && ready && !hits.length && <p className="empty-note">Nada encontrado para “{q}”.</p>}
        <ul className="res-list">
          {hits.map((h) => {
            const meta = index.metaById.get(h.id);
            const key = meta?.kind === 'canvas' ? `canvas:${h.id}` : `note:${h.id}`;
            return (
              <li key={h.id}>
                <a
                  href={`/wiki/${h.id}`}
                  className={`res-item${h.locked ? ' is-locked' : ''}`}
                  onClick={(e) => {
                    e.preventDefault();
                    openKey(key, { newTab: e.ctrlKey || e.metaKey });
                    onNavigate?.();
                  }}
                >
                  <span className="res-title">
                    <span className={h.locked ? 'blur-text' : ''}>{h.locked ? h.title : highlightTitle(h.title, q)}</span>
                    {h.locked && <Icon name="lock" size={12} />}
                  </span>
                  <span className="res-path">{folderPath(h.id, index)}</span>
                  {h.snippet && <span className="res-snippet">{h.snippet}</span>}
                  {h.locked && <span className="res-snippet">oculto · aparece na sessão {h.firstSession}</span>}
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
