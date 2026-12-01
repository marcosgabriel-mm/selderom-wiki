import { Canvas } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { GraphScene } from './GraphScene';
import { loadGraph, type LaidGraph } from './layout';

/** Grafo da landing: cresce sessão a sessão quando entra na tela e gira devagar. */
export default function GraphTeaser() {
  const [graph, setGraph] = useState<LaidGraph | null>(null);
  const [cutoff, setCutoff] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const max = useRef(71);

  useEffect(() => {
    loadGraph().then((g) => {
      max.current = Math.max(...g.nodes.map((n) => n.firstSession ?? 0));
      setGraph(g);
    });
  }, []);

  useEffect(() => {
    const el = wrap.current;
    if (!el || !graph) return;
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const loop = () => {
          const t = Math.min(1, (performance.now() - start) / 7000);
          setCutoff(Math.round(t * max.current));
          if (t < 1) raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [graph]);

  return (
    <div className="graph-teaser" ref={wrap}>
      {graph && (
        <Canvas camera={{ fov: 40, position: [0, 0, 300], near: 1, far: 3000 }} dpr={[1, 1.75]} gl={{ alpha: true }}>
          <GraphScene graph={graph} cutoff={cutoff} autoRotate={0.06} interactive labels={10} labelLayer={labels} onSelect={(id) => (location.href = `/wiki/${id}`)} />
        </Canvas>
      )}
      <div className="graph-labels" ref={labels} aria-hidden />
      <div className="graph-session" aria-live="off">
        <small>sessão</small>
        <span>{String(cutoff).padStart(2, '0')}</span>
      </div>
    </div>
  );
}
