import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Group,
  LineSegments,
  Mesh,
  MeshLambertMaterial,
  NormalBlending,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { music } from '../../lib/audio';
import { live } from '../../landing/store';
import { geometriaDe, type Planta } from '../planta';
import { Construtor, COR } from './construtor';
import { linhaDe, type Lugar } from './ferrovia';
import type { Uniformes } from './glsl';
import { materialMaquete } from './material';

/** px da arte -> cena, com altura (px) acima do terreno */
export function ponto(p: Planta, x: number, y: number, alt = 0, chao?: number) {
  return new Vector3((x - p.w / 2) * p.u, (chao ?? p.altura(x, y)) + alt * p.u, (y - p.h / 2) * p.u);
}

// ------------------------------------------------ fumaça e nuvens

export interface Emissor {
  em: Vector3;
  cor: string;
  /** quanto sobe (unidades), tamanho da baforada, vento em x e z */
  sobe: number;
  tam: number;
  vento: [number, number];
  forca: number;
  /** raio > 0: em vez de subir, gira em anel (nuvens em volta da torre) */
  anel?: number;
}

export function Fumaca({ emissores, u }: { emissores: Emissor[]; u: Uniformes }) {
  const por = live.tier === 'high' ? 34 : 18;
  const geo = useMemo(() => {
    const n = emissores.length * por;
    const g = new BufferGeometry();
    const [pos, a, b, cor] = [new Float32Array(n * 3), new Float32Array(n * 4), new Float32Array(n * 4), new Float32Array(n * 3)];
    const c = new Color();
    emissores.forEach((e, i) => {
      c.set(e.cor);
      for (let k = 0; k < por; k++) {
        const j = i * por + k;
        pos.set([e.em.x, e.em.y, e.em.z], j * 3);
        a.set([k / por, Math.random(), e.sobe, e.tam], j * 4);
        b.set([e.vento[0], e.vento[1], e.forca, e.anel ?? 0], j * 4);
        cor.set([c.r, c.g, c.b], j * 3);
      }
    });
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aA', new BufferAttribute(a, 4));
    g.setAttribute('aB', new BufferAttribute(b, 4));
    g.setAttribute('aCor', new BufferAttribute(cor, 3));
    return g;
  }, [emissores, por]);
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uTempo: u.uTempo, uErgue: u.uErgue, uAltura: { value: 900 } },
        vertexShader: /* glsl */ `
          uniform float uTempo, uErgue, uAltura;
          attribute vec4 aA, aB; attribute vec3 aCor;
          varying float vA; varying vec3 vCor; varying float vR;
          void main(){
            float t = fract(aA.x + uTempo * (aB.w > 0.0 ? 0.006 : 0.055));
            vec3 p = position;
            float jx = sin(aA.y * 40.0 + uTempo * 0.5), jz = cos(aA.y * 63.0 + uTempo * 0.42);
            float vida, tam;
            if (aB.w > 0.0) {
              float g = t * 6.2831 + aA.y * 0.6;
              float r = aB.w * (0.75 + 0.6 * aA.y);
              p += vec3(cos(g) * r, (aA.y - 0.5) * aA.z, sin(g) * r * 0.9);
              vida = 0.7 + 0.3 * jx; tam = aA.w * (0.7 + 0.7 * aA.y);
            } else {
              p.y += t * aA.z;
              p.xz += aB.xy * t * t * aA.z + vec2(jx, jz) * 0.05 * t * aA.z;
              vida = smoothstep(0.0, 0.08, t) * pow(1.0 - t, 1.3); tam = aA.w * (0.35 + 1.5 * t);
            }
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = tam * uAltura / -mv.z;
            vA = vida * aB.z * smoothstep(0.75, 1.0, uErgue); vCor = aCor; vR = aA.y;
          }`,
        fragmentShader: /* glsl */ `
          varying float vA; varying vec3 vCor; varying float vR;
          void main(){
            vec2 q = gl_PointCoord - 0.5;
            float d = length(q * (1.0 + 0.25 * sin(atan(q.y, q.x) * 3.0 + vR * 20.0)));
            float a = smoothstep(0.5, 0.05, d);
            gl_FragColor = vec4(vCor * (0.75 + 0.4 * (0.5 - q.y)), a * a * vA);
          }`,
        transparent: true,
        depthWrite: false,
        blending: NormalBlending,
      }),
    [u],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((s) => void (mat.uniforms.uAltura.value = s.size.height * s.viewport.dpr * 1.45));
  return <points geometry={geo} material={mat} frustumCulled={false} raycast={() => null} />;
}

