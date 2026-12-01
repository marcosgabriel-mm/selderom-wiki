import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  ShaderMaterial,
  Vector3,
} from 'three';
import { GROUP_COLORS, type LaidGraph } from './layout';

export interface GraphSceneProps {
  graph: LaidGraph;
  /** sessão máxima visível (anti-spoiler / crescimento). Infinity = tudo. */
  cutoff: number;
  /** ids destacados (ex.: notas citadas pela IA) */
  highlight?: string[];
  selected?: string | null;
  onSelect?: (id: string) => void;
  onHover?: (id: string | null) => void;
  autoRotate?: number;
  interactive?: boolean;
  /** quantos rótulos fixos (maiores graus) mostrar */
  labels?: number;
  /** camada DOM (sobre o canvas) onde os rótulos são desenhados */
  labelLayer?: RefObject<HTMLDivElement | null>;
}

const sessionOf = (s: number | null) => (s === null ? 0 : s);

export function GraphScene({
  graph,
  cutoff,
  highlight = [],
  selected = null,
  onSelect,
  onHover,
  autoRotate = 0,
  interactive = true,
  labels = 10,
  labelLayer,
}: GraphSceneProps) {
  const group = useRef<Group>(null);
  const { camera, size, gl } = useThree();
  const [hover, setHover] = useState<number | null>(null);
  const cutoffSmooth = useRef(cutoff);

  const { nodeGeo, linkGeo } = useMemo(() => {
    const n = graph.nodes.length;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const sess = new Float32Array(n);
    const c = new Color();
    graph.nodes.forEach((nd, i) => {
      pos.set([nd.x, nd.y, nd.z], i * 3);
      c.set(GROUP_COLORS[nd.group] ?? GROUP_COLORS.outro);
      col.set([c.r, c.g, c.b], i * 3);
      size[i] = 6 + Math.sqrt(nd.degree) * 3.2;
      sess[i] = sessionOf(nd.firstSession);
    });
    const nodeGeo = new BufferGeometry();
    nodeGeo.setAttribute('position', new BufferAttribute(pos, 3));
    nodeGeo.setAttribute('aColor', new BufferAttribute(col, 3));
    nodeGeo.setAttribute('aSize', new BufferAttribute(size, 1));
    nodeGeo.setAttribute('aSession', new BufferAttribute(sess, 1));
    nodeGeo.setAttribute('aHi', new BufferAttribute(new Float32Array(n), 1));

    const m = graph.links.length;
    const lpos = new Float32Array(m * 6);
    const lcol = new Float32Array(m * 6);
    const lsess = new Float32Array(m * 2);
    const lhi = new Float32Array(m * 2);
    graph.links.forEach((l, k) => {
      const a = graph.nodes[l.a];
      const b = graph.nodes[l.b];
      lpos.set([a.x, a.y, a.z, b.x, b.y, b.z], k * 6);
      const ca = new Color(GROUP_COLORS[a.group] ?? '#999');
      const cb = new Color(GROUP_COLORS[b.group] ?? '#999');
      lcol.set([ca.r, ca.g, ca.b, cb.r, cb.g, cb.b], k * 6);
      const s = Math.max(sessionOf(a.firstSession), sessionOf(b.firstSession));
      lsess[k * 2] = lsess[k * 2 + 1] = s;
    });
    const linkGeo = new BufferGeometry();
    linkGeo.setAttribute('position', new BufferAttribute(lpos, 3));
    linkGeo.setAttribute('aColor', new BufferAttribute(lcol, 3));
    linkGeo.setAttribute('aSession', new BufferAttribute(lsess, 1));
    linkGeo.setAttribute('aHi', new BufferAttribute(lhi, 1));
    return { nodeGeo, linkGeo };
  }, [graph]);

  const nodeMat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uCutoff: { value: cutoff }, uPixelRatio: { value: gl.getPixelRatio() }, uFocus: { value: 0 } },
        vertexShader: /* glsl */ `
          uniform float uCutoff, uPixelRatio, uFocus;
          attribute vec3 aColor;
          attribute float aSize, aSession, aHi;
          varying vec3 vColor;
          varying float vAlpha;
          void main(){
            float show = clamp(uCutoff - aSession + 1.0, 0.0, 1.0);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            float dim = mix(1.0, mix(0.18, 1.0, aHi), uFocus);
            gl_PointSize = aSize * (1.0 + aHi * 0.6) * show * uPixelRatio * (300.0 / -mv.z);
            vColor = aColor;
            vAlpha = show * dim;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vAlpha;
          void main(){
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float core = smoothstep(0.42, 0.32, d);
            float halo = exp(-d * d * 5.0) * 0.55;
            float a = (core + halo) * vAlpha;
            if (a < 0.01) discard;
            gl_FragColor = vec4(vColor * (0.7 + core * 0.6), a);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [],
  );

  const linkMat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uCutoff: { value: cutoff }, uFocus: { value: 0 } },
        vertexShader: /* glsl */ `
          uniform float uCutoff, uFocus;
          attribute vec3 aColor;
          attribute float aSession, aHi;
          varying vec3 vColor;
          varying float vAlpha;
          void main(){
            float show = clamp(uCutoff - aSession + 1.0, 0.0, 1.0);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            vColor = aColor;
            vAlpha = show * mix(0.16, mix(0.04, 0.7, aHi), uFocus);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vAlpha;
          void main(){ gl_FragColor = vec4(vColor, vAlpha); }
        `,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [],
  );

  // destaque: nó em foco (hover/seleção) + vizinhos, ou a lista vinda da IA
  const focusSet = useMemo(() => {
    const set = new Set<number>();
    const add = (i: number, withNeighbors: boolean) => {
      set.add(i);
      if (withNeighbors) graph.neighbors[i].forEach((j) => set.add(j));
    };
    if (hover !== null) add(hover, true);
    else if (selected && graph.byId.has(selected)) add(graph.byId.get(selected)!.i, true);
    for (const id of highlight) {
      const nd = graph.byId.get(id);
      if (nd) add(nd.i, false);
    }
    return set;
  }, [hover, selected, highlight, graph]);

  useEffect(() => {
    const hi = nodeGeo.getAttribute('aHi') as BufferAttribute;
    for (let i = 0; i < graph.nodes.length; i++) hi.setX(i, focusSet.has(i) ? 1 : 0);
    hi.needsUpdate = true;
    const lhi = linkGeo.getAttribute('aHi') as BufferAttribute;
    graph.links.forEach((l, k) => {
      const on = focusSet.has(l.a) && focusSet.has(l.b) ? 1 : 0;
      lhi.setX(k * 2, on);
      lhi.setX(k * 2 + 1, on);
    });
    lhi.needsUpdate = true;
  }, [focusSet, graph, nodeGeo, linkGeo]);

  const focusTarget = focusSet.size > 0 ? 1 : 0;
  const v = useMemo(() => new Vector3(), []);
  const pointer = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!interactive) return;
    const el = gl.domElement;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const leave = () => {
      pointer.current = null;
      setHover(null);
      onHover?.(null);
    };
    let downAt = { x: 0, y: 0 };
    const down = (e: PointerEvent) => (downAt = { x: e.clientX, y: e.clientY });
    const up = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) return;
      const i = pick();
      if (i !== null) onSelect?.(graph.nodes[i].id);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
    };
  }, [interactive, gl, graph, onSelect]);

  function pick(): number | null {
    const p = pointer.current;
    const g = group.current;
    if (!p || !g) return null;
    let best: number | null = null;
    let bestD = 18 * 18;
    for (const nd of graph.nodes) {
      if (sessionOf(nd.firstSession) > cutoffSmooth.current + 0.01) continue;
      v.set(nd.x, nd.y, nd.z).applyMatrix4(g.matrixWorld).project(camera);
      if (v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * size.width;
      const sy = (-v.y * 0.5 + 0.5) * size.height;
      const d = (sx - p.x) ** 2 + (sy - p.y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = nd.i;
      }
    }
    return best;
  }

  useFrame((_, dt) => {
    cutoffSmooth.current += (cutoff - cutoffSmooth.current) * Math.min(1, dt * 4);
    const c = Number.isFinite(cutoff) ? cutoffSmooth.current : 1e6;
    nodeMat.uniforms.uCutoff.value = c;
    linkMat.uniforms.uCutoff.value = c;
    const f = nodeMat.uniforms.uFocus;
    f.value += (focusTarget - f.value) * Math.min(1, dt * 6);
    linkMat.uniforms.uFocus.value = f.value;
    if (group.current && autoRotate) group.current.rotation.y += dt * autoRotate;
    if (interactive && pointer.current) {
      const i = pick();
      if (i !== hover) {
        setHover(i);
        onHover?.(i === null ? null : graph.nodes[i].id);
        gl.domElement.style.cursor = i === null ? '' : 'pointer';
      }
    }
  });

  const labelNodes = useMemo(() => {
    const top = [...graph.nodes].sort((a, b) => b.degree - a.degree).slice(0, labels);
    const set = new Set(top.map((n) => n.i));
    if (hover !== null) set.add(hover);
    if (selected && graph.byId.has(selected)) set.add(graph.byId.get(selected)!.i);
    for (const id of highlight) {
      const nd = graph.byId.get(id);
      if (nd) set.add(nd.i);
    }
    return [...set].map((i) => graph.nodes[i]);
  }, [graph, labels, hover, selected, highlight]);

  // rótulos: spans criados à mão e posicionados a cada frame (sem React por rótulo)
  const labelEls = useRef<{ el: HTMLSpanElement; nd: (typeof graph.nodes)[number] }[]>([]);
  useEffect(() => {
    const layer = labelLayer?.current;
    if (!layer) return;
    layer.replaceChildren();
    labelEls.current = labelNodes.map((nd) => {
      const el = document.createElement('span');
      el.className = `graph-label${hover === nd.i ? ' is-hover' : ''}`;
      el.textContent = nd.title;
      layer.appendChild(el);
      return { el, nd };
    });
    return () => layer.replaceChildren();
  }, [labelNodes, labelLayer, hover]);

  useFrame(() => {
    const g = group.current;
    if (!g || !labelEls.current.length) return;
    const c = cutoffSmooth.current;
    for (const { el, nd } of labelEls.current) {
      v.set(nd.x, nd.y, nd.z).applyMatrix4(g.matrixWorld).project(camera);
      const hidden = v.z > 1 || sessionOf(nd.firstSession) > c + 0.5;
      if (hidden) {
        el.style.opacity = '0';
        continue;
      }
      const sx = (v.x * 0.5 + 0.5) * size.width;
      const sy = (-v.y * 0.5 + 0.5) * size.height;
      el.style.opacity = '1';
      el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -150%)`;
    }
  });

  return (
    <group ref={group}>
      <lineSegments geometry={linkGeo} material={linkMat} frustumCulled={false} />
      <points geometry={nodeGeo} material={nodeMat} frustumCulled={false} />
    </group>
  );
}
