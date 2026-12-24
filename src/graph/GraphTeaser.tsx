import { Canvas } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { GraphScene, SESSAO_ANCORA } from './GraphScene';
import { loadGraph, type LaidGraph } from './layout';

/**
 * Grafo da landing: cresce sessão a sessão e gira devagar.
 * Sem `crescimento`, cresce sozinho em 7 s quando entra na tela; com ele (0..1, lido a cada quadro),
 * o crescimento segue o scroll de quem chama.
 */
export default function GraphTeaser({
  crescimento,
  distancia = 300,
  centrar = false,
  ancoras,
  ativo = true,
}: {
  crescimento?: () => number;
  distancia?: number;
  centrar?: boolean;
  /** nós que aparecem antes de todos e cuja posição na tela é publicada (ver GraphScene) */
  ancoras?: { ids: string[]; pos: Float32Array };
  /** falso: montado, mas sem desenhar (ainda escondido por quem chama) */
  ativo?: boolean;
} = {}) {
  const [graph, setGraph] = useState<LaidGraph | null>(null);
  const [cutoff, setCutoff] = useState(ancoras ? SESSAO_ANCORA : 0);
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
    if (!graph || !crescimento) return;
    let raf = 0;
    let antes = -1;
    const loop = () => {
      // com âncoras: a primeira parte revela as notas sem sessão em ondas a partir delas,
      // o resto corre as sessões de 0 até a última; sem âncoras, só as sessões
      const g = Math.min(1, Math.max(0, crescimento()));
      const c = !ancoras
        ? Math.round(g * max.current)
        : g < 0.45
          ? Math.round(SESSAO_ANCORA + (g / 0.45) * -SESSAO_ANCORA)
          : Math.round(((g - 0.45) / 0.55) * max.current);
      if (c !== antes) setCutoff(c);
      antes = c;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [graph, crescimento, ancoras]);

  useEffect(() => {
    const el = wrap.current;
    if (!el || !graph || crescimento) return;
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
  }, [graph, crescimento]);

  // o canvas fica montado desde o topo da landing: fora da tela, não desenha (frameloop 'never')
  const [perto, setPerto] = useState(false);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setPerto(e.isIntersecting), { rootMargin: '300px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="graph-teaser" ref={wrap}>
      {graph && (
        <Canvas
          camera={{ fov: 40, position: [0, 0, distancia], near: 1, far: 3000 }}
          dpr={[1, 1.5]}
          gl={{ alpha: true }}
          resize={{ scroll: false, debounce: 0 }} // rolando sem parar, o padrão adia a medida e o canvas não nasce
          onCreated={(s) => void (s.gl.debug.checkShaderErrors = import.meta.env.DEV)}
          frameloop={perto && ativo ? 'always' : 'never'}
        >
          <GraphScene
            graph={graph}
            cutoff={cutoff}
            autoRotate={0.06}
            interactive
            labels={10}
            labelLayer={labels}
            centrar={centrar}
            ancoras={ancoras}
            onSelect={(id) => (location.href = `/wiki/${id}`)}
          />
        </Canvas>
      )}
      <div className="graph-labels" ref={labels} aria-hidden />
      <div className="graph-session" aria-live="off">
        <small>sessão</small>
        <span>{String(Math.max(0, cutoff)).padStart(2, '0')}</span>
      </div>
    </div>
  );
}
