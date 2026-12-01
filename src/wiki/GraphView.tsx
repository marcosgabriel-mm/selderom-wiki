import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Vector3 } from 'three';
import { GraphScene } from '../graph/GraphScene';
import { GROUP_COLORS, GROUP_LABELS, loadGraph, type LaidGraph, type LaidNode } from '../graph/layout';
import { fold } from '../lib/vault-client';
import { useSpoiler } from '../lib/spoiler';
import { useIndexData } from './ctx';
import { Icon } from './icons';
import { useNav } from './nav';
import { useWiki } from './store';

/** centraliza o grafo no centroide conectado e ajusta a escala (nós soltos ficam numa órbita externa) */
function normalizeGraph(g: LaidGraph): LaidGraph {
  const conn = g.nodes.filter((n) => n.degree > 0);
  const ref = conn.length ? conn : g.nodes;
  if (!ref.length) return g;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const n of ref) {
    cx += n.x;
    cy += n.y;
    cz += n.z;
  }
  cx /= ref.length;
  cy /= ref.length;
  cz /= ref.length;

  const shifted = g.nodes.map((n) => ({ ...n, x: n.x - cx, y: n.y - cy, z: n.z - cz }));
  const dists = (conn.length ? shifted.filter((n) => n.degree > 0) : shifted).map((n) => Math.hypot(n.x, n.y, n.z)).sort((a, b) => a - b);
  const p90 = dists[Math.floor(dists.length * 0.9)] || 1;
  const scale = 80 / p90;
  const maxR = 108;
  for (const n of shifted) {
    n.x *= scale;
    n.y *= scale;
    n.z *= scale;
    const r = Math.hypot(n.x, n.y, n.z);
    if (r > maxR) {
      const f = maxR / r;
      n.x *= f;
      n.y *= f;
      n.z *= f;
    }
  }
  return { ...g, nodes: shifted, byId: new Map(shifted.map((n) => [n.id, n])) };
}

/** subgrafo só com os grupos visíveis (reindexa nós/arestas) */
function filterGraph(g: LaidGraph, hidden: Set<string>): LaidGraph {
  if (!hidden.size) return g;
  const nodes: LaidNode[] = [];
  const remap = new Map<number, number>();
  for (const n of g.nodes) {
    if (hidden.has(n.group)) continue;
    remap.set(n.i, nodes.length);
    nodes.push({ ...n, i: nodes.length });
  }
  const links = g.links
    .filter((l) => remap.has(l.a) && remap.has(l.b))
    .map((l) => ({ a: remap.get(l.a)!, b: remap.get(l.b)!, firstSession: l.firstSession }));
  const neighbors: number[][] = nodes.map(() => []);
  for (const l of links) {
    neighbors[l.a].push(l.b);
    neighbors[l.b].push(l.a);
  }
  return { nodes, links, neighbors, byId: new Map(nodes.map((n) => [n.id, n])) };
}

