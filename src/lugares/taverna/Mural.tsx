import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CanvasTexture, MultiplyBlending, PlaneGeometry, ShaderMaterial, Vector3, type Mesh } from 'three';
import { cena } from '../palco/estado';
import { ARTE, noMundo, QUARTO, type Sala } from '../palco/sala';

/** O pedaço da parede da porta em que ficam os dois murais, e as seis folhas em branco dela (x, y, largura, altura na pintura). */
const TRECHO = { x: 330, y: 530, w: 880, h: 120 };
const FOLHAS: [number, number, number, number][] = [[361, 562, 36, 48], [403, 543, 51, 73], [459, 579, 36, 51], [1047, 568, 37, 50], [1089, 543, 50, 66], [1145, 580, 36, 49]];
/** as notas achadas nas casas: sempre as mesmas (a altura de cada uma na pauta, da esquerda para a direita) */
const MELODIA = [0, 2, 1, 4, 3, 5];

function desenhar() {
  const k = 3;
  const tela = document.createElement('canvas');
  [tela.width, tela.height] = [TRECHO.w * k, TRECHO.h * k];
  const c = tela.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, tela.width, tela.height);
  c.strokeStyle = c.fillStyle = '#2b1a12';
  FOLHAS.forEach(([x, y, w, h], n) => {
    c.save();
    c.scale(k, k);
    c.translate(x - TRECHO.x + w / 2, y - TRECHO.y + h / 2 + 3);
    c.rotate([-0.03, 0.02, 0.05, -0.04, 0.015, 0.04][n]);
    const [l, vao] = [w * 0.72, h * 0.055];
    const pautas = h > 60 ? 2 : 1;
    for (let p = 0; p < pautas; p++) {
      const y0 = pautas === 2 ? (p - 0.5) * h * 0.42 : 0;
      c.lineWidth = 0.45;
      for (let i = -2; i <= 2; i++) {
        c.beginPath();
        c.moveTo(-l / 2, y0 + i * vao);
        c.lineTo(l / 2, y0 + i * vao);
        c.stroke();
      }
      c.lineWidth = 0.8;
      MELODIA.forEach((alto, i) => {
        const [nx, ny] = [-l / 2 + ((i + 0.7) / MELODIA.length) * l, y0 + (2 - alto * 0.8) * vao];
        c.beginPath();
        c.ellipse(nx, ny, vao * 0.62, vao * 0.46, -0.4, 0, 7);
        c.fill();
        c.beginPath();
        c.moveTo(nx + vao * 0.55, ny);
        c.lineTo(nx + vao * 0.55, ny - vao * 2.6);
        c.stroke();
      });
    }
    c.restore();
  });
  const t = new CanvasTexture(tela);
  t.anisotropy = 4;
  return t;
}

/** Na S005, quem vira para a porta acha a melodia copiada nas folhas do mural. */
export function Mural({ sala }: { sala: Sala }) {
  const malha = useRef<Mesh>(null);
  const { geo, m, meio } = useMemo(() => {
    const z = sala.fundoEm(TRECHO.x + 90, TRECHO.y + 60) * 0.985;
    return {
      geo: new PlaneGeometry((TRECHO.w / ARTE.f) * z, (TRECHO.h / ARTE.f) * z),
      meio: noMundo(TRECHO.x + TRECHO.w / 2, TRECHO.y + TRECHO.h / 2, z, new Vector3(), sala.arte),
      m: new ShaderMaterial({
        vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'uniform sampler2D uTex;uniform float uTem;varying vec2 vUv;void main(){gl_FragColor=vec4(mix(vec3(1.),texture2D(uTex,vUv).rgb,uTem),1.);}',
        uniforms: { uTex: { value: desenhar() }, uTem: { value: 0 } },
        blending: MultiplyBlending,
        premultipliedAlpha: true,
        transparent: true,
        depthWrite: false,
      }),
    };
  }, [sala]);
  useFrame(() => {
    const tem = cena.agora.notas;
    m.uniforms.uTem.value = tem * 0.9;
    malha.current!.visible = tem > 0.01 || cena.aquecendo;
  });
  return (
    <group rotation-y={-2 * QUARTO}>
      <mesh ref={malha} geometry={geo} material={m} position={meio} frustumCulled={false} renderOrder={1} />
    </group>
  );
}
