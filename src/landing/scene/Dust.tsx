import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, ShaderMaterial, type Points } from 'three';
import { live } from '../store';
import { noise3 } from './glsl';
import type { Trail } from './Trail';

/** Pó do desconhecido: flocos pretos suspensos no ar, com raras faíscas de osso. */
export function Dust({ count, trail }: { count: number; trail: Trail }) {
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 16 - 2;
      for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.random();
    }
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new BufferAttribute(seed, 4));
    return g;
  }, [count]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(devicePixelRatio, 1.75) },
          uTrail: { value: trail.texture },
          uInk: { value: new Color('#050506') },
          uBone: { value: new Color('#f4efe4') },
          uAlpha: { value: 1 },
        },
        vertexShader: /* glsl */ `
          uniform float uTime, uPixelRatio;
          uniform sampler2D uTrail;
          attribute vec4 aSeed;
          varying float vSpark;
          varying float vFade;
          ${noise3}
          void main(){
            vec3 p = position;
            float t = uTime * (0.02 + aSeed.x * 0.03);
            p += snoiseVec3(p * 0.08 + vec3(t, t * 0.7, -t)) * 2.2;
            p.y += mod(uTime * (0.05 + aSeed.y * 0.12) + aSeed.z * 18.0, 18.0) - 9.0 - position.y * 0.0;
            vec4 clip0 = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
            vec2 suv = clip0.xy / clip0.w * 0.5 + 0.5;
            vec4 tr = texture2D(uTrail, suv);
            p.xy += tr.gb * 14.0 * (0.3 + aSeed.w);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            vSpark = step(0.965, aSeed.w);
            float sz = mix(40.0, 120.0, aSeed.x * aSeed.x) * mix(1.0, 0.35, vSpark);
            gl_PointSize = sz * uPixelRatio / -mv.z;
            vFade = smoothstep(0.3, 3.0, -mv.z) * (1.0 - smoothstep(14.0, 26.0, -mv.z));
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uInk, uBone;
          uniform float uAlpha;
          varying float vSpark;
          varying float vFade;
          void main(){
            float d = length(gl_PointCoord - 0.5);
            // floco felpudo: borda irregular e macia
            float a = smoothstep(0.5, 0.0, d);
            a = pow(a, mix(1.6, 3.0, vSpark));
            if (a < 0.01) discard;
            vec3 col = mix(uInk, uBone, vSpark);
            gl_FragColor = vec4(col, a * vFade * uAlpha * mix(0.55, 0.9, vSpark));
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    [trail],
  );

  const pontos = useRef<Points>(null);
  useFrame((state) => {
    // passado o hero o pó está transparente, mas continuaria sendo desenhado floco por floco
    if (pontos.current) pontos.current.visible = live.heroVisible > 0.001;
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uTrail.value = trail.texture;
    material.uniforms.uAlpha.value = Math.max(live.heroVisible, 0);
  });

  return <points ref={pontos} geometry={geometry} material={material} frustumCulled={false} renderOrder={-1} />;
}