/** câmera voa até um alvo; também para o auto-rotate */
function Rig({ target, controls }: { target: { pos: Vector3; t: number } | null; controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { camera } = useThree();
  const anim = useRef<{ from: Vector3; fromT: Vector3; to: Vector3; toT: Vector3; k: number } | null>(null);
  useEffect(() => {
    const c = controls.current;
    if (!target || !c) return;
    const dir = target.pos.clone().normalize();
    if (dir.lengthSq() < 1e-4) dir.set(0, 0.25, 1).normalize();
    const to = target.pos.clone().add(dir.multiplyScalar(70));
    anim.current = { from: camera.position.clone(), fromT: c.target.clone(), to, toT: target.pos.clone(), k: 0 };
  }, [target, camera, controls]);
  useFrame((_, dt) => {
    const a = anim.current;
    const c = controls.current;
    if (!a || !c) return;
    a.k = Math.min(1, a.k + dt / 1.1);
    const e = 1 - Math.pow(1 - a.k, 3);
    camera.position.lerpVectors(a.from, a.to, e);
    c.target.lerpVectors(a.fromT, a.toT, e);
    c.update();
    if (a.k >= 1) anim.current = null;
  });
  return null;
}

export function GraphView({ active }: { active: boolean }) {
  const index = useIndexData();
  const { openKey, openNote } = useNav();
  const spoilerCut = useSpoiler((s) => s.cutoff);
  const highlight = useWiki((s) => s.highlight);
  const [graph, setGraph] = useState<LaidGraph | null>(null);
  const [failed, setFailed] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [fly, setFly] = useState<{ pos: Vector3; t: number } | null>(null);
  const [rotate, setRotate] = useState(true);
  const [playing, setPlaying] = useState(false);
  const max = spoilerCut ?? index.maxSession;
  const [local, setLocal] = useState<number>(max);
  const wrap = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const controls = useRef<OrbitControlsImpl | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const initialZ = useMemo(() => (window.innerWidth < 640 ? 350 : 270), []);

  useEffect(() => {
    loadGraph().then((g) => setGraph(normalizeGraph(g)), () => setFailed(true));
  }, []);
  useEffect(() => setLocal((l) => Math.min(l, max)), [max]);

  // ▶ anima o corte de 1 até o máximo
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const start = performance.now();
    const from = local >= max ? 1 : local;
    const dur = 9000 * ((max - from) / Math.max(1, max));
    const loop = () => {
      const t = Math.min(1, (performance.now() - start) / Math.max(1, dur));
      setLocal(Math.round(from + (max - from) * t));
      if (t < 1) raf = requestAnimationFrame(loop);
      else setPlaying(false);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, max]);

  const view = useMemo(() => (graph ? filterGraph(graph, hidden) : null), [graph, hidden]);
  const groups = useMemo(() => {
    const c = new Map<string, number>();
    graph?.nodes.forEach((n) => c.set(n.group, (c.get(n.group) ?? 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [graph]);

  const matches = useMemo(() => {
    const nq = fold(q.trim());
    if (!nq || !view) return [];
    return view.nodes
      .filter((n) => (n.firstSession === null || n.firstSession <= local) && fold(n.title).includes(nq))
      .slice(0, 7);
  }, [q, view, local]);

  const go = (n: LaidNode) => {
    setSelected(n.id);
    setQ(n.title);
    setSearchOpen(false);
    setRotate(false);
    setFly({ pos: new Vector3(n.x, n.y, n.z), t: performance.now() });
  };

  const hoverMeta = hover ? index.metaById.get(hover.id) : undefined;
  const hoverNode = hover && graph ? graph.byId.get(hover.id) : undefined;

  if (failed) return <div className="empty-state"><h2>Não foi possível carregar o grafo.</h2></div>;

  return (
    <div
      className="gv"
      ref={wrap}
      onPointerMove={(e) => {
        const r = wrap.current?.getBoundingClientRect();
        if (r) pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
      }}
    >
      {!view ? (
        <div className="gv-loading"><span className="spinner" /> Montando o grafo…</div>
      ) : (
        <Canvas
          camera={{ fov: 45, position: [0, 30, initialZ], near: 1, far: 4000 }}
          dpr={[1, 1.75]}
          gl={{ alpha: true, antialias: true }}
          frameloop={active ? 'always' : 'never'}
        >
          <GraphScene
            graph={view}
            cutoff={local}
            highlight={highlight}
            selected={selected}
            labels={16}
            labelLayer={labels}
            onSelect={(id) => {
              setSelected(id);
              if (index.metaById.get(id)?.kind === 'canvas') openKey(`canvas:${id}`, { newTab: true });
              else openNote(id, { newTab: true });
            }}
            onHover={(id) => setHover(id ? { id, ...pointer.current } : null)}
          />
          <OrbitControls
            ref={controls}
            enableDamping
            dampingFactor={0.08}
            autoRotate={rotate}
            autoRotateSpeed={0.35}
            minDistance={30}
            maxDistance={700}
            onStart={() => setRotate(false)}
          />
          <Rig target={fly} controls={controls} />
        </Canvas>
      )}
      <div className="graph-labels" ref={labels} aria-hidden />

      {hover && hoverMeta && hoverNode && (
        <div
          className="gv-tip"
          style={{ left: Math.min(hover.x + 16, (wrap.current?.clientWidth ?? 800) - 240), top: hover.y + 16 }}
        >
          <strong>{hoverMeta.title}</strong>
          <span>
            <i style={{ background: GROUP_COLORS[hoverNode.group] }} />
            {GROUP_LABELS[hoverNode.group] ?? hoverNode.group}
            {hoverNode.firstSession != null && ` · S${String(hoverNode.firstSession).padStart(3, '0')}`}
            {` · ${hoverNode.degree} links`}
          </span>
        </div>
      )}

      <div className="gv-panel gv-search">
        <Icon name="search" size={14} />
        <input
          value={q}
          placeholder="Achar um nó…"
          aria-label="Achar um nó no grafo"
          onFocus={() => setSearchOpen(true)}
          onBlur={() => setSearchOpen(false)}
          onChange={(e) => {
            setQ(e.target.value);
            setSearchOpen(true);
            if (!e.target.value) setSelected(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matches[0]) go(matches[0]);
            else if (e.key === 'Escape') setSearchOpen(false);
          }}
        />
        {searchOpen && matches.length > 0 && (
          <ul role="listbox">
            {matches.map((n) => (
              <li key={n.id} role="option" aria-selected={selected === n.id} onMouseDown={(e) => (e.preventDefault(), go(n))}>
                <i style={{ background: GROUP_COLORS[n.group] }} />
                {n.title}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="gv-panel gv-legend" role="group" aria-label="Grupos">
        <p className="gv-h">Grupos</p>
        {groups.map(([g, n]) => {
          const off = hidden.has(g);
          return (
            <button
              key={g}
              type="button"
              aria-pressed={!off}
              className={`gv-leg${off ? ' is-off' : ''}`}
              onClick={() =>
                setHidden((h) => {
                  const nx = new Set(h);
                  if (nx.has(g)) nx.delete(g);
                  else nx.add(g);
                  return nx;
                })
              }
            >
              <i style={{ background: GROUP_COLORS[g] ?? GROUP_COLORS.outro }} />
              <span>{GROUP_LABELS[g] ?? g}</span>
              <em>{n}</em>
            </button>
          );
        })}
      </div>

      <div className="gv-panel gv-time">
        <button
          type="button"
          className="gv-play"
          aria-label={playing ? 'Pausar' : 'Reproduzir crescimento do grafo'}
          onClick={() => {
            setRotate(true);
            setPlaying((p) => !p);
          }}
        >
          <Icon name={playing ? 'pause' : 'play'} size={16} />
        </button>
        <div className="gv-slider">
          <label htmlFor="gv-range">
            <span>Sessão</span>
            <output>{local >= max && spoilerCut === null ? 'Tudo' : `S${String(local).padStart(3, '0')}`}</output>
          </label>
          <input
            id="gv-range"
            type="range"
            min={1}
            max={max}
            value={Math.min(local, max)}
            style={{ ['--pct' as string]: `${((Math.min(local, max) - 1) / Math.max(1, max - 1)) * 100}%` }}
            onChange={(e) => {
              setPlaying(false);
              setLocal(Number(e.target.value));
            }}
          />
        </div>
        {spoilerCut !== null && <span className="gv-cap" title="Limitado pelo seu corte anti-spoiler"><Icon name="lock" size={12} /> até S{spoilerCut}</span>}
      </div>
      <p className="gv-hint">arraste para girar · role para aproximar · clique num nó para abrir</p>
    </div>
  );
}
