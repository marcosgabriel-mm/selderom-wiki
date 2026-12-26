import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, MathUtils, ShaderMaterial, Vector3, type IUniform } from 'three';
import { cena } from './estado';
import { degrausGLSL, luz, luzGLSL } from './luz';
import { CHAO, noMundo, QUARTO, type Sala } from './sala';

/** chama: o halo cai em anéis quando a luz da sala cai em degraus */
const chama = /* glsl */ `varying float vA;varying vec3 vC;${degrausGLSL}
void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);gl_FragColor=vec4(vC*(degraus(a*a*a)+pow(a,14.)*.9)*vA,1.);}`;

const EIXO = new Vector3(0, 1, 0);
export const pontos = (n: number, preencher: (i: number, p: Vector3) => [number, number, number, number]) => {
  const pos = new Float32Array(n * 3);
  const dado = new Float32Array(n * 4);
  const p = new Vector3();
  for (let i = 0; i < n; i++) {
    dado.set(preencher(i, p), i * 4);
    p.toArray(pos, i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aD', new BufferAttribute(dado, 4));
  return g;
};
export const material = (vertexShader: string, fragmentShader: string, extra: Record<string, IUniform> = {}) =>
  new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...luz, ...extra }, transparent: true, depthWrite: false, blending: AdditiveBlending });
export const cabeca = `attribute vec4 aD;uniform vec2 uTela;varying float vA;varying vec3 vC;${luzGLSL}`;
export const redondo = /* glsl */ `varying float vA;varying vec3 vC;
void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);gl_FragColor=vec4(vC*(a*a*a+pow(a,14.)*.9)*vA,1.);}`;

/** Poeira no ar: só existe onde bate luz. */
export function Poeira({ n }: { n: number }) {
  const [g, m] = useMemo(
    () => [
      pontos(n, (i, p) => {
        const z = 0.5 + Math.random() * 1.9;
        p.set((Math.random() - 0.5) * (0.5 + z * 0.8), CHAO + Math.random() * (0.4 + z * 0.4), -z);
        if (i % 3 === 0) p.applyAxisAngle(EIXO, Math.ceil(Math.random() * 3) * QUARTO);
        return [Math.random() * 6.28, 0.5 + Math.random(), Math.random(), 0];
      }),
      material(
        /* glsl */ `${cabeca}
        void main(){
          vec3 p=position;float t=uT*.05*aD.y+aD.x;
          p+=vec3(sin(t*3.+aD.x),sin(t*2.3+aD.z*6.),cos(t*2.7))*.06;
          vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
          gl_PointSize=uTela.y*.0032*(.5+aD.z)/max(.25,-v.z);
          vC=mix(VELA,vec3(1.,.93,.8),uDia);
          vA=(uDia*.3*smoothstep(-.3,.5,p.y+.2)+alcance(uMaoEm,p,.34)*uMao*.9+alcance(uBrilhoEm,p,.5)*uBrilho*.5)*(.6+.4*sin(uT*aD.y+aD.x));
        }`,
        redondo,
      ),
    ],
    [n],
  );
  return <points geometry={g} material={m} frustumCulled={false} renderOrder={6} />;
}

/** Ponto [x, y] da arte da parede `lado`, encostado nela (perto < 1 traz para a frente), já virado para o lugar dela na roda. */
export const naParede = (paredes: Sala[], [lado, x, y]: Chama, perto: number, p: Vector3) => {
  const s = paredes[lado];
  return noMundo(x, y, s.fundoEm(x, y) * perto, p, s.arte).applyAxisAngle(EIXO, -lado * QUARTO);
};
/** onde há uma chama: [parede, x, y] na arte dela, e o tamanho (1 é uma vela). Tamanho negativo: ilumina a parede, mas o pilar esconde a chama */
export type Chama = [number, number, number, number?];
/** Quanto cada ponto da parede recebe dos lampiões dela (x) e do lustre (y). Calculado uma vez, por vértice: no shader não custa nada. */
export function banhar(paredes: Sala[], chamas: Chama[], lustre: Chama[]) {
  const [luzEm, p] = [new Vector3(), new Vector3()];
  paredes.forEach((s, lado) => {
    const pos = s.geo.getAttribute('position') as BufferAttribute;
    const luzes = new Float32Array(pos.count * 2);
    const somar = (x: number, y: number, raio: number, canal: 0 | 1) => {
      noMundo(x, y, s.fundoEm(x, y) * 0.93, luzEm, s.arte);
      for (let i = 0; i < pos.count; i++) {
        const d = p.fromBufferAttribute(pos, i).distanceTo(luzEm) / raio;
        if (d < 2.6) luzes[i * 2 + canal] += (1 / (1 + d * d * 3.2)) * MathUtils.smoothstep(-d, -2.6, -0.4);
      }
    };
    for (const [onde, x, y, tam = 1] of chamas) if (onde === lado) somar(x, y, 0.42 * Math.abs(tam), 0);
    // de longe o lustre é uma luz só, no meio dos sete
    const n = lustre.length;
    somar(lustre.reduce((a, c) => a + c[1], 0) / n, lustre.reduce((a, c) => a + c[2], 0) / n + 40, 1.15, 1);
    s.geo.setAttribute('aLuz', new BufferAttribute(luzes, 2));
  });
}
/** pares iguais dos dois lados do meio da pintura */
export const pares = (lado: number, pts: [number, number][]) => pts.flatMap(([d, y]) => (d ? [[lado, 768 - d, y], [lado, 768 + d, y]] : [[lado, 768, y]]) as Chama[]);
export function Velas({ paredes, onde }: { paredes: Sala[]; onde: Chama[] }) {
  const uVelas = useRef({ value: 0 }).current;
  const [g, m] = useMemo(
    () => [
      pontos(onde.length, (i, p) => {
        naParede(paredes, onde[i], 0.96, p);
        return [Math.random() * 6.28, (0.7 + Math.random() * 0.6) * Math.max(0, onde[i][3] ?? 1), i % 6, 0];
      }),
      material(
        /* glsl */ `${cabeca} uniform float uVelas;
        void main(){
          vec4 v=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;
          gl_PointSize=uTela.y*.11*aD.y/max(.3,-v.z);
          vC=VELA;
          // cada uma se apaga na sua hora
          vA=smoothstep(aD.z*.1,aD.z*.1+.4,uVelas)*(.5+.08*sin(uT*9.*aD.y+aD.x)+.06*sin(uT*4.1+aD.x))*(1.-uDia*.45);
        }`,
        chama,
        { uVelas },
      ),
    ],
    [paredes, onde, uVelas],
  );
  // o halo é maior que a vela: sem isto a coluna da frente o cortaria com uma linha reta
  m.depthTest = false;
  useFrame(() => void (uVelas.value = cena.agora.velas));
  return <points geometry={g} material={m} frustumCulled={false} renderOrder={1} />;
}