// ------------------------------------------------ coisas que andam

/** peça solta feita com o mesmo construtor: base na origem, sem onda própria */
function usePeca(planta: Planta, u: Uniformes, obra: (c: Construtor) => void) {
  const peca = useMemo(() => {
    const c = new Construtor({ ...planta, altura: () => 0 });
    c.em(planta.w / 2, planta.h / 2);
    obra(c);
    // de pé desde sempre: quem controla a entrada é a escala do grupo
    const { m } = materialMaquete({ ...u, uErgue: { value: 1 }, uPulso: { value: u.uPulso.value.clone().set(0, 0, 0, 0) } });
    return { g: geometriaDe(c.malha()), m };
    // a obra é constante por componente
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planta, u]);
  useEffect(
    () => () => {
      peca.g.dispose();
    },
    [peca],
  );
  return peca;
}

const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** O trem sai da estação e some onde o desenho dos trilhos termina; depois volta de lá. */
export function Trem({ planta, u }: { planta: Planta; u: Uniformes }) {
  const curva = useMemo(() => {
    const pts = (planta.trilhos ?? []).map(([x, y]) => ponto(planta, x, y, 1.4));
    return new CatmullRomCurve3(pts, false, 'catmullrom', 0.2);
  }, [planta]);
  const loco = usePeca(planta, u, (c) => {
    c.caixa(0, 0, 4, 11, 1.4, { y: 1, tipo: 'liso', cor: COR.tinta }).caixa(0, 3, 4, 4, 6, { y: 2, cor: '#3a2f2a', topo: 'telhado' });
    c.tubo([[0, 4, 1, 1.8], [0, 4, -5, 1.8]], { cor: '#26211e', n: 9 }).torre(0, -4, 0.7, 4, { y: 5, n: 7, r2: 1.1, tipo: 'liso', cor: COR.tinta });
    c.caixa(0, -5.4, 1.3, 0.5, 1.3, { y: 3.4, tipo: 'luz', cor: COR.luz });
  });
  const vagao = usePeca(planta, u, (c) => {
    c.caixa(0, 0, 4, 9.5, 1.2, { y: 1, tipo: 'liso', cor: COR.tinta }).caixa(0, 0, 4, 9, 4.6, { y: 2, cor: '#5a4032' }).caixa(0, 0, 4.4, 9.6, 0.8, { y: 6.6, tipo: 'liso', cor: '#2a2420' });
  });
  const grupos = useRef<(Group | null)[]>([]);
  const { t, p, q } = useMemo(() => ({ t: { v: 0 }, p: new Vector3(), q: new Vector3() }), []);
  const total = useMemo(() => curva.getLength(), [curva]);
  useFrame((_, dt) => {
    t.v = (t.v + Math.min(dt, 0.1)) % 40;
    // 0-9 parado · 9-21 parte · 21-26 fora do papel · 26-40 volta de ré
    const f = t.v < 9 ? 0 : t.v < 21 ? suave(9, 22, t.v) ** 1.3 : t.v < 26 ? 1 : 1 - suave(25, 40, t.v);
    const passo = (11 * planta.u) / total;
    grupos.current.forEach((g, i) => {
      if (!g) return;
      const s = f * (1 + passo * 4) + passo * (2.6 - i);
      const k = Math.min(0.999, Math.max(0.001, s));
      curva.getPointAt(k, p);
      curva.getTangentAt(k, q);
      g.position.copy(p);
      g.rotation.y = Math.atan2(-q.x, -q.z);
      // no fim da linha o vagão volta a ser papel: achata até sumir
      const vivo = (1 - suave(0.9, 1, s)) * suave(0.85, 1, u.uErgue.value);
      g.scale.set(1, Math.max(0.001, vivo), 1);
      g.visible = vivo > 0.01;
    });
  });
  const pecas = [loco, vagao, vagao, vagao];
  return (
    <>
      {pecas.map((peca, i) => (
        <group key={i} ref={(g) => void (grupos.current[i] = g)}>
          <mesh geometry={peca.g} material={peca.m} raycast={() => null} />
        </group>
      ))}
    </>
  );
}

const RITMO = 15; // px da arte por segundo
const EMBALO = 2.6; // s para pegar velocidade, e para perder
const PARADA = 4.5; // s na estação
const ENGATE = 9.6; // px entre um carro e o seguinte
const CARROS = 4; // a locomotiva e três vagões
const BAFOS = 20;
const VIDA = 4.2; // s de uma baforada

