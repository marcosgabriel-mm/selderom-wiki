import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, ShaderMaterial, Vector3, type Mesh, type Points } from 'three';
import { sound } from '../../lib/audio';
import { cabeca, material, naParede } from '../palco/Brilhos';
import { cena, volta } from '../palco/estado';
import { degrausGLSL, luz } from '../palco/luz';
import { noMundo, QUARTO, type Sala } from '../palco/sala';
import { cordas, LUSTRE } from './cordas';

const PASSOS = 40;
/** em que ponto do alaúde (parede da lareira) cada corda acaba: do cavalete à pestana, na ordem em que saem do lustre, para não se cruzarem */
const noAlaude = (i: number): [number, number, number] => [3, 1155 + i * 2.6, 692 - i * 10];

/** Uma faixa por corda, medida na tela: do lampião até o alaúde. */
const vertice = /* glsl */ `
uniform vec3 uDe[7],uAte[7];uniform float uBate[7],uSobe[7],uAcesa[7],uT;uniform vec2 uTela;
attribute float aI;
varying float vS;varying float vQ;varying float vSobe;varying float vBate;varying float vAcesa;varying float vI;
void main(){
  int i=int(aI+.5);float t=position.x;
  mat4 pv=projectionMatrix*viewMatrix;
  vec4 a=pv*vec4(uDe[i],1.),b=pv*vec4(uAte[i],1.);
  if(a.w<.05||b.w<.05){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 A=a.xy/a.w*uTela*.5,B=b.xy/b.w*uTela*.5,dir=normalize(B-A),n=vec2(-dir.y,dir.x);
  float barriga=sin(3.14159*t);
  vec2 p=mix(A,B,t)-vec2(0.,uTela.y*.012)*barriga;
  p+=n*uTela.y*.016*uBate[i]*(barriga*sin(uT*46.+aI)+.45*sin(6.28318*t)*sin(uT*71.+aI*2.));
  p+=n*position.y*uTela.y*.0075;
  vS=position.y;vQ=t;vSobe=uSobe[i];vBate=uBate[i];vAcesa=uAcesa[i];vI=aI;
  gl_Position=vec4(p/(uTela*.5),0.,1.);
}`;
const fragmento = /* glsl */ `
uniform float uTem,uChama,uT;uniform vec2 uTela;
varying float vS;varying float vQ;varying float vSobe;varying float vBate;varying float vAcesa;varying float vI;
void main(){
  float px=uTela.y*.0075,d=abs(vS)*px;
  float fio=smoothstep(1.5,.5,d),halo=pow(max(0.,1.-abs(vS)),3.);
  // a luz sai do alaúde (1) e sobe até o lampião (0)
  float luz=vSobe<0.?0.:exp(-pow((vQ-1.+vSobe)*11.,2.));
  // enquanto ninguém toca, um reflexo corre pelas cordas, uma de cada vez
  float convite=uChama*exp(-pow((fract(uT*.16-vI*.06)*2.6-1.2+vQ-.6)*7.,2.));
  float k=.34+.2*vAcesa+vBate*.7+convite*.8;
  vec3 c=vec3(1.,.8,.52)*(fio*k+halo*(vBate*.35+vAcesa*.07+convite*.25))+vec3(1.,.9,.68)*luz*(fio*1.6+halo*1.2);
  gl_FragColor=vec4(c*uTem*smoothstep(0.,.04,vQ)*smoothstep(1.,.97,vQ),1.);
}`;

/** O halo dos sete lampiões do lustre, nas quatro paredes. */
function Lustre({ paredes }: { paredes: Sala[] }) {
  const pontos = useRef<Points>(null);
  const [g, m] = useMemo(() => {
    const pos = new Float32Array(4 * 7 * 3);
    const dado = new Float32Array(4 * 7 * 4);
    const p = new Vector3();
    for (let lado = 0, k = 0; lado < 4; lado++)
      LUSTRE.forEach(([, x, y], i) => {
        naParede(paredes, [lado, x, y], 0.95, p).toArray(pos, k * 3);
        dado.set([i, 0.75 + ((i * 0.37) % 1) * 0.3, 0, 0], k++ * 4);
      });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aD', new BufferAttribute(dado, 4));
    const m = material(
      /* glsl */ `${cabeca}
      void main(){
        vec4 v=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;
        gl_PointSize=uTela.y*.115*aD.y/max(.3,-v.z);
        vC=VELA;vA=uLustre[int(aD.x+.5)]*(.5+.07*sin(uT*8.*aD.y+aD.x)+.05*sin(uT*4.3+aD.x))*(1.-uDia*.45);
      }`,
      /* glsl */ `varying float vA;varying vec3 vC;${degrausGLSL}
      void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);gl_FragColor=vec4(vC*(degraus(a*a*a)+pow(a,14.)*.9)*vA,1.);}`,
    );
    m.depthTest = false;
    return [g, m];
  }, [paredes]);
  return <points ref={pontos} geometry={g} material={m} frustumCulled={false} renderOrder={1} />;
}

const suave = (t: number) => t * t * (3 - 2 * t);

