import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, Mesh, ShaderMaterial, SphereGeometry, Vector2 } from 'three';
import { live } from '../../store';
import { noise3 } from '../glsl';
import { fxWeight, halfExtents, mouseAt, type FxProps } from './common';
import { MouseMotion, createField, edgeBiased, frameGlsl, makeFrame, sideOf, tierScale, updateFrame } from './frame';

/**
 * Paimon: fumaça rubro-negra subindo do abismo, com centelhas, e uma pérola negra
 * que flutua e é atraída pelo cursor.
 */
export function HellSmoke({ id, accent, trail }: FxProps) {
  const { size } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  const smokeMesh = useRef<Mesh>(null);
  const pearlMesh = useRef<Mesh>(null);
  const frame = useMemo(makeFrame, []);
  const side = useMemo(() => sideOf(id), [id]);
  const motion = useMemo(() => new MouseMotion(), []);
  const NS = Math.round(520 * tierScale());

  const smoke = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uAspect: { value: 1 },
          uExt: { value: new Vector2(1, 1) },
          uTrail: { value: trail.texture },
          uAccent: { value: new Color(accent) },
          uWeight: { value: 0 },
          uArch: { value: frame.arch },
          uBox: { value: frame.box },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime, uAspect, uWeight;
          uniform vec2 uExt;
          uniform sampler2D uTrail;
          uniform vec3 uAccent;
          varying vec2 vUv;
          ${noise3}
          ${frameGlsl}
          float fbm(vec3 p){
            float a = 0.5, s = 0.0;
            for (int i = 0; i < 4; i++){ s += a * snoise(p); p *= 2.05; a *= 0.5; }
            return s;
          }
          // versão de 2 oitavas: só para torcer o domínio (o detalhe fino vem do fbm final)
          float fbm2(vec3 p){ return 0.5 * snoise(p) + 0.25 * snoise(p * 2.05); }
          void main(){
            vec2 uv = vUv;
            vec2 pn = (uv - 0.5) * vec2(uAspect, 1.0);
            vec2 pw = (uv - 0.5) * 2.0 * uExt;
            vec4 tr = texture2D(uTrail, uv);
            float t = uTime;
            // a fumaça sobe; o gesto do mouse a empurra
            vec3 q = vec3(pn * 1.5 - tr.gb * 0.5, t * 0.07);
            q.y -= t * 0.14;
            // 8 ruídos por pixel em vez de 12: a fumaça cobre a tela toda e pesava no Paimon
            float w1 = fbm2(q + 2.7);
            float n = fbm(q + vec3(w1 * 0.9, fbm2(q * 1.3 - 4.1) * 0.7, 0.0));
            float bottom = pow(clamp(1.0 - uv.y, 0.0, 1.0), 1.5);
            float edge = smoothstep(0.2, 0.95, length(pn * vec2(0.8, 1.05)));
            float dens = clamp(n * 0.55 + 0.5 + bottom * 1.0 + edge * 0.5 - 0.62, 0.0, 1.0);
            dens = smoothstep(0.02, 0.75, dens) * frameMask(pw);
            // brasa por baixo da fumaça: mais quente no fundo e onde passa o cursor
            float heat = bottom * smoothstep(-0.1, 0.6, n) * 0.95 + tr.r * 0.8;
            vec3 col = mix(vec3(0.03, 0.0, 0.01), uAccent * 0.62, clamp(heat * (1.0 - dens * 0.35), 0.0, 1.0));
            float a = dens * 0.88 + heat * 0.18 * frameMask(pw);
            gl_FragColor = vec4(col, a * uWeight);
          }
        `,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    [accent, trail, frame],
  );

  const sparks = useMemo(() => createField(NS + 1, { color: accent, hot: '#ffb3a0', additive: true, frame }), [NS, accent, frame]);

  const pearlGeo = useMemo(() => new SphereGeometry(0.26, 36, 24), []);
  const pearl = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uAccent: { value: new Color(accent) }, uWeight: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec3 vN, vV;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * normal);
            vV = -mv.xyz;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uAccent;
          uniform float uWeight;
          varying vec3 vN, vV;
          void main(){
            vec3 N = normalize(vN), V = normalize(vV);
            float nv = clamp(dot(N, V), 0.0, 1.0);
            float fres = pow(1.0 - nv, 3.0);
            vec3 L = normalize(vec3(-0.45, 0.7, 0.75));
            float spec = pow(max(dot(reflect(-L, N), V), 0.0), 70.0);
            float spec2 = pow(max(dot(reflect(-normalize(vec3(0.6, -0.4, 0.5)), N), V), 0.0), 40.0);
            // luz rubra de contorno vinda de baixo e do lado
            float rim = pow(1.0 - nv, 2.2) * (0.35 + 0.65 * clamp(dot(N, normalize(vec3(0.8, -0.5, 0.0))) * 0.5 + 0.5, 0.0, 1.0));
            vec3 col = vec3(0.012, 0.008, 0.01) + uAccent * rim * 1.5 + vec3(0.95, 0.9, 0.85) * spec * 0.9 + uAccent * spec2 * 0.5 + uAccent * fres * 0.12;
            gl_FragColor = vec4(col, uWeight);
          }
        `,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    [accent],
  );

  useEffect(
    () => () => {
      smoke.dispose();
      sparks.dispose();
      pearlGeo.dispose();
      pearl.dispose();
    },
    [smoke, sparks, pearlGeo, pearl],
  );

  const sim = useMemo(() => {
    const a = (n: number) => new Float32Array(n);
    return {
      t: 0,
      ready: false,
      x: a(NS), y: a(NS), vx: a(NS), vy: a(NS), ph: a(NS), sz: a(NS), life: a(NS),
      px: 0, py: 0, pvx: 0, pvy: 0,
      spawn(i: number, initial: boolean, ew: number, eh: number) {
        this.x[i] = edgeBiased() * ew;
        this.y[i] = initial ? (Math.random() * 2 - 1) * eh : -eh - Math.random() * 0.4;
        this.vx[i] = 0;
        this.vy[i] = 0.5 + Math.random() * 1.1;
        this.ph[i] = Math.random() * 6.283;
        this.sz[i] = 0.03 + Math.pow(Math.random(), 2) * 0.07;
        this.life[i] = Math.random();
      },
    };
  }, [NS]);

  useFrame((_, rawDt) => {
    const w = fxWeight[id] ?? 0;
    const sm = smokeMesh.current;
    const pm = pearlMesh.current;
    if (!sm || !pm) return;
    sm.visible = pm.visible = sparks.points.visible = w > 0.01;
    if (w <= 0.01) return;
    const rm = live.reducedMotion;
    const dt = Math.min(rawDt, 0.05) * (rm ? 0.35 : 1);
    const aspect = size.width / size.height;
    const e = halfExtents(0, aspect);
    updateFrame(frame, side, size.width, size.height, e.h);
    sm.scale.set(e.w * 2, e.h * 2, 1);
    sim.t += dt;
    const t = sim.t;
    const u = smoke.uniforms;
    u.uTime.value = t;
    u.uAspect.value = aspect;
    u.uExt.value.set(e.w, e.h);
    u.uTrail.value = trail.texture;
    u.uWeight.value = w;
    pearl.uniforms.uWeight.value = w;
    sparks.setPixels(size.height, dpr);
    sparks.mat.uniforms.uWeight.value = w;

    const m = mouseAt(0, aspect);
    motion.update(m.x, m.y, rawDt);
    const mx = m.x;
    const my = m.y;
    const gust = rm ? 0 : 1;
    if (!sim.ready) {
      for (let i = 0; i < NS; i++) sim.spawn(i, true, e.w, e.h);
      sim.px = -side * e.w * 0.5;
      sim.py = e.h * 0.2;
      sim.ready = true;
    }

    // centelhas: sobem tortas; o cursor as sopra
    const P = sparks.pos;
    const R2 = 1.6 * 1.6;
    for (let i = 0; i < NS; i++) {
      const ph = sim.ph[i];
      sim.vx[i] += (Math.sin(t * 1.1 + ph) * 0.5 - sim.vx[i] * 1.0) * dt;
      const dx = sim.x[i] - mx;
      const dy = sim.y[i] - my;
      const f = Math.exp(-(dx * dx + dy * dy) / R2);
      sim.vx[i] += motion.vx * f * 0.08 * gust;
      sim.vy[i] += motion.vy * f * 0.08 * gust;
      sim.vy[i] += (0.9 - sim.vy[i]) * dt * 0.6;
      sim.x[i] += sim.vx[i] * dt;
      sim.y[i] += sim.vy[i] * dt;
      sim.life[i] += dt * 0.12;
      if (sim.y[i] > e.h + 0.3 || sim.life[i] > 1.2) {
        sim.spawn(i, false, e.w, e.h);
        sim.life[i] = 0;
      }
      const yn = (sim.y[i] + e.h) / (2 * e.h);
      const flick = 0.5 + 0.5 * Math.sin(t * (6 + (ph % 4) * 2) + ph * 2.7);
      sparks.alpha[i] = Math.min(1, (1 - Math.min(1, Math.max(0, (yn - 0.4) / 0.6))) * Math.min(1, (sim.y[i] + e.h) / 0.4) * (0.35 + 0.65 * flick) * (1 + f * 0.8));
      sparks.heat[i] = 0.2 + 0.5 * (1 - yn) + f * 0.3;
      sparks.size[i] = sim.sz[i] * (0.8 + 0.4 * flick);
      P[i * 3] = sim.x[i];
      P[i * 3 + 1] = sim.y[i];
      P[i * 3 + 2] = 0;
    }

    // pérola: vaga pela tela fora do retrato; o cursor a atrai e ela gira ao redor dele
    let tx = Math.sin(t * 0.17) * e.w * 0.9;
    let ty = Math.sin(t * 0.23 + 1) * e.h * 0.75;
    const adx = (tx - frame.arch.x) / frame.arch.z;
    const ady = (ty - frame.arch.y) / frame.arch.w;
    const ad = Math.sqrt(adx * adx + ady * ady);
    if (ad < 1.15) {
      const k = 1.15 / Math.max(ad, 0.05);
      tx = frame.arch.x + adx * k * frame.arch.z;
      ty = frame.arch.y + ady * k * frame.arch.w;
    }
    const attract = live.mouse.moved && !rm ? 0.85 : 0;
    const gx = tx + (mx + Math.cos(t * 1.6) * 0.62 - tx) * attract;
    const gy = ty + (my + Math.sin(t * 1.6) * 0.62 - ty) * attract;
    const kS = 3.2 + attract * 3;
    sim.pvx += ((gx - sim.px) * kS - sim.pvx * 3.8) * dt;
    sim.pvy += ((gy - sim.py) * kS - sim.pvy * 3.8) * dt;
    sim.px += sim.pvx * dt;
    sim.py += sim.pvy * dt;
    pm.position.set(sim.px, sim.py, 1);
    // halo rubro fraco sob a pérola
    const hi = NS;
    P[hi * 3] = sim.px;
    P[hi * 3 + 1] = sim.py;
    P[hi * 3 + 2] = 0.5;
    sparks.size[hi] = 1.1;
    sparks.alpha[hi] = 0.16 + 0.04 * Math.sin(t * 2);
    sparks.heat[hi] = 0;
    sparks.commit();
  });

  return (
    <group>
      <mesh ref={smokeMesh} material={smoke} renderOrder={10}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <primitive object={sparks.points} />
      <mesh ref={pearlMesh} geometry={pearlGeo} material={pearl} renderOrder={14} />
    </group>
  );
}