/** Os trens de Sorvine dão a volta no anel e param em cada estação. Tudo sai do relógio: dois trens nunca se alcançam. */
export function Trens({ planta, u }: { planta: Planta; u: Uniformes }) {
  const linhas = useMemo(() => (planta.ferrovias ?? []).filter((f) => f.fechada && !f.corte).map((f) => {
    const linha = linhaDe(planta, f);
    const { paradas, total } = linha;
    const trechos = paradas.map((de, i) => {
      const l = (paradas[i + 1] ?? paradas[0] + total) - de;
      return { de, l, dura: l / RITMO + EMBALO };
    });
    const volta = trechos.reduce((s, t) => s + t.dura + PARADA, 0);
    /** onde está a frente do trem no instante t */
    const onde = (t0: number) => {
      let t = ((t0 % volta) + volta) % volta;
      for (const { de, l, dura } of trechos) {
        if (t < PARADA) return de;
        t -= PARADA;
        if (t < dura) return de + (t < EMBALO ? (RITMO * t * t) / (2 * EMBALO) : t < dura - EMBALO ? RITMO * (t - EMBALO / 2) : l - (RITMO * (dura - t) ** 2) / (2 * EMBALO));
        t -= dura;
      }
      return paradas[0];
    };
    return { linha, volta, onde };
  }), [planta]);
  const trens = useMemo(() => linhas.flatMap((l) => [0, 0.5].map((f) => ({ ...l, atraso: f * l.volta }))), [linhas]);

  const loco = usePeca(planta, u, (c) => {
    c.caixa(0, 0, 3.4, 8.6, 1.1, { y: 0.3, tipo: 'liso', cor: COR.tinta }).caixa(0, 2.6, 3.6, 3.2, 4.4, { y: 1.2, cor: '#7a2a28', topo: 'telhado', corTopo: '#26211e' });
    c.tubo([[0, 3, 1.4, 1.5], [0, 3, -4.2, 1.5], [0, 3, -4.4, 0.05]], { cor: '#3a3330', n: 9 }).torre(0, -3.1, 0.55, 2.4, { y: 4, n: 7, r2: 1, tipo: 'liso', cor: COR.tinta });
    c.caixa(0, -4.6, 1.2, 0.5, 1.2, { y: 2.4, tipo: 'luz', cor: COR.luz });
  });
  const vagao = usePeca(planta, u, (c) => {
    c.caixa(0, 0, 3.4, 8.4, 1, { y: 0.3, tipo: 'liso', cor: COR.tinta }).caixa(0, 0, 3.5, 7.8, 3.4, { y: 1.2, cor: '#8a5a3c' }).caixa(0, 0, 3.9, 8.4, 0.6, { y: 4.6, tipo: 'liso', cor: '#3a322c' });
    // a fileira de janelas acesas
    for (const l of [-1, 1]) for (const z of [-2.7, -0.9, 0.9, 2.7]) c.caixa(l * 1.72, z, 0.2, 0.9, 1.1, { y: 2.5, tipo: 'luz', cor: COR.luz });
  });

  const { geo, mat } = useMemo(() => {
    const g = new BufferGeometry();
    const n = trens.length * (BAFOS + 1);
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    // idade (0..1) da baforada; -1 é a luz da frente
    g.setAttribute('aIdade', new BufferAttribute(new Float32Array(n), 1));
    const m = new ShaderMaterial({
      uniforms: { uErgue: u.uErgue, uTempo: u.uTempo, uAltura: { value: 900 } },
      vertexShader: /* glsl */ `uniform float uAltura; attribute float aIdade; varying float vI;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vI = aIdade;
          gl_PointSize = (aIdade < 0.0 ? 0.24 : 0.045 + 0.15 * aIdade) * uAltura / -mv.z; }`,
      // alfa pré-multiplicado: a fumaça cobre e a luz soma, no mesmo desenho
      fragmentShader: /* glsl */ `uniform float uErgue; varying float vI;
        void main(){
          float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
          vec4 c = vI < 0.0 ? vec4(vec3(1.0, 0.70, 0.36) * a * a * 0.7, 0.0) : vec4(vec3(0.60, 0.57, 0.51), 1.0) * a * 0.72 * smoothstep(0.0, 0.06, vI) * pow(1.0 - vI, 1.4);
          gl_FragColor = c * smoothstep(0.9, 1.0, uErgue);
        }`,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
    });
    return { geo: g, mat: m };
  }, [trens, u]);
  useEffect(() => () => geo.dispose(), [geo]);

  const grupos = useRef<(Group | null)[]>([]);
  const aux = useMemo(() => ({ a: { x: 0, y: 0, h: 0 } as Lugar, b: { x: 0, y: 0, h: 0 } as Lugar }), []);
  useFrame((s) => {
    // quem pediu menos movimento vê os trens parados na linha
    const agora = live.reducedMotion ? 0 : s.clock.elapsedTime;
    const { a, b } = aux;
    const [w2, h2] = [planta.w / 2, planta.h / 2];
    const vivo = suave(0.85, 1, u.uErgue.value);
    mat.uniforms.uAltura.value = s.size.height * s.viewport.dpr * 1.45;
    const pos = geo.getAttribute('position') as BufferAttribute;
    const idade = geo.getAttribute('aIdade') as BufferAttribute;
    trens.forEach(({ linha, onde, atraso }, i) => {
      const t = agora + atraso;
      // o meio do trem, e não a frente, para na estação
      const frente = onde(t) + ((CARROS - 1) / 2) * ENGATE;
      for (let k = 0; k < CARROS; k++) {
        const g = grupos.current[i * CARROS + k];
        if (!g) continue;
        // apoiado em dois pontos do trilho: vira e inclina como um carro de verdade
        linha.em(frente - k * ENGATE + 2.8, a);
        linha.em(frente - k * ENGATE - 2.8, b);
        const [dx, dh, dz] = [(a.x - b.x) * planta.u, a.h - b.h, (a.y - b.y) * planta.u];
        g.position.set(((a.x + b.x) / 2 - w2) * planta.u, (a.h + b.h) / 2, ((a.y + b.y) / 2 - h2) * planta.u);
        g.rotation.set(Math.atan2(dh, Math.hypot(dx, dz)), Math.atan2(-dx, -dz), 0, 'YXZ');
        g.scale.set(1, Math.max(0.001, vivo), 1);
        g.visible = vivo > 0.01;
        if (k === 0) {
          const j = i * (BAFOS + 1) + BAFOS;
          linha.em(frente + 5.4, a);
          pos.setXYZ(j, (a.x - w2) * planta.u, a.h + 3 * planta.u, (a.y - h2) * planta.u);
          idade.setX(j, -1);
        }
      }
      for (let k = 0; k < BAFOS; k++) {
        // cada baforada nasce onde a chaminé estava e fica para trás
        const v = (t / VIDA + k / BAFOS) % 1;
        const j = i * (BAFOS + 1) + k;
        linha.em(onde(t - (live.reducedMotion ? 0 : v * VIDA)) + ((CARROS - 1) / 2) * ENGATE + 3.1, a);
        const solta = Math.sin(k * 7.3) * 0.03 * v;
        pos.setXYZ(j, (a.x - w2) * planta.u + v * v * 0.12 + solta, a.h + 0.07 + 0.3 * v ** 0.75, (a.y - h2) * planta.u - v * v * 0.05 + solta);
        idade.setX(j, v);
      }
    });
    pos.needsUpdate = true;
    idade.needsUpdate = true;
  });
  return (
    <>
      {trens.flatMap((_, i) =>
        Array.from({ length: CARROS }, (_, k) => {
          const peca = k ? vagao : loco;
          return (
            <group key={`${i}-${k}`} ref={(g) => void (grupos.current[i * CARROS + k] = g)}>
              <mesh geometry={peca.g} material={peca.m} raycast={() => null} />
            </group>
          );
        }),
      )}
      <points geometry={geo} material={mat} frustumCulled={false} raycast={() => null} />
    </>
  );
}

