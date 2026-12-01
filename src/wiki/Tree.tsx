import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useLocation } from 'react-router-dom';
import type { NoteMeta, TreeNode } from '../lib/content-types';
import { ancestorsOf, countNotes, fold } from '../lib/vault-client';
import { useSpoiler } from '../lib/spoiler';
import { useIndexData } from './ctx';
import { Icon } from './icons';
import { useNav } from './nav';
import { keyFromPath, noteKey, useWiki } from './store';

function filterTree(nodes: TreeNode[], q: string, byId: Map<string, NoteMeta>): TreeNode[] {
  const out: TreeNode[] = [];
  for (const n of nodes) {
    if (n.type === 'folder') {
      const kids = filterTree(n.children ?? [], q, byId);
      if (kids.length || fold(n.name).includes(q)) out.push({ ...n, children: kids.length ? kids : n.children });
    } else {
      const m = n.id ? byId.get(n.id) : undefined;
      const hay = fold(`${n.name} ${m?.aliases.join(' ') ?? ''}`);
      if (hay.includes(q)) out.push(n);
    }
  }
  return out;
}

export function Explorer({ onNavigate }: { onNavigate?: () => void }) {
  const index = useIndexData();
  const { openKey } = useNav();
  const [q, setQ] = useState('');
  const openFolders = useWiki((s) => s.openFolders);
  const toggleFolder = useWiki((s) => s.toggleFolder);
  const cutoff = useSpoiler((s) => s.cutoff);
  const revealed = useWiki((s) => s.revealed);
  const rootRef = useRef<HTMLDivElement>(null);

  const { pathname } = useLocation();
  const activeKey = keyFromPath(pathname);
  const activeId = activeKey.startsWith('note:') ? activeKey.slice(5) : activeKey.startsWith('canvas:') ? activeKey.slice(7) : null;

  const nq = fold(q.trim());
  const tree = useMemo(() => (nq ? filterTree(index.tree, nq, index.metaById) : index.tree), [index, nq]);

  // abre as pastas da nota ativa
  useEffect(() => {
    if (!activeId) return;
    const anc = ancestorsOf(index.tree, activeId);
    const st = useWiki.getState();
    for (const p of anc) if (!st.openFolders[p]) st.toggleFolder(p, true);
    requestAnimationFrame(() => rootRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }));
  }, [activeId, index]);

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const items = [...(rootRef.current?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const el = items[i];
    if (e.key === 'ArrowDown') items[Math.min(items.length - 1, i + 1)]?.focus();
    else if (e.key === 'ArrowUp') items[Math.max(0, i - 1)]?.focus();
    else if (e.key === 'ArrowRight' && el.getAttribute('aria-expanded') === 'false') el.click();
    else if (e.key === 'ArrowLeft' && el.getAttribute('aria-expanded') === 'true') el.click();
    else if (e.key === 'Home') items[0]?.focus();
    else if (e.key === 'End') items[items.length - 1]?.focus();
    else return;
    e.preventDefault();
  }

  function renderNodes(nodes: TreeNode[], depth: number) {
    return nodes.map((n) => {
      if (n.type === 'folder') {
        const open = nq ? true : !!openFolders[n.path];
        return (
          <li key={n.path} role="none">
            <div
              role="treeitem"
              tabIndex={0}
              aria-expanded={open}
              className="tree-row tree-folder"
              style={{ paddingLeft: 8 + depth * 14 }}
              onClick={() => toggleFolder(n.path)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggleFolder(n.path))}
            >
              <Icon name="chevron" size={13} className={`tree-chev${open ? ' is-open' : ''}`} />
              <span className="tree-name">{n.name}</span>
              <span className="tree-count">{countNotes(n)}</span>
            </div>
            {open && (
              <ul role="group" className="tree-list">
                {renderNodes(n.children ?? [], depth + 1)}
              </ul>
            )}
          </li>
        );
      }
      const id = n.id ?? n.path;
      const meta = index.metaById.get(id);
      const isCanvas = n.type === 'canvas';
      const key = isCanvas ? `canvas:${id}` : noteKey(id);
      const locked = !isCanvas && cutoff !== null && meta?.firstSession != null && meta.firstSession > cutoff && !revealed[id];
      const active = activeKey === key;
      return (
        <li key={n.path} role="none">
          <a
            role="treeitem"
            aria-current={active ? 'page' : undefined}
            aria-selected={active}
            href={isCanvas ? `/wiki/canvas/${id}` : `/wiki/${id}`}
            className={`tree-row tree-file${active ? ' is-active' : ''}${locked ? ' is-locked' : ''}`}
            style={{ paddingLeft: 8 + depth * 14 + 17 }}
            title={locked ? `Aparece na sessão ${meta?.firstSession}` : n.name}
            onClick={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              openKey(key, { newTab: e.ctrlKey || e.metaKey });
              onNavigate?.();
            }}
            onAuxClick={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                openKey(key, { newTab: true });
              }
            }}
          >
            {isCanvas && <Icon name="canvas" size={13} className="tree-ico" />}
            <span className="tree-name">{n.name}</span>
            {locked && <Icon name="lock" size={12} className="tree-lock" />}
            {meta?.status === 'teoria' && !locked && <span className="tree-dot" title="Teoria" />}
          </a>
        </li>
      );
    });
  }

  return (
    <div className="side-panel">
      <div className="side-head">
        <span className="side-title">Arquivos</span>
        <span className="side-sub">{index.noteCount} notas</span>
      </div>
      <div className="side-filter">
        <Icon name="search" size={14} />
        <input
          type="search"
          placeholder="Filtrar arquivos…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Filtrar arquivos"
        />
      </div>
      <div className="tree" ref={rootRef} onKeyDown={onKey}>
        {tree.length ? (
          <ul role="tree" aria-label="Explorador de arquivos" className="tree-list tree-root">
            {renderNodes(tree, 0)}
          </ul>
        ) : (
          <p className="empty-note">Nenhum arquivo para “{q}”.</p>
        )}
      </div>
    </div>
  );
}
