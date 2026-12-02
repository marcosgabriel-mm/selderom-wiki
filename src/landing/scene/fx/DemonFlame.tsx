import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import { live } from '../../store';
import { noise3 } from '../glsl';
import { fxWeight, halfExtents, mouseAt, type FxProps } from './common';
import { MouseMotion, createField, frameGlsl, makeFrame, sideOf, tierScale, updateFrame } from './frame';

/**
 * Za'drak: chamas violeta lambendo dos cantos de baixo, fumaça escura em forma de
 * asas nas laterais e um par de olhos que surge no escuro perto do cursor, o segue
 * com o olhar e pisca de vez em quando.
 */
/** liga as asas de fumaça e os olhos (feitos para o retrato antigo, um busto dentro do arco) */
const ASAS_E_OLHOS = false;

export function DemonFlame({ id, accent, trail }: FxProps) {
  const { size } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  const wings = useRef<Mesh>(null);
  const eyeL = useRef<Mesh>(null);
  const eyeR = useRef<Mesh>(null);
  const frame = useMemo(makeFrame, []);
  const side = useMemo(() => sideOf(id), [id]);
  const motion = useMemo(() => new MouseMotion(), []);
  const NF = Math.round(1200 * tierScale());

  const wingMat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uAspect: { value: 1 },
          uExt: { value: new Vector2(1, 1) },
          uMouse: { value: new Vector2(0.5, 0.5) },
          uTrail: { value: trail.texture },
          uAccent: { value: new Color(accent) },
          uWeight: { value: 0 },
          uSide: { value: side },
          uArch: { value: frame.arch },
          uBox: { value: frame.box },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime, uAspect, uWeight;
          uniform vec2 uExt, uMouse;
          uniform sampler2D uTrail;
          uniform vec3 uAccent;
          uniform float uSide;
          varying vec2 vUv;
          ${noise3}
          ${frameGlsl}
          float fbm3(vec3 p){ return 0.5 * snoise(p) + 0.25 * snoise(p * 2.05) + 0.125 * snoise(p * 4.2); }
          float fbm2(vec3 p){ return 0.5 * snoise(p) + 0.25 * snoise(p * 2.05); }
          // uma asa de fumaça: sai da lateral (x = edge), abre em leque para cima, bordas de membrana
          float wing(vec2 pn, float s, float t, float flare, out float rim){
            float px = s * uAspect * 0.5;
            vec2 l = vec2((pn.x - px) * -s, pn.y + 0.06);
            float th = atan(l.y, l.x);
            float r = length(l);
            float beat = sin(t * 0.55);
            float th0 = -0.35, th1 = 1.45 + 0.1 * beat;
            float k = (th - th0) / (th1 - th0);
            float rmax = (0.5 + 0.03 * beat) * flare;
            float rib = abs(sin(k * 3.14159 * 4.0));
            float scallop = 0.68 + 0.32 * pow(rib, 0.55);
            float R = rmax * scallop * (0.55 + 0.45 * smoothstep(0.0, 0.25, k) * (1.0 - smoothstep(0.72, 1.02, k)) + 0.0);
            // fora do leque não há asa: sai antes do ruído (a maior parte da tela)
            rim = 0.0;
            if (k < -0.05 || k > 1.06 || r > rmax + 0.1) return 0.0;
            float e = fbm3(vec3(l * 3.2, t * 0.18)) * 0.07;
            float body = 1.0 - smoothstep(R * 0.55, R, r + e);
            float within = smoothstep(-0.02, 0.06, k) * (1.0 - smoothstep(0.9, 1.04, k));
            float skin = 0.65 + 0.35 * fbm2(vec3(l * 5.0 + 3.0, t * 0.1));
            // contorno da membrana e ossos dos dedos, em luz violeta fraca
            float ring = exp(-pow(((r + e) / R - 0.9) * 8.0, 2.0));
            float bone = (1.0 - smoothstep(0.0, 0.07, rib)) * smoothstep(0.1, 0.35, r) * (1.0 - smoothstep(0.8, 1.0, (r + e) / R));
            rim = max(ring * 1.3, bone * 1.0) * within;
            return body * within * skin;
          }
          void main(){
            vec2 pn = (vUv - 0.5) * vec2(uAspect, 1.0);
            vec2 pw = (vUv - 0.5) * 2.0 * uExt;
            vec4 tr = texture2D(uTrail, vUv);
            float t = uTime;
            vec2 m = (uMouse - 0.5) * vec2(uAspect, 1.0);
            // as asas se abrem na direção do cursor
            float flare = 1.0 + 0.3 * exp(-length(pn - m) * 1.6) + tr.r * 0.15;
            float rimL, rimR;
            float mask = frameMask(pw);
            // do lado do retrato a asa respeita o arco; do lado do texto ela só escurece a margem
            float mL = uSide < 0.0 ? mask : 0.5 + 0.5 * mask;
            float mR = uSide < 0.0 ? 0.5 + 0.5 * mask : mask;
            float wl = wing(pn, -1.0, t, flare, rimL) * mL;
            float wr = wing(pn, 1.0, t + 1.7, flare, rimR) * mR;
            float w = max(wl, wr);
            float rim = wl > wr ? rimL : rimR;
            // vinheta escura: onde os olhos aparecem
            float vig = smoothstep(0.35, 1.0, length(pn * vec2(0.7, 1.05))) * 0.5;
            float dens = clamp(w * 1.25 + vig * mask, 0.0, 1.0);
            float glow = rim * clamp(w * 1.6, 0.0, 1.0) + tr.r * 0.45;
            vec3 col = mix(vec3(0.02, 0.0, 0.035), uAccent * 0.9, clamp(glow, 0.0, 1.0));
            gl_FragColor = vec4(col, (dens * 0.95 + glow * 0.9 * mask) * uWeight);
          }
        `,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    [accent, trail, frame, side],
  );

  const flames = useMemo(() => createField(NF, { color: accent, hot: '#f3dcff', additive: true, frame }), [NF, accent, frame]);

  const eyeGeo = useMemo(() => new PlaneGeometry(0.62, 0.3), []);
  const eyeMat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uAccent: { value: new Color(accent) },
          uAlpha: { value: 0 },
          uOpen: { value: 1 },
          uLook: { value: new Vector2() },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uAccent;
          uniform float uAlpha, uOpen;
          uniform vec2 uLook;
          varying vec2 vUv;
          void main(){
            vec2 p = (vUv - 0.5) * 2.0;
            float lid = max(uOpen, 0.02) * (1.0 - p.x * p.x) * 0.8;
            float inside = smoothstep(0.0, 0.1, lid - abs(p.y));
            float d = max(abs(p.y) - lid, 0.0) + max(abs(p.x) - 0.95, 0.0) * 0.6;
            float halo = exp(-d * 6.0) * 0.5 * uOpen;
            vec2 q = p - uLook * vec2(0.4, 0.12);
            float iris = 1.0 - smoothstep(0.0, 0.5, length(q * vec2(1.0, 1.9)));
            float pupil = (1.0 - smoothstep(0.05, 0.1, abs(q.x))) * (1.0 - smoothstep(0.25, 0.55, abs(q.y) * 1.9));
            vec3 col = mix(uAccent, vec3(0.97, 0.88, 1.0), iris * 0.85) * (1.0 - pupil * 0.92);
            float a = inside * (0.62 + 0.38 * iris) + halo;
            gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uAlpha);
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
      wingMat.dispose();
      flames.dispose();
      eyeGeo.dispose();
      eyeMat.dispose();
    },
    [wingMat, flames, eyeGeo, eyeMat],
  );

  const sim = useMemo(() => {
    const a = (n: number) => new Float32Array(n);
    return {
      t: 0,
      ready: false,
      x: a(NF), y: a(NF), vx: a(NF), vy: a(NF), age: a(NF), span: a(NF), ph: a(NF), sz: a(NF), corner: a(NF),
      ex: 0, ey: 0, presence: 0, blink: 3, blinkT: 99, lookX: 0, lookY: 0,
      spawn(i: number, initial: boolean, ew: number, eh: number) {
        const c = Math.random() < 0.5 ? -1 : 1;
        this.corner[i] = c;
        this.x[i] = c * (ew * 0.97 - Math.pow(Math.random(), 1.8) * 1.5);
        this.y[i] = -eh - Math.random() * 0.2;
        this.vx[i] = -c * Math.random() * 0.25;
        this.vy[i] = 0.9 + Math.random() * 1.5;
        this.span[i] = 1.4 + Math.random() * 1.8;
        this.age[i] = initial ? Math.random() : 0;
        if (initial) this.y[i] += this.age[i] * this.span[i] * this.vy[i] * 0.55;
        this.ph[i] = Math.random() * 6.283;
        this.sz[i] = 0.1 + Math.random() * 0.16;
      },
    };
  }, [NF]);

  useFrame((_, rawDt) => {
    const w = fxWeight[id] ?? 0;
    const wm = wings.current;
    const l = eyeL.current;
    const r = eyeR.current;
    if (!wm || !l || !r) return;
    flames.points.visible = w > 0.01;
    // asas de fumaça e olhos desligados: o retrato pintado do Za'drak já tem os dois (e as asas eram a parte cara)
    wm.visible = ASAS_E_OLHOS && w > 0.01;
    if (w <= 0.01) {
      l.visible = r.visible = false;
      return;
    }
    const rm = live.reducedMotion;
    const dt = Math.min(rawDt, 0.05) * (rm ? 0.35 : 1);
    const aspect = size.width / size.height;
    const e = halfExtents(0, aspect);
    updateFrame(frame, side, size.width, size.height, e.h);
    wm.scale.set(e.w * 2, e.h * 2, 1);
    sim.t += dt;
    const t = sim.t;
    const u = wingMat.uniforms;
    u.uTime.value = t;
    u.uAspect.value = aspect;
    u.uExt.value.set(e.w, e.h);
    u.uMouse.value.set(live.mouse.x * 0.5 + 0.5, live.mouse.y * 0.5 + 0.5);
    u.uTrail.value = trail.texture;
    u.uWeight.value = w;
    flames.setPixels(size.height, dpr);
    flames.mat.uniforms.uWeight.value = w;

    const m = mouseAt(0, aspect);
    motion.update(m.x, m.y, rawDt);
    const mx = m.x;
    const my = m.y;
    const gust = rm ? 0 : 1;
    if (!sim.ready) {
      for (let i = 0; i < NF; i++) sim.spawn(i, true, e.w, e.h);
      sim.ready = true;
    }

    // chamas: sobem dos cantos, ondulam e se inclinam para o cursor
    const P = flames.pos;
    for (let i = 0; i < NF; i++) {
      const ph = sim.ph[i];
      sim.age[i] += dt / sim.span[i];
      if (sim.age[i] >= 1) sim.spawn(i, false, e.w, e.h);
      const a = sim.age[i];
      sim.vx[i] += (Math.sin(t * 2.1 + ph + sim.y[i] * 1.6) * 0.9 - sim.vx[i] * 1.2) * dt;
      // o cursor atrai a ponta da chama (mais forte no alto, que é leve)
      const dx = mx - sim.x[i];
      const dy = my - sim.y[i];
      const near = Math.exp(-(dx * dx + dy * dy) / (3.2 * 3.2));
      sim.vx[i] += dx * near * 0.55 * a * dt * gust + motion.vx * near * 0.02 * gust;
      sim.vy[i] += dy * near * 0.25 * a * dt * gust;
      sim.vy[i] += (1.2 - sim.vy[i]) * dt * 0.8;
      sim.x[i] += sim.vx[i] * dt;
      sim.y[i] += sim.vy[i] * dt;
      const flick = 0.75 + 0.25 * Math.sin(t * 9 + ph * 4);
      P[i * 3] = sim.x[i];
      P[i * 3 + 1] = sim.y[i];
      P[i * 3 + 2] = 0;
      // cresce e depois afina; núcleo quente no começo
      flames.size[i] = sim.sz[i] * (0.4 + 1.1 * Math.sin(Math.PI * Math.min(1, a * 1.1)) + (1 - a) * 0.3) * flick;
      flames.alpha[i] = Math.min(1, Math.sin(Math.PI * Math.min(1, a)) * 0.7 * flick * (1 + near * 0.4));
      flames.heat[i] = Math.max(0, 1 - a * 1.5) + near * 0.15;
    }
    flames.commit();

    // olhos: aparecem quando o cursor se demora, ao lado dele (nunca em cima), e o seguem
    const still = live.mouse.moved && !rm && motion.speed < 2.5;
    sim.presence += ((still ? 1 : 0) - sim.presence) * Math.min(1, dt * (still ? 1.1 : 4));
    let ox = mx - frame.arch.x;
    let oy = my - frame.arch.y;
    const ol = Math.sqrt(ox * ox + oy * oy);
    if (ol < 0.3) {
      ox = 0;
      oy = 1;
    } else {
      ox /= ol;
      oy /= ol;
    }
    const lim = e.w - 0.5;
    const tx = Math.max(-lim, Math.min(lim, mx + ox * 0.95));
    const ty = Math.max(-e.h + 0.3, Math.min(e.h - 0.3, my + oy * 0.95));
    sim.ex += (tx - sim.ex) * Math.min(1, dt * 2.2);
    sim.ey += (ty - sim.ey) * Math.min(1, dt * 2.2);
    // olhar: direção do cursor em relação aos olhos, limitada
    const lx = mx - sim.ex;
    const ly = my - sim.ey;
    const ll = Math.sqrt(lx * lx + ly * ly) + 1e-3;
    sim.lookX += (lx / ll - sim.lookX) * Math.min(1, dt * 6);
    sim.lookY += (ly / ll - sim.lookY) * Math.min(1, dt * 6);
    // piscar a cada 3 a 7 s
    sim.blink -= dt;
    if (sim.blink <= 0) {
      sim.blink = 3 + Math.random() * 4;
      sim.blinkT = 0;
    }
    sim.blinkT += dt;
    const open = sim.blinkT < 0.22 ? Math.abs(Math.cos((sim.blinkT / 0.22) * Math.PI * 0.5 * 2)) * 0.98 + 0.02 : 1;
    eyeMat.uniforms.uOpen.value = open;
    eyeMat.uniforms.uAlpha.value = sim.presence * w;
    (eyeMat.uniforms.uLook.value as Vector2).set(sim.lookX, sim.lookY);
    l.visible = r.visible = ASAS_E_OLHOS && sim.presence * w > 0.01;
    const sep = 0.38;
    l.position.set(sim.ex - sep, sim.ey, 0.5);
    r.position.set(sim.ex + sep, sim.ey, 0.5);
        // pequeno balanço de respiração
    const br = 1 + Math.sin(t * 1.3) * 0.03;
    l.scale.set(br, br, 1);
    r.scale.set(br, br, 1);
  });

  return (
    <group>
      <mesh ref={wings} material={wingMat} renderOrder={10}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <primitive object={flames.points} />
      <mesh ref={eyeL} geometry={eyeGeo} material={eyeMat} renderOrder={14} visible={false} />
      <mesh ref={eyeR} geometry={eyeGeo} material={eyeMat} renderOrder={14} visible={false} />
    </group>
  );
}