/** Barcos no lago: balançam e derivam devagar. */
/** `pontos`: x, y (px) e giro. Com `volta` (px) o barco navega em círculo em vez de balançar no lugar; `tam` aumenta o casco. */
export function Barcos({ planta, u, pontos, volta = 0, tam = 1 }: { planta: Planta; u: Uniformes; pontos: [number, number, number][]; volta?: number; tam?: number }) {
  const peca = usePeca(planta, u, (c) => {
    c.tubo([[-6, 1.6, 0, 0.3], [-3, 0.6, 0, 1.9], [3, 0.6, 0, 1.9], [6, 1.8, 0, 0.3]], { cor: COR.madeira, n: 6 });
    c.torre(0, 0, 0.35, 11, { y: 0, n: 4, tipo: 'liso', cor: COR.madeira }).face([[0.2, 3, 0.2], [5, 3.4, 1.4], [0.2, 10.5, 0.2]], { tipo: 'liso', cor: COR.osso });
    c.face([[5, 3.4, 1.4], [0.2, 3, 0.2], [0.2, 10.5, 0.2]], { tipo: 'liso', cor: COR.osso }).caixa(-3.4, 0, 0.9, 0.9, 1.1, { y: 2.4, tipo: 'luz', cor: COR.luz });
  });
  const g = useRef<(Group | null)[]>([]);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    pontos.forEach(([x, y, giro], i) => {
      const o = g.current[i];
      if (!o) return;
      o.position.set((x - planta.w / 2) * planta.u + Math.sin(t * 0.07 + i * 2) * 0.16, 0.012 + Math.sin(t * 0.9 + i) * 0.006, (y - planta.h / 2) * planta.u + Math.cos(t * 0.05 + i) * 0.1);
      o.rotation.set(Math.sin(t * 0.8 + i) * 0.05, giro + Math.sin(t * 0.06 + i) * 0.5, Math.sin(t * 1.1 + i * 3) * 0.06);
      if (volta) {
        const a = giro + t * 0.035 * (i % 2 ? 1 : -1);
        o.position.x += Math.cos(a) * volta * planta.u;
        o.position.z += Math.sin(a) * volta * planta.u * 0.6;
        o.rotation.y = Math.atan2(-Math.cos(a) * 0.6, -Math.sin(a)) + (i % 2 ? 0 : Math.PI);
      }
      o.scale.setScalar(Math.max(0.001, tam * suave(0.7, 1, u.uErgue.value)));
    });
  });
  return (
    <>
      {pontos.map((_, i) => (
        <group key={i} ref={(o) => void (g.current[i] = o)}>
          <mesh geometry={peca.g} material={peca.m} castShadow raycast={() => null} />
        </group>
      ))}
    </>
  );
}

