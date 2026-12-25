import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, CanvasTexture, PlaneGeometry, ShaderMaterial, Vector3, type Group } from 'three';
import { lugares } from '../dados';
import { cena } from '../palco/estado';
import { luz, luzGLSL } from '../palco/luz';
import { ARTE, noMundo, type Sala } from '../palco/sala';

const FALAS = lugares.get('cria-trilhas')!.cenas.find((c) => c.falas)!.falas!;
/** de onde vem cada uma, na pintura: x, y, distância e altura da letra em px. Mathew grita do andar de baixo */
const ONDE: [number, number, number, number][] = [
  [980, 400, 1.9, 34],
  [610, 512, 2.2, 32],
  [1040, 566, 1.9, 34],
  [745, 325, 2.6, 34],
  [860, 745, 1.45, 34],
];
/** em pé cabe menos parede: uma embaixo da outra */
const EM_PE: [number, number, number, number][] = [
  [768, 395, 1.9, 23],
  [712, 490, 2.2, 25],
  [815, 555, 1.9, 25],
  [745, 625, 2.6, 25],
  [775, 690, 1.45, 20],
];
const [W, H] = [1024, 224];
const FONTE = 'italic 600 82px "Cormorant Garamond Variable"';

function escrever(tela: HTMLCanvasElement, quem: string, texto: string) {
  const c = tela.getContext('2d')!;
  c.clearRect(0, 0, W, H);
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.font = FONTE;
  // frase comprida quebra em duas
  const palavras = texto.split(' ');
  const linhas = [''];
  for (const p of palavras) {
    const junto = `${linhas[linhas.length - 1]} ${p}`.trim();
    if (c.measureText(junto).width > W - 40) linhas.push(p);
    else linhas[linhas.length - 1] = junto;
  }
  linhas.forEach((l, i) => c.fillText(l, W / 2, 76 + i * 72));
  c.font = '500 25px "JetBrains Mono Variable"';
  c.globalAlpha = 0.75;
  c.fillText(quem.toUpperCase().split('').join('\u200a\u200a'), W / 2, 76 + linhas.length * 72 - 24);
}

/** S023, 2:15 da manhã: o que cada um gritou está escrito no escuro, e a luz é que acha. */
export function Falas({ sala, emPe }: { sala: Sala; emPe: boolean }) {
  const grupo = useRef<Group>(null);
  const pecas = useMemo(
    () =>
      FALAS.map((f, i) => {
        const tela = document.createElement('canvas');
        [tela.width, tela.height] = [W, H];
        const tex = new CanvasTexture(tela);
        tex.anisotropy = 4;
        const [x, y, z, alto] = (emPe ? EM_PE : ONDE)[i % ONDE.length];
        const k = ((alto / 82) * z) / ARTE.f;
        return {
          f,
          tela,
          tex,
          em: noMundo(x, y, z, new Vector3(), sala.arte),
          geo: new PlaneGeometry(W * k, H * k),
          m: new ShaderMaterial({
            vertexShader: /* glsl */ `uniform float uT,uN;varying vec2 vUv;varying vec3 vP;
            void main(){vUv=uv;vec4 p=modelMatrix*vec4(position+vec3(0.,sin(uT*.7+uN*2.)*.006,0.),1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
            fragmentShader: /* glsl */ `uniform sampler2D uTex;uniform float uTem,uN;varying vec2 vUv;varying vec3 vP;
            ${luzGLSL}
            void main(){
              float a=texture2D(uTex,vUv).a;
              float perto=alcance(uMaoEm,vP,.42)*uMao;
              gl_FragColor=vec4(mix(vec3(.62,.68,.8),vec3(1.,.9,.7),min(1.,perto*1.5))*a*uTem*(.16+1.25*perto),1.);
            }`,
            uniforms: { ...luz, uTex: { value: tex }, uTem: { value: 0 }, uN: { value: i } },
            transparent: true,
            depthTest: false,
            depthWrite: false,
            blending: AdditiveBlending,
          }),
        };
      }),
    [sala, emPe],
  );
  useEffect(() => {
    let vivo = true;
    // a letra do site pode chegar depois da sala
    Promise.all([document.fonts.load(FONTE, 'A'), document.fonts.load('500 25px "JetBrains Mono Variable"', 'A')]).finally(() => {
      if (vivo)
        for (const p of pecas) {
          escrever(p.tela, p.f.quem, p.f.texto);
          p.tex.needsUpdate = true;
        }
    });
    return () => {
      vivo = false;
    };
  }, [pecas]);
  useFrame(() => {
    const tem = cena.agora.falas;
    pecas.forEach((p, i) => (p.m.uniforms.uTem.value = Math.max(0, Math.min(1, tem * 2.2 - 0.6 - i * 0.12))));
    grupo.current!.visible = tem > 0.01 || cena.aquecendo;
  });
  return (
    <group ref={grupo}>
      {pecas.map((p) => (
        <mesh key={p.f.texto} geometry={p.geo} material={p.m} position={p.em} frustumCulled={false} renderOrder={6} />
      ))}
    </group>
  );
}
