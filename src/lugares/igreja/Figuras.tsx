import { useFrame, useLoader } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, PlaneGeometry, ShaderMaterial, TextureLoader, Vector3, type Mesh, type Texture } from 'three';
import { noise3 } from '../../landing/scene/glsl';
import { cena } from '../palco/estado';
import { degrausGLSL, luz, luzGLSL } from '../palco/luz';

const vertice = /* glsl */ `
varying vec2 vUv;varying vec3 vP;
void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.0);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;

/** desmancha em cinza de cima para baixo: uTem vai de 0 (não está) a 1 (inteiro) */
const cinza = /* glsl */ `
uniform float uTem;
float resto(vec2 uv,out float beira){
  float n=snoise(vec3(uv*vec2(5.,7.),uT*.12))*.5+snoise(vec3(uv*19.,3.))*.16;
  float q=uTem*1.9-.45-(uv.y-.5)*.7+n*.55;
  beira=smoothstep(.0,.05,q)*(1.-smoothstep(.05,.2,q))*step(.001,1.-uTem);
  return smoothstep(0.,.07,q);
}`;

/** A coisa de pé: corpo de tinta. Só a beira dos panos pega luz, e os olhos abrem quando querem. */
const fragVulto = /* glsl */ `
uniform sampler2D uTex;uniform float uOlhos;
varying vec2 vUv;varying vec3 vP;
${noise3}
${luzGLSL}
${degrausGLSL}
${cinza}
void main(){
  // o manto respira, e a barra dele é fumaça
  vec2 uv=vUv+vec2(sin(uT*.7+vUv.y*6.)*.004*(1.-vUv.y),0.);
  vec4 t=texture2D(uTex,uv);
  float fumo=snoise(vec3(vUv*vec2(5.,3.)+vec2(0.,-uT*.09),uT*.05));
  float beira;float a=t.a*resto(vUv,beira)*smoothstep(.0,.2,vUv.y-.02+fumo*.07);
  if(a<.01)discard;
  float k=degraus(alcance(uMaoEm,vP,.34))*uMao;
  // o fio de luz só acende na peça que está virada para o lampião
  float lado=.35+.65*smoothstep(-.5,.5,(uMaoEm.y-vP.y)*2.+abs(uMaoEm.x-vP.x));
  float l=t.r*t.r;
  vec3 cor=vec3(.0035,.0035,.005)+l*(vec3(.05,.06,.08)*uLua+VELA*k*2.6*lado+vec3(.25)*uDia)+t.r*VELA*k*.09;
  cor+=beira*vec3(.5,.42,.32);
  cor=sqrt(cor);
  // olhos de osso, com um pulso lento
  float o=t.g*uOlhos*(.82+.18*sin(uT*2.3));
  gl_FragColor=vec4(cor+vec3(.98,.93,.84)*o,max(a,o));
}`;

/** Gente e coisas pintadas: recebem a mesma luz da parede. */
const fragPintura = /* glsl */ `
uniform sampler2D uTex;uniform float uViva;
varying vec2 vUv;varying vec3 vP;
${noise3}
${luzGLSL}
${degrausGLSL}
${cinza}
void main(){
  vec4 t=texture2D(uTex,vUv);
  float beira;float a=t.a*resto(vUv,beira);
  if(a<.01)discard;
  vec3 c=t.rgb*t.rgb;
  float k=degraus(alcance(uMaoEm,vP,.5))*uMao;
  vec3 s=c*(uDia*.9+uLua*.16+uViva)+(c*1.4+.002)*VELA*k*1.5+(c+.003)*uBrilhoCor*degraus(alcance(uBrilhoEm,vP,.55))*uBrilho*.95;
  s+=beira*mix(vec3(.6,.5,.38),uBrilhoCor,.6);
  gl_FragColor=vec4(sqrt(s),a);
}`;

/** altura do chão da nave, no alto da escada, onde as figuras pisam (z de 1,3 a 1,7) */
const NAVE = -0.226;
const plano = new PlaneGeometry(1, 1);
const pintar = (tex: Texture, frag: string, extra: Record<string, { value: number }>) =>
  new ShaderMaterial({ vertexShader: vertice, fragmentShader: frag, uniforms: { ...luz, uTex: { value: tex }, uTem: { value: 0 }, ...extra }, transparent: true, depthWrite: false, side: DoubleSide });

const VERDE = new Vector3(0.3, 1, 0.5);
const CIANO = new Vector3(0.36, 0.95, 1);

/** a coisa enche a nave, da escada à claraboia */
const VULTO = { z: -1.55, alto: 1.08 };
/** Sonata de pé no alto da escada: da altura de gente grande perto do órgão, com os pés no chão da sala */
const SONATA = { x: 0.02, z: -1.5, alto: 0.32 };
/** acima do orbe, na mão que ela levanta */
const NA_MAO = new Vector3(SONATA.x + 0.27 * 0.75 * SONATA.alto, NAVE + 0.93 * SONATA.alto, SONATA.z + 0.01);

/** a sombra de quem pisa no chão */
const fragSombra = /* glsl */ `
uniform float uTem;varying vec2 vUv;varying vec3 vP;
void main(){float d=length(vUv-.5)*2.;gl_FragColor=vec4(.008,.008,.01,uTem*.8*smoothstep(1.,.15,d));}`;

export function Figuras({ base }: { base: string }) {
  const [tVulto, tSonata, tPedra, tOrbe, tLampiao] = useLoader(TextureLoader, [
    `${base}/vulto.webp`,
    '/recortes/filhas/sonata.webp',
    `${base}/pedra.webp`,
    `${base}/orbe.webp`,
    `${base}/lampiao.webp`,
  ]);
  const m = useMemo(
    () => ({
      vulto: pintar(tVulto, fragVulto, { uOlhos: { value: 0 } }),
      sonata: pintar(tSonata, fragPintura, { uViva: { value: 0.12 } }),
      sombra: pintar(tSonata, fragSombra, {}),
      pedra: pintar(tPedra, fragPintura, { uViva: { value: 0.55 } }),
      orbe: pintar(tOrbe, fragPintura, { uViva: { value: 0.85 } }),
      lampiao: pintar(tLampiao, fragPintura, { uViva: { value: 0.75 } }),
    }),
    [tVulto, tSonata, tPedra, tOrbe, tLampiao],
  );
  const r = useRef<Record<string, Mesh | null>>({});
  useFrame(({ clock, size }) => {
    const c = cena.agora;
    const t = clock.elapsedTime;
    const boia = cena.reduzido ? 0 : 1;
    // na tela em pé cabe menos sala: as três coisas se juntam
    const fecha = Math.min(1, Math.max(0.46, size.width / size.height / 1.05));
    const mostra = (nome: keyof typeof m, tem: number) => {
      m[nome].uniforms.uTem.value = tem;
      r.current[nome]!.visible = tem > 0.004 || cena.aquecendo;
      return r.current[nome]!;
    };
    // na tela em pé sobra pouca altura acima do texto: a coisa encolhe para a máscara caber
    const alto = VULTO.alto * (fecha < 0.9 ? 0.7 : 1);
    const vulto = mostra('vulto', c.vulto);
    vulto.scale.set((alto * 2) / 3, alto, 1);
    vulto.position.y = NAVE + alto * 0.49;
    m.vulto.uniforms.uOlhos.value = c.olhos * c.vulto;
    mostra('sonata', c.sonata);
    mostra('sombra', c.sonata);

    // a pedra começa na mão de Sonata; quando ela cai, as três coisas ficam no ar, lado a lado
    const solta = 1 - c.sonata;
    const vao = 0.165 * fecha;
    const porte = 0.42 + 0.24 * fecha;
    const pedra = mostra('pedra', c.pedra);
    pedra.position.set(0, 0.02, -1.22).lerp(NA_MAO, c.sonata);
    pedra.position.y += Math.sin(t * 0.9) * 0.008 * boia * (0.4 + 0.6 * solta);
    const tamanho = porte * (1 - 0.32 * c.sonata);
    pedra.scale.set(0.1 * tamanho, 0.178 * tamanho, 1);
    pedra.rotation.y = Math.sin(t * 0.6) * 0.35 * boia;
    const orbe = mostra('orbe', c.orbe);
    orbe.position.set(-vao, 0.01 + Math.sin(t * 0.8 + 2) * 0.009 * boia, -1.22);
    orbe.scale.setScalar(0.17 * porte);
    const lampiao = mostra('lampiao', c.lampiao);
    // na tela em pé o texto fica embaixo: o lampião sobe
    lampiao.position.set(vao * (1 - c.almas), 0.015 - (fecha < 0.9 ? -0.05 : 0.055) * c.almas + Math.sin(t * 0.7 + 4) * 0.008 * boia, -1.22);
    m.lampiao.uniforms.uViva.value = 0.75 + 1.1 * c.almas;
    lampiao.scale.set(0.145 * porte, 0.21 * porte, 1);
    lampiao.rotation.z = Math.sin(t * 0.9) * 0.05 * boia;

    luz.uBrilhoCor.value.lerpVectors(VERDE, CIANO, c.ciano);
    luz.uBrilho.value = c.brilho * (0.9 + 0.1 * Math.sin(t * 1.7));
    // a luz sai da pedra, do orbe ou do lampião aberto
    luz.uBrilhoEm.value.set(-vao * (1 - c.almas) * (1 - c.ciano), pedra.position.y * (1 - c.almas) - 0.04 * c.almas, -1.16);
    if (c.sonata) luz.uBrilhoEm.value.lerp(pedra.position, c.sonata);
  });
  const guarda = (nome: string) => (el: Mesh | null) => void (r.current[nome] = el);
  return (
    <>
      <mesh ref={guarda('vulto')} geometry={plano} material={m.vulto} position={[0, 0, VULTO.z]} renderOrder={2} />
      <mesh ref={guarda('sonata')} geometry={plano} material={m.sonata} position={[SONATA.x, NAVE + SONATA.alto * 0.495, SONATA.z]} scale={[SONATA.alto * 0.75, SONATA.alto, 1]} renderOrder={4} />
      <mesh ref={guarda('sombra')} geometry={plano} material={m.sombra} position={[SONATA.x - 0.01, NAVE + 0.006, SONATA.z]} rotation-x={-Math.PI / 2} scale={[0.26, 0.13, 1]} renderOrder={3} />
      <mesh ref={guarda('pedra')} geometry={plano} material={m.pedra} renderOrder={5} />
      <mesh ref={guarda('orbe')} geometry={plano} material={m.orbe} renderOrder={5} />
      <mesh ref={guarda('lampiao')} geometry={plano} material={m.lampiao} renderOrder={5} />
    </>
  );
}
