import { Component, Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceCenter } from 'd3-force-3d';
import { GROUP_COLORS } from '../graph/layout';
import type { NoteMeta } from '../lib/content-types';
import { getNote } from '../lib/vault-client';
import { useSpoiler } from '../lib/spoiler';
import { useIndexData, useIsLocked, useNoteBody } from './ctx';
import { Icon } from './icons';
import { useNav } from './nav';
import { noteKey, useWiki, type RightTab } from './store';

const AiPanel = lazy(() => import('../ai/AiPanel'));

class Boundary extends Component<{ children: ReactNode; label: string }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) {
    return { err };
  }
  render() {
    if (this.state.err)
      return (
        <div className="empty-note">
          {this.props.label} indisponível.
          <button type="button" className="chip-btn" onClick={() => this.setState({ err: null })}>Tentar de novo</button>
        </div>
      );
    return this.props.children;
  }
}

/** trecho de contexto em torno do link para `target` no HTML da nota de origem */
function contextOf(html: string, target: string): string | null {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const a = doc.querySelector(`a.wl[data-note="${CSS.escape(target)}"]`);
  const block = a?.closest('p, li, td, blockquote, h1, h2, h3, h4, summary');
  const txt = block?.textContent?.replace(/\s+/g, ' ').trim();
  if (!txt) return null;
  return txt.length > 200 ? `${txt.slice(0, 200)}…` : txt;
}

function LinkItem({ meta, ctx, onOpen }: { meta: NoteMeta; ctx?: string | null; onOpen: (meta: NoteMeta, newTab: boolean) => void }) {
  const href = meta.kind === 'canvas' ? `/wiki/canvas/${meta.id}` : `/wiki/${meta.id}`;
  return (
    <li>
      <a
        href={href}
        className="link-item"
        onClick={(e) => (e.preventDefault(), onOpen(meta, e.ctrlKey || e.metaKey))}
      >
        <span className="link-title">
          <span className="gdot" style={{ background: GROUP_COLORS[meta.group] ?? GROUP_COLORS.outro }} />
          {meta.title}
        </span>
        <span className="link-excerpt">{ctx ?? meta.excerpt}</span>
      </a>
    </li>
  );
}

function Links({ id }: { id: string | null }) {
  const index = useIndexData();
  const { openKey } = useNav();
  const cutoff = useSpoiler((s) => s.cutoff);
  const revealed = useWiki((s) => s.revealed);
  const meta = id ? index.metaById.get(id) : undefined;
  const locked = useIsLocked(meta?.firstSession, id ?? '');
  const [ctxs, setCtxs] = useState<Record<string, string | null>>({});

  const visible = (m: NoteMeta) => cutoff === null || m.firstSession === null || m.firstSession <= cutoff || !!revealed[m.id];
  const split = (ids: string[]) => {
    const all = ids.map((i) => index.metaById.get(i)).filter((m): m is NoteMeta => !!m);
    return { shown: all.filter(visible), hidden: all.length - all.filter(visible).length };
  };
  const back = useMemo(() => (meta ? split(meta.backlinks) : { shown: [], hidden: 0 }), [meta, cutoff, revealed]); // eslint-disable-line react-hooks/exhaustive-deps
  const out = useMemo(() => (meta && !locked ? split(meta.links) : { shown: [], hidden: 0 }), [meta, locked, cutoff, revealed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    setCtxs({});
    if (!id) return;
    back.shown
      .filter((m) => m.kind === 'note')
      .slice(0, 40)
      .forEach((m) =>
        getNote(m.id).then(
          (b) => alive && setCtxs((c) => ({ ...c, [m.id]: contextOf(b.html, id) })),
          () => undefined,
        ),
      );
    return () => {
      alive = false;
    };
  }, [id, back]);

  if (!meta) return <p className="empty-note">Abra uma nota para ver seus links.</p>;
  const open = (m: NoteMeta, nt: boolean) => openKey(m.kind === 'canvas' ? `canvas:${m.id}` : noteKey(m.id), { newTab: nt });
  return (
    <div className="rp-scroll">
      <h3 className="rp-h">Links recebidos <span>{back.shown.length}</span></h3>
      {back.shown.length ? (
        <ul className="link-list">{back.shown.map((m) => <LinkItem key={m.id} meta={m} ctx={ctxs[m.id]} onOpen={open} />)}</ul>
      ) : (
        <p className="empty-note">Nenhuma nota aponta para esta.</p>
      )}
      {back.hidden > 0 && <p className="hidden-note"><Icon name="lock" size={12} /> {back.hidden} oculto(s) pelo corte de spoiler</p>}
      <h3 className="rp-h">Links desta nota <span>{locked ? '—' : out.shown.length}</span></h3>
      {locked ? (
        <p className="hidden-note"><Icon name="lock" size={12} /> Nota oculta pelo corte anti-spoiler</p>
      ) : out.shown.length ? (
        <ul className="link-list">{out.shown.map((m) => <LinkItem key={m.id} meta={m} onOpen={open} />)}</ul>
      ) : (
        <p className="empty-note">Esta nota não aponta para outras.</p>
      )}
      {out.hidden > 0 && <p className="hidden-note"><Icon name="lock" size={12} /> {out.hidden} oculto(s) pelo corte de spoiler</p>}
    </div>
  );
}