/** O Cria-Trilhas em ronda sobre a cidade. Escreve a própria posição em `ancora` para o rótulo seguir. */
export function CriaTrilhas({ planta, u, ancora, destaque }: { planta: Planta; u: Uniformes; ancora: Vector3; destaque: boolean }) {
  const peca = usePeca(planta, { ...u, uMarco: { value: -1 } }, (c) => {
    const casco: [number, number, number, number][] = [[-30, 0, 0, 0.5], [-25, 0, 0, 5], [-15, 0, 0, 9], [0, 0, 0, 10.5], [14, 0, 0, 9.4], [24, 0, 0, 6], [31, 0, 0, 1]];
    c.tubo(casco, { tipo: 'telhado', cor: '#8a6f55', n: 12 }).tubo(casco.map(([x, y, z, r]) => [x * 0.9, y + 2.2, z, r * 0.94] as [number, number, number, number]), { cor: COR.osso, n: 12 });
    c.tubo([[-26, -15, 0, 0.8], [-18, -18, 0, 3.4], [4, -19, 0, 4], [18, -17, 0, 3], [30, -13, 0, 0.6]], { cor: '#5b4030', n: 8 }).caixa(-2, 0, 24, 5, 4, { y: -16, cor: '#7a5a42' });
    for (const x of [-16, -4, 8, 18]) for (const z of [-3, 3]) c.tubo([[x, -15, z, 0.3], [x * 0.95, -6, z * 1.6, 0.3]], { cor: COR.tinta, n: 4 });
    for (const [x, y, z, k] of [[-30, 2, 0, 1], [-26, 9, 0, 1.2], [-24, -13, 0, 1]]) {
      const f: [number, number, number][] = [[x, y, z], [x - 15 * k, y + 5 * k, z + 1], [x - 2, y + 7 * k, z]];
      c.face(f, { tipo: 'liso', cor: COR.sangue }).face([f[1], f[0], f[2]], { tipo: 'liso', cor: COR.sangue });
    }
    c.torre(0, 0, 1.6, 6, { y: 12, n: 7, cor: '#7a5a42' }).cone(0, 0, 2.4, 5, { y: 18, n: 7, cor: '#8a6f55' });
    c.caixa(28, 0, 1.6, 1.6, 1.6, { y: -15, tipo: 'luz', cor: COR.luz }).caixa(-8, 2.8, 1.6, 0.6, 1.6, { y: -14, tipo: 'luz', cor: COR.luz });
  });
  const g = useRef<Group>(null);
  useFrame((s) => {
    const t = s.clock.elapsedTime * 0.045 + 0.6;
    const o = g.current;
    if (!o) return;
    const k = suave(0.8, 1, u.uErgue.value);
    // oval folgado sobre os telhados do leste
    const [x, z] = [3.1 + Math.cos(t) * 2.1, 0.2 + Math.sin(t) * 2.7];
    o.position.set(x, 1.75 + Math.sin(s.clock.elapsedTime * 0.4) * 0.05 + (1 - k) * 2, z);
    o.rotation.set(0, Math.atan2(-Math.cos(t) * 2.7, -Math.sin(t) * 2.1), Math.sin(s.clock.elapsedTime * 0.3) * 0.03);
    o.scale.setScalar(Math.max(0.001, k * (destaque ? 1.12 : 1)));
    ancora.set(x, o.position.y + 0.28, z);
  });
  return (
    <group ref={g}>
      <mesh geometry={peca.g} material={peca.m} castShadow raycast={() => null} />
    </group>
  );
}

