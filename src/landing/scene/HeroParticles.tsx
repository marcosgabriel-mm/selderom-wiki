import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, NormalBlending, PerspectiveCamera, Points, ShaderMaterial, Vector3 } from 'three';
import { live } from '../store';
import { noise3 } from './glsl';
import type { TextSample } from './sampleText';
import type { Trail } from './Trail';

const O_INDEX = 6; // S E L D E R O M

interface Props {
  sample: TextSample;
  trail: Trail;
}

/**
 * SELDEROM em partículas: tinta preta com contorno de osso (a "marca sombria").
 * - live.intro (0..8) monta as letras uma a uma a partir de pó solto.
 * - o rastro do mouse desfaz a letra em pó preto que sobe e volta.
 * - live.zoom leva a câmera para dentro do "O".
 */
export function HeroParticles({ sample, trail }: Props) {
  const points = useRef<Points>(null);
  const { camera, size } = useThree();

  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    const seeds = new Float32Array(sample.count * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    g.setAttribute('position', new BufferAttribute(sample.home, 3));
    g.setAttribute('aSeed', new BufferAttribute(seeds, 4));
    g.setAttribute('aLetter', new BufferAttribute(sample.letter, 1));
    g.setAttribute('aEdge', new BufferAttribute(sample.edge, 1));
    return g;
  }, [sample]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uIntro: { value: 0 },
          uZoom: { value: 0 },
          uSize: { value: 26 },
          uPixelRatio: { value: Math.min(devicePixelRatio, 1.75) },
          uTrail: { value: trail.texture },
          uInk: { value: new Color('#060607') },
          uBone: { value: new Color('#f1ece1') },
          uOCenter: { value: new Vector3() },
          uAlpha: { value: 1 },
        },
        vertexShader: /* glsl */ `
          uniform float uTime, uIntro, uZoom, uSize, uPixelRatio;
          uniform sampler2D uTrail;
          uniform vec3 uOCenter;
          attribute vec4 aSeed;
          attribute float aLetter;
          attribute float aEdge;
          varying float vEdge;
          varying float vDust;
          varying float vAlpha;
          ${noise3}
          void main(){
            vec3 home = position;
            // montagem: cada letra entra em sequência, cada partícula com atraso próprio
            float lp = clamp(uIntro - aLetter, 0.0, 1.0);
            float e = clamp(lp * 1.6 - aSeed.w * 0.6, 0.0, 1.0);
            e = e * e * (3.0 - 2.0 * e);

            vec3 dir = normalize(aSeed.xyz - 0.5 + 1e-3);
            vec3 loose = home + dir * (1.2 + aSeed.w * 3.5) + vec3(0.0, -0.8, 1.5 * (aSeed.y - 0.5));
            loose += snoiseVec3(loose * 0.35 + uTime * 0.06) * 0.9;
            vec3 p = mix(loose, home, e);

            // respiração leve das letras montadas
            p += snoiseVec3(home * 2.2 + uTime * 0.25) * 0.012 * e;

            // rastro do mouse: a letra vira pó e sobe
            vec4 clip0 = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
            vec2 suv = clip0.xy / clip0.w * 0.5 + 0.5;
            vec4 tr = texture2D(uTrail, suv);
            float t = smoothstep(0.02, 0.9, tr.r) * e;
            vec3 swirl = snoiseVec3(home * 1.4 + vec3(0.0, uTime * 0.35, 0.0));
            p += (swirl * 0.55 + vec3(tr.g * 6.0, 0.5 + tr.b * 6.0, 0.6 * (aSeed.z - 0.5))) * t * (0.35 + aSeed.x * 0.9);

            // mergulho no O: as outras letras se afastam
            float isO = 1.0 - step(0.5, abs(aLetter - 6.0));
            vec3 away = normalize(vec3(home.xy - uOCenter.xy, 0.0) + 1e-3);
            p += away * uZoom * uZoom * (1.0 - isO * 0.7) * (2.0 + aSeed.y * 6.0);

            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            float sz = uSize * (0.55 + aSeed.y * 0.9) * (1.0 + t * 1.8) * mix(0.8, 1.0, e);
            gl_PointSize = sz * uPixelRatio / -mv.z;

            vEdge = aEdge;
            vDust = t;
            // some perto da câmera para não virar borrão gigante
            vAlpha = mix(0.35, 1.0, e) * smoothstep(0.15, 1.2, -mv.z);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uInk, uBone;
          uniform float uAlpha;
          varying float vEdge;
          varying float vDust;
          varying float vAlpha;
          void main(){
            vec2 c = gl_PointCoord - 0.5;
            float d = length(c);
            float a = smoothstep(0.5, 0.18, d);
            if (a < 0.01) discard;
            // contorno de osso que se apaga quando a letra vira pó
            float rim = vEdge * (1.0 - smoothstep(0.0, 0.5, vDust));
            vec3 col = mix(uInk, uBone, rim);
            gl_FragColor = vec4(col, a * vAlpha * uAlpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: NormalBlending,
      }),
    [trail],
  );

  const oCenter = sample.letterCenters[O_INDEX];
  const tmp = useMemo(() => new Vector3(), []);
  const edgeV = useMemo(() => new Vector3(), []);

  useFrame((state, dt) => {
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uIntro.value = live.intro;
    u.uZoom.value = live.zoom;
    u.uAlpha.value = live.heroVisible;
    u.uOCenter.value.set(oCenter.x, oCenter.y, 0);
    u.uTrail.value = trail.texture;
    if (points.current) points.current.visible = live.heroVisible > 0.001;

    // câmera: distância para o nome ocupar ~84% da largura; depois mergulha no O
    const cam = camera as PerspectiveCamera;
    const fovR = (cam.fov * Math.PI) / 180;
    const fit = (sample.width / 0.84) / (2 * Math.tan(fovR / 2) * (size.width / size.height));
    const z0 = Math.max(fit, (sample.height * 3.2) / (2 * Math.tan(fovR / 2)));
    const z = live.zoom;
    const ez = z * z * (3 - 2 * z);
    const mx = live.reducedMotion ? 0 : live.mouse.x * 0.25 * (1 - ez);
    const my = live.reducedMotion ? 0 : live.mouse.y * 0.15 * (1 - ez);
    tmp.set(oCenter.x * ez + mx, oCenter.y * ez + my, z0 + (-0.4 - z0) * Math.pow(ez, 1.6));
    cam.position.lerp(tmp, Math.min(1, dt * 6));
    cam.lookAt(oCenter.x * ez, oCenter.y * ez, -2);

    // posição do O na tela, para o portal escuro do DOM
    tmp.set(oCenter.x, oCenter.y, 0).project(cam);
    live.oScreen.x = (tmp.x * 0.5 + 0.5) * size.width;
    live.oScreen.y = (-tmp.y * 0.5 + 0.5) * size.height;
    const edge = edgeV.set(oCenter.x + oCenter.w * 0.5, oCenter.y, 0).project(cam);
    live.oScreen.r = Math.abs(edge.x - tmp.x) * 0.5 * size.width;
  });

  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} />;
}

