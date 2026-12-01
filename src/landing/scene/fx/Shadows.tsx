import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, Mesh, ShaderMaterial, Vector2 } from 'three';
import { live } from '../../store';
import { noise3 } from '../glsl';
import { fxWeight, halfExtents, type FxProps } from './common';

/**
 * Kael: sombras que escorrem das bordas e seguem o cursor. O rastro do mouse
 * deixa fumaça escura; perto do cursor ela ganha um brilho violeta.
 */
export function Shadows({ id, accent, trail }: FxProps) {
  const mesh = useRef<Mesh>(null);
  const { size } = useThree();
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uMouse: { value: new Vector2(0.5, 0.5) },
          uAspect: { value: 1 },
          uTrail: { value: trail.texture },
          uAccent: { value: new Color(accent) },
          uWeight: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime, uAspect, uWeight;
          uniform vec2 uMouse;
          uniform sampler2D uTrail;
          uniform vec3 uAccent;
          varying vec2 vUv;
          ${noise3}
          float fbm(vec3 p){
            float a = 0.5, s = 0.0;
            for (int i = 0; i < 5; i++){ s += a * snoise(p); p *= 2.03; a *= 0.5; }
            return s;
          }
          void main(){
            vec2 uv = vUv;
            vec2 p = (uv - 0.5) * vec2(uAspect, 1.0);
            vec2 m = (uMouse - 0.5) * vec2(uAspect, 1.0);
            float t = uTime * 0.12;
            // a fumaça é puxada em direção ao cursor
            vec2 toM = m - p;
            float dm = length(toM);
            vec2 q = p + normalize(toM + 1e-4) * 0.18 * exp(-dm * 2.5);
            vec3 w = vec3(q * 1.6, t);
            float warp = fbm(w + vec3(fbm(w + 3.1), fbm(w - 1.7), 0.0) * 1.3);
            // bordas escuras rastejando para dentro
            float edge = smoothstep(0.15, 0.95, length(p * vec2(0.75, 1.05)));
            float tr = texture2D(uTrail, uv).r;
            float dens = clamp(edge * 0.9 + warp * 0.55 + tr * 0.9 - 0.12, 0.0, 1.0);
            dens = smoothstep(0.08, 0.85, dens);
            float glow = exp(-dm * 6.0) * 0.35 + tr * 0.25;
            vec3 col = mix(vec3(0.01, 0.008, 0.015), uAccent * 0.55, clamp(glow * (1.0 - dens * 0.5), 0.0, 1.0));
            gl_FragColor = vec4(col, (dens * 0.92 + glow * 0.3) * uWeight);
          }
        `,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    [accent, trail],
  );

  useFrame((state) => {
    const w = fxWeight[id] ?? 0;
    if (!mesh.current) return;
    mesh.current.visible = w > 0.01;
    if (w <= 0.01) return;
    const aspect = size.width / size.height;
    const e = halfExtents(0, aspect);
    mesh.current.scale.set(e.w * 2, e.h * 2, 1);
    const u = mat.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uAspect.value = aspect;
    u.uMouse.value.set(live.mouse.x * 0.5 + 0.5, live.mouse.y * 0.5 + 0.5);
    u.uTrail.value = trail.texture;
    u.uWeight.value = w;
  });

  return (
    <mesh ref={mesh} material={mat} renderOrder={10}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
}