// ------------------------------------------------ S024: a tempestade na porta da pousada

/** Raios e chuva sobre um ponto, enquanto ele estiver escolhido. */
export function Tempestade({ em, ativa, u }: { em: Vector3; ativa: boolean; u: Uniformes }) {
  const raio = useRef<LineSegments>(null);
  const e = useMemo(() => ({ forca: 0, prox: 0.4, brilho: 0 }), []);
  const nGotas = live.tier === 'high' ? 240 : 110;
  const [gRaio, gChuva, mChuva] = useMemo(() => {
    const a = new BufferGeometry();
    a.setAttribute('position', new BufferAttribute(new Float32Array(3 * 2 * 40), 3));
    const b = new BufferGeometry();
    const pos = new Float32Array(nGotas * 6);
    const sem = new Float32Array(nGotas * 4);
    for (let i = 0; i < nGotas; i++) {
      const [r, g] = [Math.sqrt(Math.random()) * 0.95, Math.random() * Math.PI * 2];
      const [x, z] = [Math.cos(g) * r, Math.sin(g) * r];
      pos.set([x, 0, z, x, 0, z], i * 6);
      const s = Math.random();
      sem.set([s, 0, s, 1], i * 4);
    }
    b.setAttribute('position', new BufferAttribute(pos, 3));
    b.setAttribute('aS', new BufferAttribute(sem, 2));
    const m = new ShaderMaterial({
      uniforms: { uTempo: { value: 0 }, uForca: { value: 0 } },
      vertexShader: /* glsl */ `
        uniform float uTempo; attribute vec2 aS; varying float vA;
        void main(){
          float h = 1.7 * (1.0 - fract(aS.x * 13.0 + uTempo * (1.1 + aS.x * 0.5)));
          vec3 p = position + vec3(0.05 * h, h + aS.y * 0.12, 0.0);
          vA = smoothstep(0.0, 0.2, h) * smoothstep(1.7, 1.2, h);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `uniform float uForca; varying float vA; void main(){ gl_FragColor = vec4(vec3(0.74, 0.80, 0.80), vA * uForca * 0.34); }`,
      transparent: true,
      depthWrite: false,
    });
    return [a, b, m];
  }, [nGotas]);
  useEffect(
    () => () => {
      gRaio.dispose();
      gChuva.dispose();
      mChuva.dispose();
    },
    [gRaio, gChuva, mChuva],
  );
  useFrame((s, dt) => {
    e.forca += ((ativa ? 1 : 0) - e.forca) * Math.min(1, dt * 2.2);
    mChuva.uniforms.uTempo.value = s.clock.elapsedTime;
    mChuva.uniforms.uForca.value = e.forca;
    e.brilho *= Math.exp(-dt * 7);
    e.prox -= dt;
    if (ativa && e.prox <= 0 && !live.reducedMotion) {
      e.prox = 1.6 + Math.random() * 3.2;
      e.brilho = 1;
      const p = gRaio.getAttribute('position') as BufferAttribute;
      let [x, y, z] = [(Math.random() - 0.5) * 0.7, 2.1, (Math.random() - 0.5) * 0.7];
      const [fx, fz] = [(Math.random() - 0.5) * 0.35, 0.12 + Math.random() * 0.2];
      for (let k = 0; k < 40; k++) {
        const ramo = k >= 26;
        if (k === 26) [x, y, z] = [p.getX(20), p.getY(20), p.getZ(20)];
        const passo = ramo ? 0.055 : 2.1 / 26;
        const f = ramo ? 0 : 1 / (26 - k);
        const [nx, ny, nz] = [x + (fx - x) * f + (Math.random() - 0.5) * 0.12, y - passo, z + (fz - z) * f + (Math.random() - 0.5) * 0.12];
        p.setXYZ(k * 2, x, y, z);
        p.setXYZ(k * 2 + 1, nx, ny, nz);
        [x, y, z] = [nx, ny, nz];
      }
      p.needsUpdate = true;
      music.trovao();
    }
    if (raio.current) {
      raio.current.visible = e.brilho > 0.04;
      (raio.current.material as unknown as { opacity: number }).opacity = Math.min(1, e.brilho * 1.6);
    }
    u.uClarao.value.set(em.x, em.z + 0.2, 1.9, e.brilho * 1.5);
  });
  return (
    <group position={em}>
      <lineSegments ref={raio} geometry={gRaio} frustumCulled={false} raycast={() => null}>
        <lineBasicMaterial color="#eafcff" transparent blending={AdditiveBlending} depthWrite={false} />
      </lineSegments>
      <lineSegments geometry={gChuva} material={mChuva} frustumCulled={false} raycast={() => null} />
    </group>
  );
}

/** Nuvens gordas de nanquim, em volta do vulcão do norte, da serra e da torre de Yevh. */
export function Nuvens({ planta, u }: { planta: Planta; u: Uniformes }) {
  const grupos = useMemo(() => {
    const r = (n: number) => Math.abs(Math.sin(n * 91.7) * 4375.5) % 1;
    // x, y, altura (px), tamanho, quantas bolas
    const lista: [number, number, number, number, number][] = [
      [1130, 62, 118, 1.25, 9], [1205, 92, 104, 1.1, 8], [1262, 48, 138, 1.35, 9], [1320, 88, 116, 1, 7], [1176, 24, 150, 0.9, 6], [1352, 22, 140, 0.7, 5],
      [62, 440, 118, 0.42, 6], [80, 486, 104, 0.34, 5], [40, 484, 96, 0.36, 5], [250, 214, 150, 0.8, 7], [345, 262, 134, 0.6, 6],
    ];
    return lista.map(([x, y, alt, tam, n], i) => {
      const bolas = Array.from({ length: n }, (_, k) => {
        const g = new SphereGeometry(1, 11, 8);
        const raio = tam * 0.24 * (0.6 + 0.7 * r(i * 13 + k));
        const f = k / (n - 1) - 0.5;
        g.scale(raio * 1.25, raio * 0.72, raio);
        g.translate(f * tam * 0.85, (0.25 - f * f) * tam * 0.36 + r(i + k * 7) * 0.05, (r(k * 3 + i) - 0.5) * tam * 0.34);
        return g;
      });
      const g = mergeGeometries(bolas);
      bolas.forEach((b) => b.dispose());
      return { g, em: ponto(planta, x, y, alt, 0), i };
    });
  }, [planta]);
  const mat = useMemo(() => {
    const m = new MeshLambertMaterial({ color: '#8f8a7e', transparent: true });
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
float bN = 1.0 - abs(dot(normalize(vViewPosition), normal));
diffuseColor.rgb *= 1.0 - 0.8 * smoothstep(0.66, 0.95, bN); // contorno de tinta
diffuseColor.a *= 0.94;`,
      );
    };
    m.customProgramCacheKey = () => 'selderom-nuvem';
    return m;
  }, []);
  useEffect(() => () => grupos.forEach((g) => g.g.dispose()), [grupos]);
  const refs = useRef<(Mesh | null)[]>([]);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    const k = suave(0.72, 1, u.uErgue.value);
    mat.opacity = k;
    refs.current.forEach((o, i) => {
      if (!o) return;
      const { em } = grupos[i];
      o.visible = k > 0.01;
      o.position.set(em.x + Math.sin(t * 0.05 + i * 1.7) * 0.22, em.y + Math.sin(t * 0.21 + i) * 0.03 + (1 - k) * 0.6, em.z + Math.cos(t * 0.04 + i) * 0.08);
    });
  });
  return (
    <>
      {grupos.map((g, i) => (
        <mesh key={i} ref={(o) => void (refs.current[i] = o)} geometry={g.g} material={mat} castShadow raycast={() => null} />
      ))}
    </>
  );
}

