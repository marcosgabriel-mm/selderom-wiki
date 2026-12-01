import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  ShaderMaterial,
  Vector2,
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
  /** gira em torno do núcleo (centro dos nós mais ligados) em vez do centro de massa */
  centrar?: boolean;
  /**
   * nós-âncora: visíveis antes de todos (com cutoff SESSAO_ANCORA) e com a posição na tela
   * (px do canvas) escrita a cada quadro em `pos` (x, y por âncora; NaN se atrás da câmera).
   * Com âncoras, as notas sem sessão aparecem em ondas a partir delas (vizinhas primeiro),
   * entre SESSAO_ANCORA e 0; depois o cutoff segue as sessões de verdade.
   */
  ancoras?: { ids: string[]; pos: Float32Array };
}

/** cutoff em que só as âncoras aparecem */
export const SESSAO_ANCORA = -20;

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
  centrar = false,
  ancoras,
}: GraphSceneProps) {
  const group = useRef<Group>(null);
  const chaveAncoras = ancoras?.ids.join('|') ?? '';
  // "sessão" de revelação de cada nó quando há âncoras (ondas de vizinhança antes das sessões)
  const revela = useMemo(() => {
    if (!chaveAncoras) return null;
    const n = graph.nodes.length;
    const camada = new Int32Array(n).fill(-1);
    const fila: number[] = [];
    for (const id of chaveAncoras.split('|')) {
      const nd = graph.byId.get(id);
      if (nd && camada[nd.i] < 0) {
        camada[nd.i] = 0;
        fila.push(nd.i);
      }
    }
    for (let h = 0; h < fila.length; h++) {
      const i = fila[h];
      for (const j of graph.neighbors[i] ?? []) {
        if (camada[j] < 0) {
          camada[j] = camada[i] + 1;
          fila.push(j);
        }
      }
    }
    let fundo = 1;
    camada.forEach((c) => (fundo = Math.max(fundo, c)));
    // dentro de cada onda, quem está mais perto (no espaço) de uma âncora aparece antes: um anel que se abre
    const perto = graph.nodes.map((nd) =>
      Math.min(
        ...fila.slice(0, chaveAncoras.split('|').length).map((a) => {
          const q = graph.nodes[a];
          return Math.hypot(nd.x - q.x, nd.y - q.y, nd.z - q.z);
        }),
      ),
    );
    // ordem de entrada: onda (vizinhas primeiro), depois distância; cada nota ganha a sua vez
    const semSessao = graph.nodes
      .filter((nd) => camada[nd.i] !== 0 && nd.firstSession === null)
      .sort((u, w) => {
        const cu = camada[u.i] < 0 ? fundo + 1 : camada[u.i];
        const cw = camada[w.i] < 0 ? fundo + 1 : camada[w.i];
        return cu - cw || perto[u.i] - perto[w.i];
      });
    const k = new Float32Array(n);
    graph.nodes.forEach((nd, i) => {
      k[i] = camada[i] === 0 ? SESSAO_ANCORA : (nd.firstSession ?? 0);
    });
    semSessao.forEach((nd, r) => {
      k[nd.i] = SESSAO_ANCORA + 1 + ((r + 1) / semSessao.length) * (-SESSAO_ANCORA - 2);
    });
    return k;
  }, [graph, chaveAncoras]);
  const sessaoDe = (nd: { i: number; firstSession: number | null }) =>
    revela ? revela[nd.i] : sessionOf(nd.firstSession);
  // deslocamento aplicado a todas as posições (0 = centro de massa do layout)
  const o = useMemo(() => {
    if (!centrar) return { x: 0, y: 0, z: 0 };
    let w = 0;
    let x = 0;
    let y = 0;
    let z = 0;
    for (const nd of graph.nodes) {
      const k = nd.degree * nd.degree;
      w += k;
      x += nd.x * k;
      y += nd.y * k;
      z += nd.z * k;
    }
    return w ? { x: x / w, y: y / w, z: z / w } : { x: 0, y: 0, z: 0 };
  }, [graph, centrar]);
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
      pos.set([nd.x - o.x, nd.y - o.y, nd.z - o.z], i * 3);
      c.set(GROUP_COLORS[nd.group] ?? GROUP_COLORS.outro);
      col.set([c.r, c.g, c.b], i * 3);
      size[i] = 6 + Math.sqrt(nd.degree) * 3.2;
      sess[i] = sessaoDe(nd);
    });
    const nodeGeo = new BufferGeometry();
    nodeGeo.setAttribute('position', new BufferAttribute(pos, 3));
    nodeGeo.setAttribute('aColor', new BufferAttribute(col, 3));
    nodeGeo.setAttribute('aSize', new BufferAttribute(size, 1));
    nodeGeo.setAttribute('aSession', new BufferAttribute(sess, 1));
    nodeGeo.setAttribute('aHi', new BufferAttribute(new Float32Array(n), 1));

    // arestas como faixas (4 vértices por aresta) com largura em px de tela: WebGL ignora lineWidth
    const m = graph.links.length;
    const lpos = new Float32Array(m * 12);
    const lend = new Float32Array(m * 12);
    const lcol = new Float32Array(m * 12);
    const lt = new Float32Array(m * 4);
    const lside = new Float32Array(m * 4);
    const lsess = new Float32Array(m * 4);
    const lhi = new Float32Array(m * 4);
    const lidx = new Uint32Array(m * 6);
    graph.links.forEach((l, k) => {
      const a = graph.nodes[l.a];
      const b = graph.nodes[l.b];
      const pa = [a.x - o.x, a.y - o.y, a.z - o.z];
      const pb = [b.x - o.x, b.y - o.y, b.z - o.z];
      const ca = new Color(GROUP_COLORS[a.group] ?? '#999');
      const cb = new Color(GROUP_COLORS[b.group] ?? '#999');
      const s = Math.max(sessaoDe(a), sessaoDe(b));
      for (let v = 0; v < 4; v++) {
        const j = k * 4 + v;
        const t = v < 2 ? 0 : 1;
        lpos.set(pa, j * 3);
        lend.set(pb, j * 3);
        lcol.set(t ? [cb.r, cb.g, cb.b] : [ca.r, ca.g, ca.b], j * 3);
        lt[j] = t;
        lside[j] = v % 2 ? 1 : -1;
        lsess[j] = s;
      }
      // ordem anti-horária na tela (a normal é a direção girada 90°), senão o culling some com a faixa
      lidx.set([k * 4, k * 4 + 2, k * 4 + 1, k * 4 + 2, k * 4 + 3, k * 4 + 1], k * 6);
    });
    const linkGeo = new BufferGeometry();
    linkGeo.setIndex(new BufferAttribute(lidx, 1));
    linkGeo.setAttribute('position', new BufferAttribute(lpos, 3));
    linkGeo.setAttribute('aB', new BufferAttribute(lend, 3));
    linkGeo.setAttribute('aColor', new BufferAttribute(lcol, 3));
    linkGeo.setAttribute('aT', new BufferAttribute(lt, 1));
    linkGeo.setAttribute('aSide', new BufferAttribute(lside, 1));
    linkGeo.setAttribute('aSession', new BufferAttribute(lsess, 1));
    linkGeo.setAttribute('aHi', new BufferAttribute(lhi, 1));
    return { nodeGeo, linkGeo };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph, o, revela]);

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
        uniforms: {
          uCutoff: { value: cutoff },
          uFocus: { value: 0 },
          uRes: { value: new Vector2(1, 1) },
          uLargura: { value: 2.4 },
        },
        vertexShader: /* glsl */ `
          uniform float uCutoff, uFocus, uLargura;
          uniform vec2 uRes;
          attribute vec3 aB, aColor;
          attribute float aT, aSide, aSession, aHi;
          varying vec3 vColor;
          varying float vAlpha, vSide;
          void main(){
            float show = clamp(uCutoff - aSession + 1.0, 0.0, 1.0);
            vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            vec4 b = projectionMatrix * modelViewMatrix * vec4(aB, 1.0);
            // direção da aresta na tela e a normal dela: a faixa abre para os dois lados
            vec2 sa = a.xy / a.w * uRes;
            vec2 sb = b.xy / b.w * uRes;
            vec2 d = sb - sa;
            d = length(d) < 1e-4 ? vec2(1.0, 0.0) : normalize(d);
            vec2 n = vec2(-d.y, d.x);
            float w = uLargura * mix(1.0, 1.7, aHi * uFocus) * show;
            vec4 p = mix(a, b, aT);
            p.xy += n * aSide * (w * 0.5) / uRes * p.w; // w = largura total em px
            gl_Position = p;
            vColor = aColor;
            vSide = aSide;
            vAlpha = show * mix(0.22, mix(0.05, 0.8, aHi), uFocus);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vAlpha, vSide;
          void main(){
            // borda macia (antialias) dos dois lados da faixa
            float a = vAlpha * smoothstep(1.0, 0.3, abs(vSide));
            if (a < 0.004) discard;
            gl_FragColor = vec4(vColor, a);
          }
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
      for (let v = 0; v < 4; v++) lhi.setX(k * 4 + v, on);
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
      if (sessaoDe(nd) > cutoffSmooth.current + 0.01) continue;
      v.set(nd.x - o.x, nd.y - o.y, nd.z - o.z)
        .applyMatrix4(g.matrixWorld)
        .project(camera);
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
    // metade do tamanho do canvas em px (CSS): converte a largura da faixa para o clip space
    linkMat.uniforms.uRes.value.set(size.width / 2, size.height / 2);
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

  // posição na tela de cada âncora (quem chama faz algo voar até lá)
  useFrame(() => {
    const g = group.current;
    if (!g || !ancoras) return;
    ancoras.ids.forEach((id, k) => {
      const nd = graph.byId.get(id);
      if (!nd) {
        ancoras.pos[k * 2] = ancoras.pos[k * 2 + 1] = NaN;
        return;
      }
      v.set(nd.x - o.x, nd.y - o.y, nd.z - o.z)
        .applyMatrix4(g.matrixWorld)
        .project(camera);
      ancoras.pos[k * 2] = v.z > 1 ? NaN : (v.x * 0.5 + 0.5) * size.width;
      ancoras.pos[k * 2 + 1] = v.z > 1 ? NaN : (-v.y * 0.5 + 0.5) * size.height;
    });
  });

  useFrame(() => {
    const g = group.current;
    if (!g || !labelEls.current.length) return;
    const c = cutoffSmooth.current;
    for (const { el, nd } of labelEls.current) {
      v.set(nd.x - o.x, nd.y - o.y, nd.z - o.z)
        .applyMatrix4(g.matrixWorld)
        .project(camera);
      const hidden = v.z > 1 || sessaoDe(nd) > c + 0.5;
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
      <mesh geometry={linkGeo} material={linkMat} frustumCulled={false} />
      <points geometry={nodeGeo} material={nodeMat} frustumCulled={false} />
    </group>
  );
}
