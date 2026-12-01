import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CanvasData } from '../lib/content-types';
import { useSpoiler } from '../lib/spoiler';
import { getCanvas } from '../lib/vault-client';
import { isNotFound, revealBlock, useIndexData, useSpoilerMarks } from './ctx';
import { Icon } from './icons';
import { useNav } from './nav';
import { NotFound } from './NoteView';
import { noteKey, useWiki } from './store';

const PALETTE: Record<string, string> = {
  '1': '#fb464c',
  '2': '#e9973f',
  '3': '#e0de71',
  '4': '#44cf6e',
  '5': '#53dfdd',
  '6': '#a882ff',
};
const colorOf = (c?: string) => (c ? PALETTE[c] ?? (/^#|^rgb|^hsl/i.test(c) ? c : undefined) : undefined);

type Node = CanvasData['nodes'][number];
type Edge = CanvasData['edges'][number];

function anchor(n: Node, side?: string): { x: number; y: number; dx: number; dy: number } {
  switch (side) {
    case 'top': return { x: n.x + n.width / 2, y: n.y, dx: 0, dy: -1 };
    case 'bottom': return { x: n.x + n.width / 2, y: n.y + n.height, dx: 0, dy: 1 };
    case 'left': return { x: n.x, y: n.y + n.height / 2, dx: -1, dy: 0 };
    default: return { x: n.x + n.width, y: n.y + n.height / 2, dx: 1, dy: 0 };
  }
}

function edgePath(a: Node, b: Node, e: Edge) {
  const p1 = anchor(a, e.fromSide);
  const p2 = anchor(b, e.toSide ?? (e.fromSide === 'right' ? 'left' : e.fromSide === 'left' ? 'right' : e.fromSide === 'top' ? 'bottom' : 'top'));
  const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const off = Math.max(40, Math.min(220, dist * 0.45));
  const c1 = { x: p1.x + p1.dx * off, y: p1.y + p1.dy * off };
  const c2 = { x: p2.x + p2.dx * off, y: p2.y + p2.dy * off };
  // ponto médio da bézier (t = .5) para o rótulo
  const mx = (p1.x + 3 * c1.x + 3 * c2.x + p2.x) / 8;
  const my = (p1.y + 3 * c1.y + 3 * c2.y + p2.y) / 8;
  return { d: `M${p1.x},${p1.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${p2.x},${p2.y}`, mx, my };
}

const CanvasNode = memo(function CanvasNode({ n }: { n: Node }) {
  const index = useIndexData();
  const { openKey } = useNav();
  const cutoff = useSpoiler((s) => s.cutoff);
  const revealed = useWiki((s) => s.revealed);
  const col = colorOf(n.color);
  const style: React.CSSProperties = {
    left: n.x,
    top: n.y,
    width: n.width,
    height: n.height,
    ['--c' as string]: col ?? 'var(--bone-dim)',
  };
  const cls = `cv-node cv-${n.type}${col ? ' has-color' : ''}`;

  if (n.type === 'group') {
    return (
      <div className={cls} style={style}>
        {n.label && <span className="cv-group-label">{n.label}</span>}
      </div>
    );
  }
  if (n.type === 'text') {
    return (
      <div className={cls} style={style}>
        <div className="cv-scroll prose" onClickCapture={(e) => revealBlock(e)} dangerouslySetInnerHTML={{ __html: n.html ?? '' }} />
      </div>
    );
  }
  if (n.type === 'link') {
    return (
      <a className={cls} style={style} href={n.url} target="_blank" rel="noopener noreferrer">
        <span className="cv-link-ico"><Icon name="link" size={16} /></span>
        <span className="cv-link-title">{n.label ?? n.url}</span>
        <span className="cv-link-url">{n.url}</span>
      </a>
    );
  }
  // file
  if (n.media) {
    return (
      <figure className={`${cls} cv-media`} style={style}>
        <img className="embed" src={n.media.src} alt={n.label ?? n.media.name} loading="lazy" draggable={false} />
        {n.label && <figcaption>{n.label}</figcaption>}
      </figure>
    );
  }
  const meta = n.note ? index.metaById.get(n.note) : undefined;
  const isCanvas = meta?.kind === 'canvas';
  const locked = !!meta && !isCanvas && cutoff !== null && meta.firstSession !== null && meta.firstSession > cutoff && !revealed[meta.id];
  return (
    <a
      className={`${cls} cv-note`}
      style={style}
      href={meta ? (isCanvas ? `/wiki/canvas/${meta.id}` : `/wiki/${meta.id}`) : undefined}
      onClick={(e) => {
        if (!meta) return;
        e.preventDefault();
        openKey(isCanvas ? `canvas:${meta.id}` : noteKey(meta.id), { newTab: e.ctrlKey || e.metaKey });
      }}
    >
      <span className="cv-note-kicker">
        <Icon name={isCanvas ? 'canvas' : 'file'} size={12} /> {meta?.folder ?? 'Nota'}
        {locked && <Icon name="lock" size={11} />}
      </span>
      <span className={`cv-note-title${locked ? ' blur-text' : ''}`}>{meta?.title ?? n.label ?? n.note ?? 'Arquivo'}</span>
      {meta && !locked && <span className="cv-note-excerpt">{meta.excerpt}</span>}
      {locked && <span className="cv-note-excerpt">Aparece na sessão {meta?.firstSession}</span>}
    </a>
  );
});

interface View {
  x: number;
  y: number;
  k: number;
}

export function CanvasView({ id }: { id: string }) {
  const index = useIndexData();
  const [data, setData] = useState<CanvasData | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const vp = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View>(view);
  const fitted = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    getCanvas(id).then((d) => alive && setData(d), (e) => alive && setError(e));
    return () => {
      alive = false;
    };
  }, [id]);

  useSpoilerMarks(world, data, index);

  const bounds = useMemo(() => {
    if (!data || !data.nodes.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of data.nodes) {
      x0 = Math.min(x0, n.x);
      y0 = Math.min(y0, n.y);
      x1 = Math.max(x1, n.x + n.width);
      y1 = Math.max(y1, n.y + n.height);
    }
    return { x0, y0, x1, y1 };
  }, [data]);

  const apply = useCallback((v: View) => {
    viewRef.current = v;
    // atualização direta no DOM durante gestos; o React só recebe o estado no fim
    if (world.current) world.current.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`;
  }, []);

  const fit = useCallback(() => {
    const el = vp.current;
    if (!el || !bounds) return;
    const { clientWidth: w, clientHeight: h } = el;
    const bw = bounds.x1 - bounds.x0;
    const bh = bounds.y1 - bounds.y0;
    const pad = 48;
    const k = Math.max(0.03, Math.min(1.5, Math.min((w - pad * 2) / bw, (h - pad * 2) / bh)));
    const v = { k, x: (w - bw * k) / 2 - bounds.x0 * k, y: (h - bh * k) / 2 - bounds.y0 * k };
    apply(v);
    setView(v);
  }, [bounds, apply]);

  useLayoutEffect(() => {
    if (data && bounds && fitted.current !== id && vp.current?.clientWidth) {
      fitted.current = id;
      fit();
    }
  }, [data, bounds, id, fit]);

  // gestos: arrastar, roda, pinça
  useEffect(() => {
    const el = vp.current;
    if (!el || !data) return;
    const pts = new Map<number, { x: number; y: number }>();
    let drag: { sx: number; sy: number; vx: number; vy: number; moved: boolean } | null = null;
    let pinch: { d: number; k: number } | null = null;

    const zoomAt = (cx: number, cy: number, nk: number) => {
      const v = viewRef.current;
      const k = Math.max(0.03, Math.min(3, nk));
      const wx = (cx - v.x) / v.k;
      const wy = (cy - v.y) / v.k;
      apply({ k, x: cx - wx * k, y: cy - wy * k });
    };
    const rel = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    let commit = 0;
    const settle = () => {
      window.clearTimeout(commit);
      commit = window.setTimeout(() => setView(viewRef.current), 120);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = rel(e);
      if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
        const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0014) * (e.deltaMode === 1 ? 16 : 1));
        zoomAt(p.x, p.y, viewRef.current.k * f);
      }
      settle();
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      pts.set(e.pointerId, rel(e));
      if (pts.size === 1) {
        drag = { sx: e.clientX, sy: e.clientY, vx: viewRef.current.x, vy: viewRef.current.y, moved: false };
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: viewRef.current.k };
        drag = null;
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, rel(e));
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()];
        zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (pinch.k * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d);
        return;
      }
      if (drag) {
        const dx = e.clientX - drag.sx;
        const dy = e.clientY - drag.sy;
        if (!drag.moved && Math.hypot(dx, dy) > 4) {
          drag.moved = true;
          el.setPointerCapture(e.pointerId);
          el.classList.add('is-drag');
        }
        if (drag.moved) apply({ ...viewRef.current, x: drag.vx + dx, y: drag.vy + dy });
      }
    };
    const onUp = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (drag?.moved) {
        suppress = true;
        setTimeout(() => (suppress = false), 0);
      }
      if (pts.size === 0) {
        drag = null;
        el.classList.remove('is-drag');
        setView(viewRef.current);
      }
    };
    let suppress = false;
    const onClick = (e: MouseEvent) => {
      if (suppress) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('click', onClick, true);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('click', onClick, true);
      window.clearTimeout(commit);
    };
  }, [data, apply]);

  // reencaixa ao redimensionar só se ainda não foi mexido
  useEffect(() => {
    const el = vp.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (data && fitted.current !== id && el.clientWidth) {
        fitted.current = id;
        fit();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [data, id, fit]);

  const zoomBtn = (f: number) => {
    const el = vp.current;
    if (!el) return;
    const cx = el.clientWidth / 2;
    const cy = el.clientHeight / 2;
    const v = viewRef.current;
    const k = Math.max(0.03, Math.min(3, v.k * f));
    const wx = (cx - v.x) / v.k;
    const wy = (cy - v.y) / v.k;
    const nv = { k, x: cx - wx * k, y: cy - wy * k };
    apply(nv);
    setView(nv);
  };

  const byId = useMemo(() => new Map(data?.nodes.map((n) => [n.id, n])), [data]);
  const edges = useMemo(
    () =>
      (data?.edges ?? []).flatMap((e) => {
        const a = byId.get(e.fromNode);
        const b = byId.get(e.toNode);
        if (!a || !b) return [];
        return [{ e, ...edgePath(a, b, e), col: colorOf(e.color) }];
      }),
    [data, byId],
  );
  const markerColors = useMemo(() => [...new Set(edges.map((x) => x.col ?? ''))], [edges]);
  // grupos primeiro (ficam atrás), depois o resto
  const ordered = useMemo(() => (data ? [...data.nodes.filter((n) => n.type === 'group'), ...data.nodes.filter((n) => n.type !== 'group')] : []), [data]);

  if (isNotFound(error)) return <NotFound what={`canvas/${id}`} />;
  if (error) return <div className="empty-state"><h2>Falha ao carregar o canvas</h2><p>{error.message}</p></div>;

  const meta = index.metaById.get(id);
  return (
    <div className="cv">
      <div className="cv-vp" ref={vp} data-zoom={view.k < 0.35 ? 'far' : 'near'}>
        {!data && <div className="gv-loading"><span className="spinner" /> Abrindo o canvas…</div>}
        {data && (
          <div className="cv-world" ref={world} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
            <svg className="cv-edges" width="1" height="1" style={{ overflow: 'visible' }} aria-hidden>
              <defs>
                {markerColors.map((c) => (
                  <marker key={c} id={`ah-${c.replace('#', '') || 'def'}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
                    <path d="M0,1 L10,5 L0,9 z" fill={c || 'rgba(236,231,220,.55)'} />
                  </marker>
                ))}
              </defs>
              {edges.map(({ e, d, mx, my, col }) => (
                <g key={e.id}>
                  <path d={d} fill="none" stroke={col ?? 'rgba(236,231,220,.38)'} strokeWidth={2.2} markerEnd={`url(#ah-${(col ?? '').replace('#', '') || 'def'})`} />
                  {e.label && (
                    <text x={mx} y={my} textAnchor="middle" className="cv-edge-label" dy="-6">
                      {e.label}
                    </text>
                  )}
                </g>
              ))}
            </svg>
            {ordered.map((n) => <CanvasNode key={n.id} n={n} />)}
          </div>
        )}
      </div>
      <div className="cv-ctl" role="group" aria-label="Zoom do canvas">
        <button type="button" onClick={() => zoomBtn(1.25)} aria-label="Aproximar"><Icon name="plus" size={16} /></button>
        <button type="button" onClick={() => zoomBtn(0.8)} aria-label="Afastar"><Icon name="minus" size={16} /></button>
        <button type="button" onClick={fit} aria-label="Ajustar à tela"><Icon name="fit" size={16} /></button>
        <span className="cv-zoom">{Math.round(view.k * 100)}%</span>
      </div>
      <p className="gv-hint">{meta?.title ?? id} · arraste para mover · role para aproximar</p>
    </div>
  );
}