/** O lampião de quem visita: uma chama pequena onde o mouse está. */
export function Mao() {
  const [g, m] = useMemo(
    () => [
      pontos(1, (_, p) => {
        p.set(0, 0, 0);
        return [0, 0, 0, 0];
      }),
      material(
        /* glsl */ `${cabeca}
        void main(){
          vec4 v=viewMatrix*vec4(uMaoEm,1.);gl_Position=projectionMatrix*v;
          gl_PointSize=uTela.y*.3;vC=VELA;vA=uMao*(.42+.03*sin(uT*7.3)+.025*sin(uT*3.1));
        }`,
        chama,
      ),
    ],
    [],
  );
  // quem carrega o lampião está na frente de tudo: nenhuma coluna corta o halo
  m.depthTest = false;
  return <points geometry={g} material={m} frustumCulled={false} renderOrder={8} />;
}

const OSSO = new Vector3(0.95, 0.86, 0.72);
/** O que espera do lado de fora: pares de olhos, em `onde`. Somem quando a luz chega perto. `cor` troca o osso por outra, e `foge` diz o quanto a luz precisa chegar perto. */
export function Fora({ paredes, onde, cor = OSSO, foge = 1 }: { paredes: Sala[]; onde: Chama[]; cor?: Vector3; foge?: number }) {
  const n = onde.length;
  const uFora = useRef({ value: 0 }).current;
  const [g, m] = useMemo(
    () => [
      pontos(n, (i, p) => {
        naParede(paredes, onde[i], 0.94, p);
        // os que estão longe levam um tamanho maior, senão somem
        return [i * 2.4, 0.7 + ((i * 0.73) % 1) * 0.7, (i % 10) / 10, onde[i][3] ?? 1];
      }),
      material(
        /* glsl */ `${cabeca} uniform float uFora,uFoge;uniform vec3 uCorOlho;varying float vG;
        void main(){
          vec4 v=viewMatrix*vec4(position+vec3(sin(uT*.31+aD.x)*.012,sin(uT*.23+aD.x)*.008,0.),1.);gl_Position=projectionMatrix*v;
          gl_PointSize=uTela.y*.036*aD.y*aD.w/max(.4,-v.z);
          // piscam cada par no seu tempo e fogem do lampião
          float pisca=smoothstep(.0,.04,abs(fract(uT*.11*aD.y+aD.x)-.5));
          float foge=smoothstep(.28*uFoge,.55*uFoge,distance(normalize(uMaoEm),normalize(position)));
          vG=pisca;vC=uCorOlho;vA=smoothstep(aD.z*.6,aD.z*.6+.4,uFora)*mix(1.,foge,uMao);
        }`,
        /* glsl */ `varying float vA;varying vec3 vC;varying float vG;
        void main(){
          vec2 p=(gl_PointCoord-.5)*2.;p.x=abs(p.x)-.42;p.y+=p.x*.35;
          float d=length(p*vec2(3.4,9.5/max(vG,.06)));
          gl_FragColor=vec4(vC*(smoothstep(1.,.55,d)+smoothstep(3.2,0.,d)*.16)*vA,1.);
        }`,
        { uFora, uCorOlho: { value: cor }, uFoge: { value: foge } },
      ),
    ],
    [n, uFora, paredes, onde, cor, foge],
  );
  useFrame(() => void (uFora.value = cena.agora.fora));
  return <points geometry={g} material={m} frustumCulled={false} renderOrder={6} />;
}
