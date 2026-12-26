import { useFrame, useLoader } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, PlaneGeometry, ShaderMaterial, TextureLoader, type Group, type Texture, type Vector3 } from 'three';
import { noise3 } from '../../landing/scene/glsl';
import { cena } from './estado';
import { degrausGLSL, luz, luzGLSL } from './luz';
import { ARTE, QUARTO, type Sala } from './sala';

/** altura do olho: 1,5 m. O chão é plano, e quem pisa em `y` da pintura está nesta distância */
const CHAO = -0.36;
const METRO = 0.24;

export interface Pessoa {
  quem: string;
  /** o número do clima que a faz aparecer */
  quando: string;
  lado: number;
  /** onde pisa: x na pintura, e a distância */
  x: number;
  z: number;
  /** na escada: a altura do degrau na pintura */
  y?: number;
  /** altura da pessoa em metros, e que parte do recorte é o corpo (o arco e o capuz passam da cabeça) */
  metros: number;
  corpo: number;
  espelho?: boolean;
  /** está contra a janela: a figura escurece e a sombra vem para a frente */
  contra?: boolean;
}

const vertice = /* glsl */ `
varying vec2 vUv;varying vec3 vP;
void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.0);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
/** aparece como tinta molhando o papel, dos pés para a cabeça */
const tinta = /* glsl */ `
uniform float uTem;
float molha(vec2 uv){
  float n=snoise(vec3(uv*vec2(4.,6.),1.))*.5+snoise(vec3(uv*17.,3.))*.14;
  return smoothstep(0.,.1,uTem*2.-.5-(uv.y-.5)*.8+n*.5);
}`;
const fragPessoa = /* glsl */ `
uniform sampler2D uTex;uniform float uContra;uniform vec3 uBeira;
varying vec2 vUv;varying vec3 vP;
${noise3}
${luzGLSL}
${degrausGLSL}
${tinta}
void main(){
  vec4 t=texture2D(uTex,vUv);
  float a=t.a*molha(vUv);
  if(a<.01)discard;
  vec3 c=t.rgb*t.rgb;
  float k=degraus(alcance(uMaoEm,vP,.5))*uMao;
  // a luz da casa vem de cima; contra a janela, só a beira pega sol
  float alto=mix(.55,1.,smoothstep(0.,.8,vUv.y));
  vec3 s=c*(uDia*mix(.95,.3,uContra)+uLua*.12+vec3(1.,.84,.62)*(uLampioes*.62+lustre()*.4)*alto*(1.-.55*uDia))+(c*1.4+.002)*VELA*k*1.4;
  float beira=smoothstep(.12,.7,1.-texture2D(uTex,vUv+vec2(0.,.004),1.5).a)*t.a;
  s+=uBeira*beira*uContra*uDia*.7;
  #ifdef BRILHA
  s+=(c*1.3+.002)*uBrilhoCor*degraus(alcance(uBrilhoEm,vP,.8))*uBrilho;
  #endif
  if(uSol>.001)s+=c*OURO*degraus(solar(vP))*1.2;
  gl_FragColor=vec4(sqrt(s),a);
}`;
/** a sombra: um borrão nos pés e, contra a janela, a silhueta deitada no chão */
const fragSombra = /* glsl */ `
uniform sampler2D uTex;uniform float uContra;
varying vec2 vUv;varying vec3 vP;
${noise3}
${tinta}
void main(){
  float a;
  if(uContra>.5){a=(texture2D(uTex,vUv,1.5+vUv.y*3.).a)*mix(.72,.12,vUv.y);}
  else{float d=length(vUv-.5)*2.;a=.72*smoothstep(1.,.15,d);}
  gl_FragColor=vec4(.02,.014,.01,a*smoothstep(.2,1.,uTem));
}`;

const plano = new PlaneGeometry(1, 1);
const pes = new PlaneGeometry(1, 1).translate(0, 0.5, 0);

/** Quem esteve no lugar, em pé, do tamanho que tem. `beira`: a cor do fio de luz de quem está contra a janela. `brilha`: a luz que sai das coisas também cai em quem está perto. */
export function Gente({ base, arte, gente, beira, brilha = false }: { base: string; arte: Sala['arte']; gente: Pessoa[]; beira: Vector3; brilha?: boolean }) {
  const nomes = useMemo(() => [...new Set(gente.map((g) => g.quem))], [gente]);
  const texturas = useLoader(TextureLoader, nomes.map((n) => `${base}/${n}.webp`));
  const materiais = useMemo(() => {
    const fazer = (frag: string, tex: Texture, contra: boolean) =>
      new ShaderMaterial({ defines: brilha ? { BRILHA: 1 } : {}, vertexShader: vertice, fragmentShader: frag, uniforms: { ...luz, uTex: { value: tex }, uTem: { value: 0 }, uContra: { value: contra ? 1 : 0 }, uBeira: { value: beira } }, transparent: true, depthWrite: false, side: DoubleSide });
    return gente.map((g) => {
      const tex = texturas[nomes.indexOf(g.quem)];
      return { corpo: fazer(fragPessoa, tex, !!g.contra), sombra: fazer(fragSombra, tex, !!g.contra) };
    });
  }, [texturas, nomes, gente, beira, brilha]);
  const grupos = useRef<(Group | null)[]>([]);
  useFrame(() => {
    gente.forEach((g, i) => {
      const tem = cena.agora[g.quando];
      materiais[i].corpo.uniforms.uTem.value = materiais[i].sombra.uniforms.uTem.value = tem;
      grupos.current[i]!.visible = tem > 0.004 || cena.aquecendo;
    });
  });
  return (
    <>
      {gente.map((g, i) => {
        const img = texturas[nomes.indexOf(g.quem)].image as { width: number; height: number };
        const alto = (g.metros * METRO) / g.corpo;
        const largo = (alto * img.width) / img.height;
        const x = ((g.x - arte.fx) / ARTE.f) * g.z;
        const y = g.y ? ((arte.fy - g.y) / ARTE.f) * g.z : CHAO;
        return (
          <group key={g.quando + g.quem} ref={(el) => void (grupos.current[i] = el)} rotation-y={-g.lado * QUARTO}>
            <mesh geometry={pes} material={materiais[i].corpo} position={[x, y - 0.006, -g.z]} scale={[g.espelho ? -largo : largo, alto, 1]} frustumCulled={false} renderOrder={4} />
            {g.contra ? (
              // o sol baixo estica a sombra na direção de quem olha
              <mesh geometry={pes} material={materiais[i].sombra} position={[x, y + 0.004, -g.z]} rotation-x={Math.PI / 2} scale={[largo, alto * 1.9, 1]} frustumCulled={false} renderOrder={3} />
            ) : (
              <mesh geometry={plano} material={materiais[i].sombra} position={[x, y + 0.004, -g.z]} rotation-x={-Math.PI / 2} scale={[alto * 0.62, alto * 0.3, 1]} frustumCulled={false} renderOrder={3} />
            )}
          </group>
        );
      })}
    </>
  );
}