/** Lanternas de caravana: pontos de luz que vão e voltam pelas estradas. */
export function Caravanas({ planta, u }: { planta: Planta; u: Uniformes }) {
  const { geo, curvas } = useMemo(() => {
    const cs = planta.ruas.map((r) => new CatmullRomCurve3(r.pts.map(([x, y]) => ponto(planta, x, y, 2.4)), false, 'catmullrom', 0.4));
    const lista = cs.flatMap((c) => {
      const l = c.getLength();
      return Array.from({ length: Math.max(1, Math.round(l / 1.6)) }, (_, k) => ({ c, l, k }));
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(lista.length * 3), 3));
    return { geo: g, curvas: lista };
  }, [planta]);
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uErgue: u.uErgue, uTempo: u.uTempo, uAltura: { value: 900 } },
        vertexShader: /* glsl */ `uniform float uAltura, uTempo; varying float vP;
          void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = 0.16 * uAltura / -mv.z; vP = 0.8 + 0.2 * sin(uTempo * 5.0 + position.x * 30.0); }`,
        fragmentShader: /* glsl */ `uniform float uErgue; varying float vP;
          void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(1.0, 0.70, 0.36) * (a * a * 0.55 + smoothstep(0.12, 0.05, d)), 1.0) * vP * smoothstep(0.9, 1.0, uErgue); }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [u],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  const v = useMemo(() => new Vector3(), []);
  useFrame((s) => {
    mat.uniforms.uAltura.value = s.size.height * s.viewport.dpr * 1.45;
    const pos = geo.getAttribute('position') as BufferAttribute;
    curvas.forEach(({ c, l, k }, i) => {
      const f = (s.clock.elapsedTime * 0.05 + k * 1.9 + i * 0.37) / l;
      const ida = f % 2;
      c.getPoint(ida > 1 ? 2 - ida : ida, v);
      pos.setXYZ(i, v.x, v.y, v.z);
    });
    pos.needsUpdate = true;
  });
  return <points geometry={geo} material={mat} frustumCulled={false} raycast={() => null} />;
}

/** Bandos de pássaros: um V de duas asas por instância, tudo no vertex shader. */
export function Passaros({ u, bandos }: { u: Uniformes; bandos: [number, number, number, number][] }) {
  const geo = useMemo(() => {
    const por = 11;
    const n = bandos.length * por;
    const [pos, a, b] = [new Float32Array(n * 18), new Float32Array(n * 24), new Float32Array(n * 24)];
    const asa = [0, 0, -1, 0, 0, 0.5, 1, 1, 0.5, 0, 0, 0.5, 0, 0, -1, -1, 1, 0.5]; // y = 1 marca a ponta da asa
    bandos.forEach((q, i) => {
      for (let k = 0; k < por; k++) {
        const j = i * por + k;
        pos.set(asa, j * 18);
        const fila = Math.ceil(k / 2) * (k % 2 ? 1 : -1);
        for (let m = 0; m < 6; m++) {
          a.set(q, (j * 6 + m) * 4);
          b.set([fila * 0.075 + Math.sin(j * 7.1) * 0.03, -Math.abs(fila) * 0.075 + Math.cos(j * 5.3) * 0.03, j * 1.3, i], (j * 6 + m) * 4);
        }
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aA', new BufferAttribute(a, 4));
    g.setAttribute('aB', new BufferAttribute(b, 4));
    return g;
  }, [bandos]);
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uTempo: u.uTempo, uErgue: u.uErgue },
        // aA: centro x, z, altura, raio do voo · aB: lugar no bando, fase da asa, bando
        vertexShader: /* glsl */ `uniform float uTempo; attribute vec4 aA, aB;
          void main(){
            float g = uTempo * 0.11 * (mod(aB.w, 2.0) < 0.5 ? 1.0 : -1.0) + aB.w * 2.1;
            float s = mod(aB.w, 2.0) < 0.5 ? 1.0 : -1.0;
            vec2 fr = vec2(-sin(g), cos(g)) * s, ld = vec2(cos(g), sin(g));
            float bate = sin(uTempo * 7.0 + aB.z) * 0.6 + 0.15;
            vec3 p = vec3(position.x * 0.034, position.y * bate * 0.028, -position.z * 0.018);
            vec2 c = aA.xy + ld * aA.w * vec2(1.0, 0.7) + ld * (aB.x + p.x) + fr * (aB.y + p.z);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(c.x, aA.z + p.y + 0.05 * sin(uTempo * 0.6 + aB.w), c.y, 1.0);
          }`,
        fragmentShader: /* glsl */ `uniform float uErgue; void main(){ gl_FragColor = vec4(0.40, 0.38, 0.34, 0.85 * smoothstep(0.9, 1.0, uErgue)); }`,
        transparent: true,
        side: DoubleSide,
      }),
    [u],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={mat} frustumCulled={false} raycast={() => null} />;
}