function Outline({ id }: { id: string | null }) {
  const index = useIndexData();
  const meta = id ? index.metaById.get(id) : undefined;
  const locked = useIsLocked(meta?.firstSession, id ?? '');
  const { data, loading } = useNoteBody(locked ? null : id);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (!data?.headings.length) return;
    const scroller = document.querySelector<HTMLElement>('.pane-scroll');
    if (!scroller) return;
    const onScroll = () => {
      let cur: string | null = null;
      for (const h of data.headings) {
        const el = document.getElementById(h.slug);
        if (el && el.getBoundingClientRect().top - scroller.getBoundingClientRect().top < 120) cur = h.slug;
      }
      setActive(cur);
    };
    onScroll();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [data]);

  if (!id) return <p className="empty-note">Abra uma nota para ver o sumário.</p>;
  if (locked) return <p className="empty-note">Nota oculta pelo corte anti-spoiler.</p>;
  if (loading) return <p className="empty-note">Carregando…</p>;
  if (!data?.headings.length) return <p className="empty-note">Esta nota não tem títulos.</p>;
  const min = Math.min(...data.headings.map((h) => h.level));
  return (
    <nav className="rp-scroll" aria-label="Sumário">
      <ul className="outline">
        {data.headings.map((h, i) => (
          <li key={`${h.slug}-${i}`} style={{ paddingLeft: (h.level - min) * 12 }}>
            <a
              href={`#${h.slug}`}
              className={active === h.slug ? 'is-active' : ''}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(h.slug)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
              }}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

interface SimNode {
  id: string;
  x: number;
  y: number;
  depth: number;
}

function LocalGraph({ id }: { id: string | null }) {
  const index = useIndexData();
  const { openKey } = useNav();
  const depth = useWiki((s) => s.localDepth);
  const setDepth = useWiki((s) => s.setLocalDepth);
  const cutoff = useSpoiler((s) => s.cutoff);
  const revealed = useWiki((s) => s.revealed);
  const highlight = useWiki((s) => s.highlight);
  const locked = useIsLocked(id ? index.metaById.get(id)?.firstSession : undefined, id ?? '');
  const [hover, setHover] = useState<string | null>(null);
  const W = 300;
  const H = 280;

  const layout = useMemo(() => {
    if (!id || locked || !index.metaById.has(id)) return null;
    const ok = (m: NoteMeta | undefined) => !!m && (cutoff === null || m.firstSession === null || m.firstSession <= cutoff || !!revealed[m.id]);
    const level = new Map<string, number>([[id, 0]]);
    let frontier = [id];
    for (let d = 1; d <= depth; d++) {
      const next: string[] = [];
      for (const n of frontier) {
        const m = index.metaById.get(n);
        if (!m) continue;
        for (const o of [...m.links, ...m.backlinks]) {
          if (!level.has(o) && ok(index.metaById.get(o))) {
            level.set(o, d);
            next.push(o);
          }
        }
      }
      frontier = next;
    }
    const ids = [...level.keys()].slice(0, 90);
    const set = new Set(ids);
    const nodes: SimNode[] = ids.map((n, i) => ({ id: n, depth: level.get(n)!, x: Math.cos(i) * 40, y: Math.sin(i) * 40 }));
    const links: { source: string; target: string }[] = [];
    for (const n of ids) for (const o of index.metaById.get(n)!.links) if (set.has(o)) links.push({ source: n, target: o });
    const sim = forceSimulation(nodes, 2)
      .force('link', forceLink(links).id((d: SimNode) => d.id).distance(depth === 1 ? 52 : 42).strength(0.7))
      .force('charge', forceManyBody().strength(-90))
      .force('collide', forceCollide(9))
      .force('center', forceCenter(0, 0))
      .stop();
    for (let k = 0; k < 260; k++) sim.tick();
    // ajusta ao viewBox
    let maxX = 1;
    let maxY = 1;
    for (const n of nodes) {
      maxX = Math.max(maxX, Math.abs(n.x));
      maxY = Math.max(maxY, Math.abs(n.y));
    }
    const k = Math.min((W / 2 - 26) / maxX, (H / 2 - 18) / maxY, 1.6);
    for (const n of nodes) {
      n.x *= k;
      n.y *= k;
    }
    const pos = new Map(nodes.map((n) => [n.id, n]));
    const edges = links.map((l) => ({
      a: pos.get(l.source as unknown as string) ?? (l.source as unknown as SimNode),
      b: pos.get(l.target as unknown as string) ?? (l.target as unknown as SimNode),
    }));
    return { nodes, edges };
  }, [id, locked, depth, index, cutoff, revealed]);

  if (locked) return <p className="empty-note">Nota oculta pelo corte anti-spoiler.</p>;
  if (!layout) return <p className="empty-note">Abra uma nota para ver o grafo local.</p>;
  return (
    <div className="rp-scroll">
      <div className="local-ctl" role="group" aria-label="Profundidade">
        <span>Profundidade</span>
        {([1, 2] as const).map((d) => (
          <button key={d} type="button" className={`chip-btn${depth === d ? ' is-on' : ''}`} aria-pressed={depth === d} onClick={() => setDepth(d)}>{d}</button>
        ))}
        <span className="local-count">{layout.nodes.length} nós</span>
      </div>
      <svg className="local-graph" viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`} role="img" aria-label="Grafo local da nota">
        {layout.edges.map((e, i) => {
          const on = hover && (e.a.id === hover || e.b.id === hover);
          return <line key={i} x1={e.a.x} y1={e.a.y} x2={e.b.x} y2={e.b.y} className={on ? 'lg-edge is-on' : 'lg-edge'} />;
        })}
        {layout.nodes.map((n) => {
          const m = index.metaById.get(n.id)!;
          const cur = n.id === id;
          const r = cur ? 7 : 3.2 + Math.min(3.5, Math.sqrt(m.backlinks.length) * 0.7);
          const col = GROUP_COLORS[m.group] ?? GROUP_COLORS.outro;
          const hi = highlight.includes(n.id);
          const showLabel = cur || hover === n.id || n.depth === 1 && layout.nodes.length < 16;
          return (
            <g
              key={n.id}
              transform={`translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})`}
              className={`lg-node${cur ? ' is-cur' : ''}`}
              tabIndex={0}
              role="link"
              aria-label={m.title}
              onMouseEnter={() => setHover(n.id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(n.id)}
              onBlur={() => setHover(null)}
              onClick={(e) => openKey(m.kind === 'canvas' ? `canvas:${n.id}` : noteKey(n.id), { newTab: e.ctrlKey || e.metaKey })}
              onKeyDown={(e) => e.key === 'Enter' && openKey(m.kind === 'canvas' ? `canvas:${n.id}` : noteKey(n.id))}
            >
              <circle r={r + 6} fill="transparent" />
              {(cur || hi) && <circle r={r + 4} fill="none" stroke={hi ? '#fff' : col} strokeOpacity={0.5} />}
              <circle r={r} fill={col} fillOpacity={n.depth === 2 ? 0.6 : 1} />
              {showLabel && (
                <text y={-r - 5} textAnchor="middle">
                  {m.title.length > 22 ? `${m.title.slice(0, 21)}…` : m.title}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const TABS: { id: RightTab; label: string; icon: 'link' | 'list' | 'graph' | 'ai' }[] = [
  { id: 'links', label: 'Links', icon: 'link' },
  { id: 'outline', label: 'Sumário', icon: 'list' },
  { id: 'local', label: 'Local', icon: 'graph' },
  { id: 'ai', label: 'IA', icon: 'ai' },
];

export function RightPanel({ noteId }: { noteId: string | null }) {
  const tab = useWiki((s) => s.rightTab);
  const setRight = useWiki((s) => s.setRight);
  const setHighlight = useWiki((s) => s.setHighlight);
  const { openNote } = useNav();
  const aiSeen = useRef(tab === 'ai');
  if (tab === 'ai') aiSeen.current = true;

  return (
    <div className="side-panel">
      <div className="rp-tabs" role="tablist" aria-label="Painel direito">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`rp-tab-${t.id}`}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            aria-controls={`rp-pane-${t.id}`}
            className={tab === t.id ? 'is-on' : ''}
            onClick={() => setRight(true, t.id)}
          >
            <Icon name={t.icon} size={14} /> {t.label}
          </button>
        ))}
      </div>
      <div className="rp-body">
        <div role="tabpanel" id="rp-pane-links" aria-labelledby="rp-tab-links" hidden={tab !== 'links'} className="rp-pane">
          {tab === 'links' && <Links id={noteId} />}
        </div>
        <div role="tabpanel" id="rp-pane-outline" aria-labelledby="rp-tab-outline" hidden={tab !== 'outline'} className="rp-pane">
          {tab === 'outline' && <Outline id={noteId} />}
        </div>
        <div role="tabpanel" id="rp-pane-local" aria-labelledby="rp-tab-local" hidden={tab !== 'local'} className="rp-pane">
          {tab === 'local' && <LocalGraph id={noteId} />}
        </div>
        <div role="tabpanel" id="rp-pane-ai" aria-labelledby="rp-tab-ai" hidden={tab !== 'ai'} className="rp-pane rp-pane--ai">
          {aiSeen.current && (
            <Boundary label="O painel de IA">
              <Suspense fallback={<p className="empty-note">Carregando IA…</p>}>
                <AiPanel
                  currentNoteId={noteId}
                  onOpenNote={(nid) => openNote(nid)}
                  onHighlight={(ids) => setHighlight(ids)}
                />
              </Suspense>
            </Boundary>
          )}
        </div>
      </div>
    </div>
  );
}
