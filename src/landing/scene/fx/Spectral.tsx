import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, InstancedBufferAttribute, InstancedMesh, Mesh, Object3D, ShaderMaterial, SphereGeometry, Vector2 } from 'three';
import { live } from '../../store';
import { noise3 } from '../glsl';
import { fxWeight, halfExtents, mouseAt, type FxProps } from './common';
import { MouseMotion, createField, edgeBiased, frameGlsl, frameMask, makeFrame, sideOf, tierScale, updateFrame } from './frame';

const BOW_ARC = 140;
const BOW_STRING = 46;
const BOW = BOW_ARC + BOW_STRING;

/**
 * Ophilia: névoa de sonho, bolhas translúcidas que boiam devagar e um arco
 * espectral (o coelho Tito) feito de partículas, que segue o cursor com atraso.
 * Tudo calmo: ela dorme.
 */
export function Spectral({ id, accent, trail }: FxProps) {
  const { size } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  const mist = useRef<Mesh>(null);
  const bubbles = useRef<InstancedMesh>(null);
  const frame = useMemo(makeFrame, []);
  const side = useMemo(() => sideOf(id), [id]);
  const motion = useMemo(() => new MouseMotion(), []);
  const NB = Math.round(20 * tierScale());
  const NM = Math.round(280 * tierScale());

  const mistMat = useMemo(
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
            for (int i = 0; i < 4; i++){ s += a * snoise(p); p *= 2.0; a *= 0.5; }
            return s;
          }
          void main(){
            vec2 pn = (vUv - 0.5) * vec2(uAspect, 1.0);
            vec2 pw = (vUv - 0.5) * 2.0 * uExt;
            vec4 tr = texture2D(uTrail, vUv);
            float t = uTime * 0.05;
            vec3 q = vec3(pn * 1.2 - tr.gb * 0.4, t);
            q.y -= t * 0.8;
            float n = fbm(q + vec3(fbm(q + 5.2) * 0.8, 0.0, 0.0));
            float edge = smoothstep(0.15, 0.95, length(pn * vec2(0.8, 1.0)));
            float bottom = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.0);
            float dens = clamp(n * 0.6 + 0.42 + edge * 0.45 + bottom * 0.3 - 0.55, 0.0, 1.0);
            dens = smoothstep(0.0, 0.8, dens) * frameMask(pw);
            // a névoa se abre e clareia perto do cursor
            float lit = tr.r * 0.6 + smoothstep(0.35, 0.9, n) * 0.25;
            vec3 col = mix(uAccent * 0.28, mix(uAccent, vec3(0.93, 0.91, 0.86), 0.45), clamp(lit, 0.0, 1.0));
            float a = dens * 0.42 * (1.0 - tr.r * 0.35) + tr.r * 0.1 * frameMask(pw);
            gl_FragColor = vec4(col, a * uWeight);
          }
        `,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    [accent, trail, frame],
  );

  const bubbleGeo = useMemo(() => {
    const g = new SphereGeometry(1, 28, 20);
    g.setAttribute('aGlow', new InstancedBufferAttribute(new Float32Array(NB), 1));
    return g;
  }, [NB]);
  const bubbleMat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uAccent: { value: new Color(accent) }, uWeight: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute float aGlow;
          varying vec3 vN, vV;
          varying float vG;
          void main(){
            mat4 m = modelViewMatrix * instanceMatrix;
            vec4 mv = m * vec4(position, 1.0);
            vN = normalize(mat3(m) * normal);
            vV = -mv.xyz;
            vG = aGlow;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uAccent;
          uniform float uWeight;
          varying vec3 vN, vV;
          varying float vG;
          void main(){
            vec3 N = normalize(vN), V = normalize(vV);
            float nv = clamp(dot(N, V), 0.0, 1.0);
            float rim = pow(1.0 - nv, 2.4);
            // reflexo da janela e contra-reflexo fraco do lado oposto
            float spec = pow(max(dot(reflect(-normalize(vec3(-0.5, 0.7, 0.6)), N), V), 0.0), 40.0);
            float spec2 = pow(max(dot(reflect(-normalize(vec3(0.6, -0.5, 0.4)), N), V), 0.0), 25.0) * 0.35;
            vec3 bone = vec3(0.93, 0.91, 0.86);
            vec3 col = mix(uAccent, bone, rim * 0.5 + spec);
            float a = rim * 0.45 + (spec + spec2) * 0.8 + 0.035 + vG * (0.1 + rim * 0.55 + (1.0 - rim) * 0.12);
            gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uWeight);
          }
        `,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    [accent],
  );

  const field = useMemo(() => createField(NM, { color: accent, hot: '#eafffb', additive: true, frame }), [NM, accent, frame]);
  // o arco ignora quase toda a máscara: é a resposta ao cursor e precisa aparecer sobre o retrato e o texto
  const bow = useMemo(() => createField(BOW, { color: accent, hot: '#eafffb', additive: true, frame, maskAmount: 0.3 }), [accent, frame]);

  useEffect(
    () => () => {
      mistMat.dispose();
      bubbleGeo.dispose();
      bubbleMat.dispose();
      field.dispose();
      bow.dispose();
    },
    [mistMat, bubbleGeo, bubbleMat, field, bow],
  );

  const sim = useMemo(() => {
    const a = (n: number) => new Float32Array(n);
    return {
      t: 0,
      ready: false,
      o: new Object3D(),
      // arco: posição atual (lag), parâmetros
      bx: 0, by: 0, ang: 0, bvx: 0, bvy: 0,
      ax: a(BOW), ay: a(BOW), kk: a(BOW), jit: a(BOW),
      // bolhas
      x: a(NB), y: a(NB), z: a(NB), vx: a(NB), vy: a(NB), r: a(NB), ph: a(NB), glow: a(NB),
      // motes
      mx: a(NM), my: a(NM), mvx: a(NM), mvy: a(NM), mph: a(NM), msz: a(NM),
      spawnBubble(i: number, initial: boolean, ew: number, eh: number) {
        this.x[i] = edgeBiased() * ew;
        this.y[i] = initial ? (Math.random() * 2 - 1) * eh : -eh - 0.6 - Math.random() * 0.8;
        this.z[i] = -1 + Math.random() * 1.6;
        this.vx[i] = 0;
        this.vy[i] = 0.1 + Math.random() * 0.2;
        this.r[i] = 0.12 + Math.pow(Math.random(), 1.6) * 0.38;
        this.ph[i] = Math.random() * 6.283;
        this.glow[i] = 0;
      },
      spawnMote(i: number, initial: boolean, ew: number, eh: number) {
        this.mx[i] = edgeBiased() * ew;
        this.my[i] = initial ? (Math.random() * 2 - 1) * eh : -eh - Math.random() * 0.4;
        this.mvx[i] = 0;
        this.mvy[i] = 0.06 + Math.random() * 0.14;
        this.mph[i] = Math.random() * 6.283;
        this.msz[i] = 0.02 + Math.pow(Math.random(), 2) * 0.05;
      },
    };
  }, [NB, NM]);

  useFrame((_, rawDt) => {
    const w = fxWeight[id] ?? 0;
    const mm = mist.current;
    const bm = bubbles.current;
    if (!mm || !bm) return;
    mm.visible = bm.visible = field.points.visible = bow.points.visible = w > 0.01;
    if (w <= 0.01) return;
    const rm = live.reducedMotion;
    // calmo: tudo corre mais devagar que nos outros efeitos
    const dt = Math.min(rawDt, 0.05) * (rm ? 0.3 : 0.8);
    const aspect = size.width / size.height;
    const e = halfExtents(0, aspect);
    updateFrame(frame, side, size.width, size.height, e.h);
    mm.scale.set(e.w * 2, e.h * 2, 1);
    sim.t += dt;
    const t = sim.t;
    const u = mistMat.uniforms;
    u.uTime.value = t;
    u.uAspect.value = aspect;
    u.uExt.value.set(e.w, e.h);
    u.uTrail.value = trail.texture;
    u.uWeight.value = w;
    bubbleMat.uniforms.uWeight.value = w;
    field.setPixels(size.height, dpr);
    field.mat.uniforms.uWeight.value = w;
    bow.setPixels(size.height, dpr);
    bow.mat.uniforms.uWeight.value = w;

    const m = mouseAt(0, aspect);
    motion.update(m.x, m.y, rawDt);
    const mx = m.x;
    const my = m.y;
    const gust = rm ? 0 : 1;

    if (!sim.ready) {
      for (let i = 0; i < NB; i++) sim.spawnBubble(i, true, e.w, e.h);
      for (let i = 0; i < NM; i++) sim.spawnMote(i, true, e.w, e.h);
      // formas do arco: curva dos braços e corda
      for (let j = 0; j < BOW_ARC; j++) {
        const f = j / (BOW_ARC - 1);
        const a = (f * 2 - 1) * 1.15;
        // braços mais finos nas pontas: raio levemente variável
        const r = 0.82 + 0.06 * Math.cos(f * Math.PI * 2);
        sim.ax[j] = Math.cos(a) * r - 0.32;
        sim.ay[j] = Math.sin(a) * r;
      }
      const sx = sim.ax[0];
      const sy0 = sim.ay[0];
      const sy1 = sim.ay[BOW_ARC - 1];
      for (let j = 0; j < BOW_STRING; j++) {
        const f = j / (BOW_STRING - 1);
        sim.ax[BOW_ARC + j] = sx + 0.04 * Math.sin(f * Math.PI);
        sim.ay[BOW_ARC + j] = sy0 + (sy1 - sy0) * f;
      }
      for (let j = 0; j < BOW; j++) {
        sim.kk[j] = 2.2 + (j % 7) * 0.55;
        sim.jit[j] = Math.random() * 6.283;
      }
      sim.bx = mx;
      sim.by = my;
      for (let j = 0; j < BOW; j++) {
        bow.pos[j * 3] = mx;
        bow.pos[j * 3 + 1] = my;
      }
      sim.ready = true;
    }

    // bolhas: sobem, balançam, fogem de leve do cursor e acendem quando ele chega perto
    const o = sim.o;
    const glowAttr = bubbleGeo.getAttribute('aGlow') as InstancedBufferAttribute;
    for (let i = 0; i < NB; i++) {
      sim.vx[i] += (Math.sin(t * 0.5 + sim.ph[i]) * 0.07 - sim.vx[i] * 0.8) * dt;
      const dx = sim.x[i] - mx;
      const dy = sim.y[i] - my;
      const d2 = dx * dx + dy * dy;
      const f = Math.exp(-d2 / (1.9 * 1.9));
      const inv = 1 / Math.sqrt(d2 + 0.05);
      sim.vx[i] += dx * inv * f * 0.35 * dt * gust + motion.vx * f * 0.01 * gust;
      sim.vy[i] += dy * inv * f * 0.25 * dt * gust + motion.vy * f * 0.01 * gust;
      sim.vy[i] += (0.16 - sim.vy[i]) * dt * 0.5;
      sim.x[i] += sim.vx[i] * dt;
      sim.y[i] += sim.vy[i] * dt;
      if (sim.y[i] > e.h + 0.8 || Math.abs(sim.x[i]) > e.w + 1) sim.spawnBubble(i, false, e.w, e.h);
      sim.glow[i] += (f - sim.glow[i]) * Math.min(1, dt * 2);
      glowAttr.setX(i, sim.glow[i]);
      o.position.set(sim.x[i], sim.y[i], sim.z[i]);
      const edge = Math.min(1, (e.h + 0.8 - sim.y[i]) / 0.8, (sim.y[i] + e.h + 1.4) / 0.8);
      const s = sim.r[i] * (1 + sim.glow[i] * 0.12) * (0.3 + 0.7 * frameMask(frame, sim.x[i], sim.y[i])) * edge;
      o.scale.set(Math.max(0.001, s * (1 + 0.04 * Math.sin(t * 1.3 + sim.ph[i]))), Math.max(0.001, s * (1 - 0.04 * Math.sin(t * 1.3 + sim.ph[i]))), Math.max(0.001, s));
      o.updateMatrix();
      bm.setMatrixAt(i, o.matrix);
    }
    bm.instanceMatrix.needsUpdate = true;
    glowAttr.needsUpdate = true;

    // arco espectral: segue o cursor com atraso e se vira para onde ele vai
    sim.bvx += ((mx - sim.bx) * 3.2 - sim.bvx * 3.4) * dt;
    sim.bvy += ((my - sim.by) * 3.2 - sim.bvy * 3.4) * dt;
    sim.bx += sim.bvx * dt;
    sim.by += sim.bvy * dt;
    const sp = Math.sqrt(sim.bvx * sim.bvx + sim.bvy * sim.bvy);
    const target = sp > 0.4 ? Math.atan2(sim.bvy, sim.bvx) : sim.ang;
    let da = target - sim.ang;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    sim.ang += da * Math.min(1, dt * 1.6);
    const ca = Math.cos(sim.ang);
    const sa = Math.sin(sim.ang);
    const bob = Math.sin(t * 0.9) * 0.03;
    const BP = bow.pos;
    for (let j = 0; j < BOW; j++) {
      const lx = sim.ax[j] + Math.sin(t * 1.1 + sim.jit[j]) * 0.012;
      const ly = sim.ay[j] + bob + Math.cos(t * 0.9 + sim.jit[j]) * 0.012;
      const tx = sim.bx + lx * ca - ly * sa;
      const ty = sim.by + lx * sa + ly * ca;
      const k = Math.min(1, sim.kk[j] * dt);
      BP[j * 3] += (tx - BP[j * 3]) * k;
      BP[j * 3 + 1] += (ty - BP[j * 3 + 1]) * k;
      BP[j * 3 + 2] = 0;
      const shimmer = 0.5 + 0.5 * Math.sin(t * 1.4 + sim.jit[j] * 2);
      bow.alpha[j] = (j >= BOW_ARC ? 0.4 : 0.6) * (0.6 + 0.4 * shimmer);
      bow.heat[j] = 0.35 + 0.4 * shimmer;
      bow.size[j] = j >= BOW_ARC ? 0.04 : 0.06;
    }
    bow.commit();
    const P = field.pos;

    // partículas de sonho: sobem devagar e se aproximam do cursor
    for (let i = 0; i < NM; i++) {
      const k = i;
      sim.mvx[i] += (Math.sin(t * 0.4 + sim.mph[i]) * 0.05 - sim.mvx[i] * 0.7) * dt;
      const dx = mx - sim.mx[i];
      const dy = my - sim.my[i];
      const d2 = dx * dx + dy * dy;
      const f = Math.exp(-d2 / (2.4 * 2.4));
      sim.mvx[i] += dx * f * 0.25 * dt * gust;
      sim.mvy[i] += (0.1 - sim.mvy[i]) * dt * 0.6 + dy * f * 0.2 * dt * gust;
      sim.mx[i] += sim.mvx[i] * dt;
      sim.my[i] += sim.mvy[i] * dt;
      if (sim.my[i] > e.h + 0.3 || Math.abs(sim.mx[i]) > e.w + 1) sim.spawnMote(i, false, e.w, e.h);
      const tw = 0.5 + 0.5 * Math.sin(t * 1.1 + sim.mph[i] * 3);
      const fade = Math.min(1, (sim.my[i] + e.h + 0.3) / 0.6) * Math.min(1, (e.h + 0.3 - sim.my[i]) / 0.6);
      P[k * 3] = sim.mx[i];
      P[k * 3 + 1] = sim.my[i];
      P[k * 3 + 2] = 0;
      field.alpha[k] = 0.55 * fade * (0.3 + 0.7 * tw) * (1 + f * 0.6);
      field.heat[k] = 0.2 + 0.5 * tw;
      field.size[k] = sim.msz[i];
    }
    field.commit();
  });

  return (
    <group>
      <mesh ref={mist} material={mistMat} renderOrder={10}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <instancedMesh ref={bubbles} args={[bubbleGeo, bubbleMat, NB]} frustumCulled={false} renderOrder={11} />
      <primitive object={field.points} />
      <primitive object={bow.points} />
    </group>
  );
}