/** Sete cordas do lustre ao alaúde. Cada nota sobe pela corda e acende um lampião; com os sete acesos, o sol nasce na janela. */
export function Cordas({ paredes }: { paredes: Sala[] }) {
  const malha = useRef<Mesh>(null);
  const espera = useRef(0);
  const { geo, m, de, ate } = useMemo(() => {
    const n = 7 * (PASSOS + 1) * 2;
    const [pos, qual, indice] = [new Float32Array(n * 3), new Float32Array(n), [] as number[]];
    for (let i = 0, k = 0; i < 7; i++)
      for (let j = 0; j <= PASSOS; j++, k += 2) {
        for (const l of [0, 1]) {
          pos.set([j / PASSOS, l * 2 - 1, 0], (k + l) * 3);
          qual[k + l] = i;
        }
        if (j < PASSOS) indice.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('aI', new BufferAttribute(qual, 1));
    geo.setIndex(indice);
    const de = LUSTRE.map(([, x, y]) => naParede(paredes, [3, x, y + 16], 0.95, new Vector3()));
    const ate = LUSTRE.map((_, i) => naParede(paredes, noAlaude(i), 0.97, new Vector3()));
    const m = new ShaderMaterial({
      vertexShader: vertice,
      fragmentShader: fragmento,
      uniforms: {
        uT: luz.uT, uTela: luz.uTela, uDe: { value: de }, uAte: { value: ate }, uBate: { value: cordas.bate }, uSobe: { value: cordas.sobe }, uAcesa: { value: cordas.luz },
        uTem: { value: 0 }, uChama: { value: 0 },
      },
      side: DoubleSide,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    // o sol nasce onde a pintura da frente o mostra
    noMundo(768, 600, 4, luz.uSolEm.value, paredes[0].arte);
    // e o alaúde tem um resto de luz só dele
    naParede(paredes, [3, 1150, 640], 0.8, luz.uBrilhoEm.value);
    luz.uBrilhoCor.value.set(1, 0.78, 0.5);
    return { geo, m, de, ate };
  }, [paredes]);
  const p = useMemo(() => new Vector3(), []);

  useFrame(({ camera }, dt0) => {
    const dt = Math.min(dt0, 0.05);
    const c = cena.agora;
    let todas = true;
    let mudou = false;
    for (let i = 0; i < 7; i++) {
      cordas.bate[i] *= cena.reduzido ? 0 : Math.exp(-dt * 2.4);
      if (cordas.sobe[i] >= 0 && (cordas.sobe[i] += dt / 0.6) >= 1) {
        cordas.sobe[i] = -1;
        cordas.acesa[i] = mudou = true;
      }
      cordas.luz[i] += ((cordas.acesa[i] ? 1 : 0) - cordas.luz[i]) * (1 - Math.exp(-dt * 5));
      luz.uLustre.value[i] = Math.min(1, c.lustre + cordas.luz[i] * c.cordas);
      todas &&= cordas.acesa[i];
    }
    // um respiro depois da sétima, e então o sol
    espera.current = todas ? espera.current + dt : 0;
    if (espera.current > 1.5 && !cordas.nasceu) {
      cordas.nasceu = mudou = true;
      sound.amanhece();
    }
    const passo = (cordas.nasceu ? 1 : -1) * (cena.reduzido ? 1 : cordas.nasceu ? dt / 6 : dt / 1.4);
    cordas.sol = Math.max(0, Math.min(1, cordas.sol + passo));
    if (mudou) cordas.avisar?.([...cordas.acesa], cordas.nasceu);
    const sol = suave(cordas.sol) * c.cordas;
    // a luz chega primeiro; o olhar vai atrás dela, até a janela
    const vai = suave(Math.max(0, (cordas.sol - 0.25) / 0.75)) * c.cordas;
    cena.desvio = vai * (4 * QUARTO - c.vira);
    // e a câmera se afasta para caber a sala inteira
    cena.recuo = vai * 0.75;
    luz.uSol.value = sol;
    luz.uBrilho.value = c.brilho * (1 - sol);
    luz.uDia.value = Math.max(c.dia, sol * 0.9);

    const defronte = Math.abs(volta(cena.olhar - c.vira)) < 0.7;
    m.uniforms.uTem.value = Math.max(0, c.cordas * 2 - 1) * (1 - sol) ** 2;
    m.uniforms.uChama.value = cordas.tocou || cena.reduzido ? 0 : 1;
    malha.current!.visible = (m.uniforms.uTem.value > 0.003 && defronte) || cena.aquecendo;
    if (c.cordas > 0.9)
      for (let i = 0; i < 7; i++) {
        const q = cordas.pontas[i];
        p.copy(de[i]).project(camera);
        [q[0], q[1]] = [p.x, p.y];
        p.copy(ate[i]).project(camera);
        [q[2], q[3]] = [p.x, p.y];
      }
  });
  return (
    <>
      <Lustre paredes={paredes} />
      <mesh ref={malha} geometry={geo} material={m} frustumCulled={false} renderOrder={7} />
    </>
  );
}
