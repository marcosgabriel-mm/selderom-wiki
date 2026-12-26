import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, MathUtils, PlaneGeometry, ShaderMaterial, TextureLoader, Vector3, type Group, type IUniform, type Mesh, type Points } from 'three';
import { noise3 } from '../../landing/scene/glsl';
import { cabeca, material, pontos } from '../palco/Brilhos';
import { cena } from '../palco/estado';
import { degrausGLSL, luz, luzGLSL } from '../palco/luz';
import { noMundo, QUARTO, type Sala } from '../palco/sala';

/** o relógio da rua (Loja.tsx): de 0 a 1 a tarde vira noite, e em SOME ela já não está no telhado */
export const rua = { t: 0 };
export const SOME = 0.6;
const METRO = 0.24;
const NO_CHAO = -0.36;
const TELHADO = { x: 706, y: 465, z: 2.75 };

const vertice = /* glsl */ `varying vec2 vUv;varying vec3 vP;
void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
const comum = `varying vec2 vUv;varying vec3 vP;uniform float uTem;${noise3}${luzGLSL}${degrausGLSL}`;

/** O que sai do caldeirão: sobe torcendo, em três tons de tinta, e muda de cor no caminho. */
const fragVapor = /* glsl */ `${comum}
void main(){
  vec2 q=vec2(vUv.x-.5,vUv.y);
  float sobe=uT*.15,n=snoise(vec3(q.x*3.,q.y*2.4-sobe*2.4,uT*.07)),f=snoise(vec3(q.x*8.,q.y*6.-sobe*5.,3.));
  float x=q.x+(n*.11+f*.035)*smoothstep(0.,.5,q.y)+.05*sin(q.y*7.-uT*.5)*q.y;
  float largo=mix(.19,.3,q.y);
  float d=smoothstep(largo,largo*.35,abs(x))*(.66+.42*n+.24*f)*smoothstep(1.,.3,q.y+.12*n)*smoothstep(0.,.06,q.y);
  float k=(smoothstep(.14,.17,d)+smoothstep(.36,.39,d)+smoothstep(.62,.65,d))/3.;
  float vez=snoise(vec3(q.y*1.2-sobe*1.3,uT*.04,8.));
  vec3 c=mix(vec3(.24,.09,.36),vec3(.5,.24,.1),smoothstep(-.35,.3,vez));
  c=mix(c,vec3(.14,.3,.09),smoothstep(.3,.75,vez));
  c*=.55+.5*uLampioes+1.3*alcance(uMaoEm,vP,.4)*uMao;
  gl_FragColor=vec4(sqrt(c),k*.62*uTem);
}`;
/** A bruma dos perfumes. Sozinha não tem forma; com a luz perto, é de quem os levou. */
const fragBruma = /* glsl */ `${comum}
uniform sampler2D uTex;uniform vec2 uCabe;
void main(){
  vec2 q=vec2(vUv.x-.5,vUv.y);
  float t=uT*.05,n=snoise(vec3(q*vec2(4.6,3.4)+vec2(t,-t*2.),t)),f=snoise(vec3(q*vec2(11.,9.)+vec2(-t*2.,-t*4.),5.));
  float k=degraus(alcance(uMaoEm,vP,.4))*uMao;
  float acha=smoothstep(.05,.34,k+n*.05);
  // a figura treme como coisa de fumaça, e assenta com a luz
  vec2 g=vec2(q.x/uCabe.x+.5,(q.y-.03)/uCabe.y)+vec2(n,f)*mix(.05,.008,acha);
  vec4 fig=g.x>0.&&g.x<1.&&g.y>0.&&g.y<1.?texture2D(uTex,g):vec4(0.);
  float corpo=fig.a*acha*uTem;
  float solta=smoothstep(.42,.1,abs(q.x+n*.07)*(1.+.3*q.y))*smoothstep(.0,.12,q.y)*smoothstep(1.,.55,q.y+.14*n);
  float d=solta*(.5+.5*n+.28*f);
  float nevoa=(smoothstep(.22,.25,d)+smoothstep(.5,.53,d)+smoothstep(.76,.79,d))/3.*uTem*(1.-.75*acha*fig.a);
  float l=dot(fig.rgb,vec3(.3,.59,.11));
  vec3 cNevoa=vec3(.36,.17,.46)*(.5+.45*uLampioes+1.3*k);
  vec3 cFig=mix(vec3(.05,.025,.08),vec3(.95,.84,.98),l*l*1.15)*(.35+1.1*k);
  float a=corpo+nevoa*.72*(1.-corpo);
  if(a<.005)discard;
  gl_FragColor=vec4(sqrt((cFig*corpo+cNevoa*nevoa*.72*(1.-corpo))/a),a);
}`;
/** Elise no telhado: só um vulto claro, da cintura para cima. Some de baixo para cima, com a borda em brasa. */
const fragTelhado = /* glsl */ `${comum}
uniform sampler2D uTex;uniform float uSome;
void main(){
  vec4 t=texture2D(uTex,vec2(vUv.x,mix(.5,1.,vUv.y)));
  float n=snoise(vec3(vUv*vec2(5.,7.),2.))*.5+.5,resta=vUv.y*.5+n*.5-uSome*1.3+.12;
  float a=t.a*uTem*smoothstep(0.,.05,resta);
  if(a<.01)discard;
  vec3 c=t.rgb*t.rgb*vec3(.62,.6,.78)+vec3(1.,.42,.1)*smoothstep(.14,.02,resta)*smoothstep(0.,.1,uSome)*1.5;
  gl_FragColor=vec4(sqrt(c),a);
}`;

const pes = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
const fazer = (fragmentShader: string, extra: Record<string, IUniform> = {}) =>
  new ShaderMaterial({ vertexShader: vertice, fragmentShader, uniforms: { ...luz, uTem: { value: 0 }, ...extra }, transparent: true, depthWrite: false, side: DoubleSide });

/** O que anda no ar da loja: o vapor do caldeirão, a bruma dos perfumes e o que sobrou de Elise no telhado. */
export function Ar({ base, paredes, baixo }: { base: string; paredes: Sala[]; baixo: boolean }) {
  const elise = useLoader(TextureLoader, `${base}/elise.webp`);
  const { width: w, height: h } = elise.image as { width: number; height: number };
  const partes = useRef<(Mesh | Points | Group | null)[]>([]);
  const arte = paredes[0].arte;
  const lugar = useMemo(() => {
    const em = (x: number, y: number, z: number) => noMundo(x, y, z, new Vector3(), arte);
    // na tela em pé o balcão é mais curto: a bruma chega perto de Melissa, senão uma das duas sai do quadro
    return { caldeirao: em(1068, 553, 1.7), bruma: em(668, 545, 1.24).setY(NO_CHAO), brumaEmPe: em(742, 545, 1.24).setY(NO_CHAO), telhado: em(TELHADO.x, TELHADO.y, TELHADO.z), porta: em(768, 560, 1.55) };
  }, [arte]);
  const alto = 1.7 * METRO;
  const mats = useMemo(() => {
    const quadro = [0.6, 0.56];
    return {
      vapor: fazer(fragVapor),
      bruma: fazer(fragBruma, { uTex: { value: elise }, uCabe: { value: [(alto * w) / h / quadro[0], alto / quadro[1]] } }),
      telhado: fazer(fragTelhado, { uTex: { value: elise }, uSome: { value: 0 } }),
      uSopro: { value: 0 },
    };
  }, [elise, alto, w, h]);
  const [geoBrasa, matBrasa] = useMemo(() => {
    const { telhado: de, porta } = lugar;
    // cada brasa tem um rumo: umas se perdem em cima da rua, outras entram pela porta
    const geo = pontos(baixo ? 46 : 96, (i, p) => {
      const entra = i % 3 > 0;
      if (entra) p.set(porta.x + (Math.random() - 0.5) * 0.34, porta.y + (Math.random() - 0.35) * 0.42, porta.z + Math.random() * 0.5);
      else p.set(de.x + (Math.random() - 0.4) * 0.5, de.y + 0.1 + Math.random() * 0.4, de.z + Math.random() * 0.3);
      return [Math.random() * 6.28, 0.6 + Math.random() * 0.8, Math.random(), entra ? 1 : 0];
    });
    const mat = material(
      /* glsl */ `${cabeca} uniform float uSopro;uniform vec3 uDe;
      void main(){
        float k=clamp(uSopro*1.35-aD.z*.35,0.,1.),anda=1.-pow(1.-k,2.2);
        vec3 p=mix(uDe+vec3(sin(aD.x*5.)*.012,aD.z*.05,0.),position,anda);
        p+=vec3(sin(uT*1.1*aD.y+aD.x),cos(uT*.8+aD.x*2.)*.7,0.)*.03*anda;
        p.y+=sin(k*3.14)*.09;
        vec4 v=viewMatrix*modelMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
        gl_PointSize=uTela.y*(.007+.006*aD.z)/max(.35,-v.z);
        vC=mix(vec3(1.,.62,.24),vec3(1.,.26,.06),k);
        vA=smoothstep(0.,.04,k)*smoothstep(1.,.62,k)*(.7+.3*sin(uT*7.*aD.y+aD.x));
      }`,
      /* glsl */ `varying float vA;varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*(smoothstep(.42,.3,d)+smoothstep(1.,0.,d)*.4)*vA,1.);}`,
      { uSopro: mats.uSopro, uDe: { value: de } },
    );
    return [geo, mat];
  }, [lugar, baixo, mats]);
  useEffect(() => () => [mats.vapor, mats.bruma, mats.telhado, geoBrasa, matBrasa].forEach((x) => x.dispose()), [mats, geoBrasa, matBrasa]);

  useFrame(({ size }) => {
    const c = cena.agora;
    partes.current[1]!.position.copy(size.width < size.height * 0.9 ? lugar.brumaEmPe : lugar.bruma);
    const some = MathUtils.smoothstep(rua.t, SOME, SOME + 0.09);
    mats.vapor.uniforms.uTem.value = c.nariz;
    mats.bruma.uniforms.uTem.value = c.perfumes;
    mats.telhado.uniforms.uTem.value = c.norte;
    mats.telhado.uniforms.uSome.value = some;
    mats.uSopro.value = MathUtils.clamp((rua.t - SOME) / (1 - SOME), 0, 1) * Math.min(1, c.norte * 2);
    [c.nariz, c.perfumes, some < 1 ? c.norte : 0, mats.uSopro.value].forEach((v, i) => void (partes.current[i]!.visible = v > 0.004 || cena.aquecendo));
  });
  const por = (i: number) => (el: Mesh | Points | null) => void (partes.current[i] = el);
  return (
    <>
      <mesh ref={por(0)} geometry={pes} material={mats.vapor} position={lugar.caldeirao} scale={[0.6, 0.66, 1]} frustumCulled={false} renderOrder={5} />
      <group rotation-y={-3 * QUARTO}>
        <mesh ref={por(1)} geometry={pes} material={mats.bruma} position={lugar.bruma} scale={[0.6, 0.56, 1]} frustumCulled={false} renderOrder={5} />
      </group>
      <group rotation-y={-2 * QUARTO}>
        <mesh ref={por(2)} geometry={pes} material={mats.telhado} position={lugar.telhado} scale={[(0.068 * w) / h * 2, 0.068, 1]} frustumCulled={false} renderOrder={2} />
        <points ref={por(3)} geometry={geoBrasa} material={matBrasa} frustumCulled={false} renderOrder={6} />
      </group>
    </>
  );
}
