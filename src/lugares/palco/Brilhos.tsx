import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial, Vector3, type IUniform } from 'three';
import { cena } from './estado';
import { degrausGLSL, luz, luzGLSL } from './luz';
import { CHAO, noMundo, QUARTO, type Sala } from './sala';

/** chama: o halo cai em anéis quando a luz da sala cai em degraus */
const chama = /* glsl */ `varying float vA;varying vec3 vC;${degrausGLSL}
void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);gl_FragColor=vec4(vC*(degraus(a*a*a)+pow(a,14.)*.9)*vA,1.);}`;

const EIXO = new Vector3(0, 1, 0);
const pontos = (n: number, preencher: (i: number, p: Vector3) => [number, number, number, number]) => {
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
const material = (vertexShader: string, fragmentShader: string, extra: Record<string, IUniform> = {}) =>
  new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...luz, ...extra }, transparent: true, depthWrite: false, blending: AdditiveBlending });
const cabeca = `attribute vec4 aD;uniform vec2 uTela;varying float vA;varying vec3 vC;${luzGLSL}`;
const redondo = /* glsl */ `varying float vA;varying vec3 vC;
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
const naParede = (paredes: Sala[], [lado, x, y]: [number, number, number], perto: number, p: Vector3) => {
  const s = paredes[lado];
  return noMundo(x, y, s.fundoEm(x, y) * perto, p, s.arte).applyAxisAngle(EIXO, -lado * QUARTO);
};
/** onde há uma vela acesa: [parede, x, y] na arte dela */
const VELAS: [number, number, number][] = [
  ...[[30, 505], [75, 550], [140, 582], [163, 610], [630, 550], [585, 600]].map(([x, y]) => [0, x, y] as [number, number, number]),
  ...[[325, 718], [261, 784], [168, 829]].flatMap(([d, y]) => [[1, 368 - d, y], [1, 368 + d, y]] as [number, number, number][]),
  ...[[336, 742], [270, 809], [174, 856]].flatMap(([d, y]) => [[2, 368 - d, y], [2, 368 + d, y]] as [number, number, number][]),
  ...[[221, 761], [159, 830]].flatMap(([d, y]) => [[3, 368 - d, y], [3, 368 + d, y]] as [number, number, number][]),
];
export function Velas({ paredes }: { paredes: Sala[] }) {
  const uVelas = useRef({ value: 0 }).current;
  const [g, m] = useMemo(
    () => [
      pontos(VELAS.length, (i, p) => {
        naParede(paredes, VELAS[i], 0.96, p);
        return [Math.random() * 6.28, 0.7 + Math.random() * 0.6, i % 6, 0];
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
    [paredes, uVelas],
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

/** O que espera do lado de fora: pares de olhos entre as colunas e, atrás, na porta aberta. Somem quando a luz chega perto. */
// na nave, nenhum à esquerda de x 90: é onde fica o texto
const OLHOS: [number, number, number][] = [
  ...[[96, 700], [150, 660], [196, 700], [548, 690], [596, 706], [640, 650], [566, 630], [688, 604], [700, 700], [742, 628]].map(([x, y]) => [0, x, y] as [number, number, number]),
  ...[[318, 1040], [352, 1078], [392, 1052], [424, 1088], [336, 984], [402, 992], [370, 1016], [364, 930], [416, 944], [312, 1092], [384, 1106], [150, 1010], [96, 960], [590, 1020], [648, 966]].map(([x, y]) => [2, x, y] as [number, number, number]),
  ...[[1, 120, 940], [1, 610, 930], [3, 130, 900], [3, 600, 920], [3, 368, 860]] as [number, number, number][],
];
export function Fora({ paredes }: { paredes: Sala[] }) {
  const n = OLHOS.length;
  const uFora = useRef({ value: 0 }).current;
  const [g, m] = useMemo(
    () => [
      pontos(n, (i, p) => {
        naParede(paredes, OLHOS[i], 0.94, p);
        // os da porta estão longe: um pouco maiores, senão somem
        return [i * 2.4, 0.7 + ((i * 0.73) % 1) * 0.7, (i % 10) / 10, OLHOS[i][0] === 2 ? 2.1 : 1];
      }),
      material(
        /* glsl */ `${cabeca} uniform float uFora;varying float vG;
        void main(){
          vec4 v=viewMatrix*vec4(position+vec3(sin(uT*.31+aD.x)*.012,sin(uT*.23+aD.x)*.008,0.),1.);gl_Position=projectionMatrix*v;
          gl_PointSize=uTela.y*.036*aD.y*aD.w/max(.4,-v.z);
          // piscam cada par no seu tempo e fogem do lampião
          float pisca=smoothstep(.0,.04,abs(fract(uT*.11*aD.y+aD.x)-.5));
          float foge=smoothstep(.28,.55,distance(normalize(uMaoEm),normalize(position)));
          vG=pisca;vC=vec3(.95,.86,.72);vA=smoothstep(aD.z*.6,aD.z*.6+.4,uFora)*mix(1.,foge,uMao);
        }`,
        /* glsl */ `varying float vA;varying vec3 vC;varying float vG;
        void main(){
          vec2 p=(gl_PointCoord-.5)*2.;p.x=abs(p.x)-.42;p.y+=p.x*.35;
          float d=length(p*vec2(3.4,9.5/max(vG,.06)));
          gl_FragColor=vec4(vC*(smoothstep(1.,.55,d)+smoothstep(3.2,0.,d)*.16)*vA,1.);
        }`,
        { uFora },
      ),
    ],
    [n, uFora, paredes],
  );
  useFrame(() => void (uFora.value = cena.agora.fora));
  return <points geometry={g} material={m} frustumCulled={false} renderOrder={6} />;
}

const RASTRO = 30;
/** As almas saem do lampião girando até a claraboia. Uma delas não sobe: vai atrás de quem está olhando. */
export function Almas({ n }: { n: number }) {
  const uAlmas = useRef({ value: 0 }).current;
  const [g, m] = useMemo(
    () => [
      pontos(n * RASTRO, (i, p) => {
        const alma = Math.floor(i / RASTRO);
        p.set(((alma * 0.618) % 1) * 6.28, (alma * 0.377) % 1, (alma * 0.731) % 1);
        return [alma / n, (i % RASTRO) / RASTRO, 0, 0];
      }),
      material(
        /* glsl */ `${cabeca} uniform float uAlmas;
        void main(){
          // uma em cada três dá a volta por fora dos pilares: é preciso virar para ver
          float roda=step(.66,fract(aD.x*17.3));
          float s=fract(uT*(.045+.03*position.z)*(1.-.45*roda)+aD.x)-aD.y*mix(.085,.036,roda);
          float k=max(s,0.);
          float abre=.02+.34*pow(k,.6)*(.45+.75*position.y);
          float ang=position.x+k*(9.+5.*position.z)+uT*.12;
          vec3 p=vec3(cos(ang)*abre,-.04+k*k*.95+k*.3,-1.2-.75*k+sin(ang)*abre*.75);
          float ang2=position.x+k*4.5+uT*.1,raio=.42+.5*position.z;
          p=mix(p,vec3(sin(ang2)*raio,-.22+k*(.7+.35*position.y),-cos(ang2)*raio),roda);
          p.x+=sin(uT*.9+aD.x*40.+aD.y*2.)*.012;
          vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
          float cauda=1.-aD.y;
          gl_PointSize=uTela.y*.038*(.3+.7*cauda)*(.6+position.z*.7)/max(.35,-v.z);
          vC=mix(vec3(.22,.85,.95),vec3(.8,1.,1.),cauda*cauda);
          vA=uAlmas*step(0.,s)*smoothstep(0.,.05,s)*smoothstep(1.,.75,s)*cauda*cauda*.3;
        }`,
        redondo,
        { uAlmas },
      ),
    ],
    [n, uAlmas],
  );

  // a que fica: um fio de pontos que corre atrás da mão
  const N = 26;
  const { fio, mFio } = useMemo(
    () => ({
      fio: pontos(N, (i, p) => {
        p.set(0, 0, -1.1);
        return [i / N, 0, 0, 0];
      }),
      mFio: material(
        /* glsl */ `${cabeca} uniform float uAlmas;
        void main(){
          vec4 v=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;
          float c=1.-aD.x;gl_PointSize=uTela.y*.075*(.25+.75*c)/max(.35,-v.z);
          vC=mix(vec3(.3,.9,1.),vec3(1.,.98,.92),c);vA=uAlmas*c*c*(.85+.15*sin(uT*3.));
        }`,
        redondo,
        { uAlmas },
      ),
    }),
    [uAlmas],
  );
  const alvo = useMemo(() => new Vector3(), []);
  useFrame((_, dt) => {
    uAlmas.value = cena.agora.almas;
    if (uAlmas.value < 0.01) return;
    const a = fio.getAttribute('position') as BufferAttribute;
    const p = a.array as Float32Array;
    const t = luz.uT.value;
    alvo.copy(luz.uMaoEm.value);
    alvo.x += Math.sin(t * 1.9) * 0.035;
    alvo.y += Math.cos(t * 1.4) * 0.03;
    const k = Math.min(1, dt * 3.2);
    for (let i = 0; i < 3; i++) p[i] += (alvo.getComponent(i) - p[i]) * k;
    const segue = Math.min(1, dt * 26);
    for (let i = N - 1; i > 0; i--) for (let e = 0; e < 3; e++) p[i * 3 + e] += (p[i * 3 - 3 + e] - p[i * 3 + e]) * segue;
    a.needsUpdate = true;
  });
  return (
    <>
      <points geometry={g} material={m} frustumCulled={false} renderOrder={7} />
      <points geometry={fio} material={mFio} frustumCulled={false} renderOrder={9} />
    </>
  );
}
