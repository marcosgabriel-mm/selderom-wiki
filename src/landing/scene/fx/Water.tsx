import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, Mesh, Points, ShaderMaterial, Vector2, Vector3 } from 'three';
import { sound } from '../../../lib/audio';
import { personagens } from '../../data';
import { live } from '../../store';
import { noise3 } from '../glsl';
import { fxWeight, halfExtents, type FxProps } from './common';

const MAX_RIPPLES = 10;

/**
 * Mike (brasão da água): luz cáustica dançando sobre o retrato, ondas que o mouse
 * abre na superfície (e que entortam a luz), gotas que caem sozinhas e bolhas subindo.
 */
export function Water({ id, accent, trail }: FxProps) {
  const plane = useRef<Mesh>(null);
  const bubbles = useRef<Points>(null);
  const { size } = useThree();
  // lado do retrato em UV (pares à esquerda): a água se concentra ali e nas bordas
  const side = personagens.findIndex((p) => p.id === id) % 2 === 0 ? 0 : 1;

  const ripples = useMemo(() => Array.from({ length: MAX_RIPPLES }, () => new Vector3(0, 0, -100)), []);
  const state = useRef({ next: 0, last: new Vector2(-1, -1), lastT: 0, dropT: 0, soundT: 0 });

  const mat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uAspect: { value: 1 },
          uWeight: { value: 0 },
          uSide: { value: side },
          uAccent: { value: new Color(accent) },
          uTrail: { value: trail.texture },
          uRipples: { value: ripples },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime, uAspect, uWeight, uSide;
          uniform vec3 uAccent;
          uniform sampler2D uTrail;
          uniform vec3 uRipples[${MAX_RIPPLES}];
          varying vec2 vUv;
          ${noise3}

          vec2 hash2(vec2 p){
            p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
            return fract(sin(p) * 43758.5453);
          }
          // cáustica: bordas de células de Voronoi animadas (F2 - F1 pequeno = linha de luz)
          float caustic(vec2 p, float t){
            vec2 n = floor(p);
            vec2 f = fract(p);
            float f1 = 8.0;
            float f2 = 8.0;
            for (int j = -1; j <= 1; j++) {
              for (int i = -1; i <= 1; i++) {
                vec2 g = vec2(float(i), float(j));
                vec2 o = hash2(n + g);
                o = 0.5 + 0.5 * sin(t + 6.2831 * o);
                float d = length(g + o - f);
                if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
              }
            }
            return smoothstep(0.09, 0.0, f2 - f1);
          }

          void main(){
            vec2 asp = vec2(uAspect, 1.0);
            vec2 p = vUv * asp;

            // ondas: anéis que se espalham a partir de cada toque
            float h = 0.0;
            vec2 bend = vec2(0.0);
            for (int k = 0; k < ${MAX_RIPPLES}; k++) {
              vec3 r = uRipples[k];
              float age = uTime - r.z;
              if (age < 0.0 || age > 3.5) continue;
              vec2 dv = p - r.xy * asp;
              float d = length(dv);
              float front = d - age * 0.32;
              float w = sin(front * 55.0) * exp(-front * front * 260.0) * exp(-age * 1.1);
              h += w;
              bend += normalize(dv + 1e-4) * w;
            }
            float tr = texture2D(uTrail, vUv).r;

            // luz através da água, entortada pelas ondas
            vec2 q = p * 3.2 + bend * 0.05 + snoise(vec3(p * 1.3, uTime * 0.12)) * 0.25;
            float c = caustic(q, uTime * 0.55) * 0.75 + caustic(q * 1.9 + 7.3, uTime * 0.8) * 0.45;

            // onde a água mora: lado do retrato e bordas, longe da coluna de texto
            float portrait = 1.0 - smoothstep(0.25, 0.62, abs(vUv.x - mix(0.22, 0.78, uSide)));
            float edge = smoothstep(0.42, 0.75, length((vUv - 0.5) * vec2(1.0, 1.25)));
            float mask = clamp(portrait * 0.6 + edge * 0.75, 0.0, 1.0);

            vec3 deep = vec3(0.01, 0.05, 0.13);
            vec3 light = mix(uAccent, vec3(0.85, 0.95, 1.0), 0.35);
            float ring = abs(h);
            float lum = c * (0.55 + tr * 1.4) + ring * 0.9;
            vec3 col = mix(deep, light, clamp(lum, 0.0, 1.0));
            float a = (c * 0.26 + ring * 0.5 + tr * 0.15) * mask + edge * 0.14;
            gl_FragColor = vec4(col, clamp(a, 0.0, 0.85) * uWeight);
          }
        `,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    [accent, trail, ripples, side],
  );

  // bolhas subindo
  const count = live.tier === 'high' ? 64 : 30;
  const bubbleGeo = useMemo(() => {
    const g = new BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = Math.random();
      pos[i * 3 + 1] = Math.random();
      pos[i * 3 + 2] = Math.random() * 3 - 1.5;
      seed[i * 2] = Math.random();
      seed[i * 2 + 1] = Math.random();
    }
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new BufferAttribute(seed, 2));
    return g;
  }, [count]);

  const bubbleMat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uExt: { value: new Vector2(8, 4.5) },
          uMouse: { value: new Vector2() },
          uWeight: { value: 0 },
          uSide: { value: side },
          uPixelRatio: { value: Math.min(devicePixelRatio, 1.75) },
          uAccent: { value: new Color(accent) },
        },
        vertexShader: /* glsl */ `
          uniform float uTime, uWeight, uSide, uPixelRatio;
          uniform vec2 uExt, uMouse;
          attribute vec2 aSeed;
          varying float vA;
          void main(){
            // x concentrado no lado do retrato
            float x = position.x < 0.6 ? mix(0.0, 0.12, position.x / 0.6) : mix(0.36, 0.56, (position.x - 0.6) / 0.4);
            x = uSide > 0.5 ? 1.0 - x : x;
            float speed = 0.04 + aSeed.x * 0.08;
            float y = fract(position.y + uTime * speed);
            vec3 p = vec3((x - 0.5) * 2.0 * uExt.x, (y - 0.5) * 2.0 * uExt.y, position.z);
            p.x += sin(uTime * (1.0 + aSeed.y * 2.0) + aSeed.x * 20.0) * 0.12;
            // o cursor afasta as bolhas
            vec2 d = p.xy - uMouse;
            float f = exp(-dot(d, d) / 0.9);
            p.xy += normalize(d + 1e-4) * f * 0.8;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = (8.0 + aSeed.y * aSeed.y * 30.0) * uPixelRatio * (10.0 / -mv.z);
            vA = smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.85, 1.0, y)) * uWeight;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uAccent;
          varying float vA;
          void main(){
            vec2 c = gl_PointCoord - 0.5;
            float d = length(c);
            if (d > 0.5) discard;
            // bolha: anel fino + brilho no alto à esquerda
            float ring = smoothstep(0.5, 0.42, d) * smoothstep(0.3, 0.44, d);
            float spec = smoothstep(0.14, 0.0, length(c - vec2(-0.16, -0.16)));
            vec3 col = mix(uAccent, vec3(1.0), 0.5 + spec * 0.5);
            gl_FragColor = vec4(col, (ring * 0.4 + spec * 0.7) * vA);
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    [accent, side],
  );

  useEffect(
    () => () => {
      mat.dispose();
      bubbleMat.dispose();
      bubbleGeo.dispose();
    },
    [mat, bubbleMat, bubbleGeo],
  );

  const addRipple = (u: number, v: number, t: number) => {
    const s = state.current;
    ripples[s.next].set(u, v, t);
    s.next = (s.next + 1) % MAX_RIPPLES;
  };

  useFrame((st) => {
    const w = fxWeight[id] ?? 0;
    if (plane.current) plane.current.visible = w > 0.01;
    if (bubbles.current) bubbles.current.visible = w > 0.01;
    if (w <= 0.01) return;
    const t = st.clock.elapsedTime;
    const aspect = size.width / size.height;
    const e = halfExtents(0, aspect);
    plane.current?.scale.set(e.w * 2, e.h * 2, 1);

    // o mouse abre ondas ao se mover
    const s = state.current;
    const u = live.mouse.x * 0.5 + 0.5;
    const v = live.mouse.y * 0.5 + 0.5;
    if (s.last.x < 0) s.last.set(u, v);
    if (!live.reducedMotion && Math.hypot(u - s.last.x, v - s.last.y) > 0.045 && t - s.lastT > 0.09) {
      addRipple(u, v, t);
      s.last.set(u, v);
      s.lastT = t;
      if (t - s.soundT > 0.35 && w > 0.6) {
        sound.drop();
        s.soundT = t;
      }
    }
    // gotas caindo sozinhas no lado do retrato
    if (t > s.dropT) {
      const x = side === 0 ? 0.08 + Math.random() * 0.4 : 0.52 + Math.random() * 0.4;
      addRipple(x, 0.15 + Math.random() * 0.7, t);
      s.dropT = t + 1.6 + Math.random() * 2.4;
    }

    const m = mat.uniforms;
    m.uTime.value = t;
    m.uAspect.value = aspect;
    m.uWeight.value = w;
    m.uTrail.value = trail.texture;

    const b = bubbleMat.uniforms;
    b.uTime.value = t;
    b.uWeight.value = w;
    b.uExt.value.set(e.w, e.h);
    b.uMouse.value.set(live.mouse.x * e.w, live.mouse.y * e.h);
  });

  return (
    <group>
      <mesh ref={plane} material={mat} renderOrder={10}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <points ref={bubbles} geometry={bubbleGeo} material={bubbleMat} frustumCulled={false} renderOrder={11} />
    </group>
  );
}
