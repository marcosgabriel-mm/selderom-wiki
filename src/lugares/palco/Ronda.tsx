import { useMemo } from 'react';
import { CylinderGeometry, DoubleSide, InstancedMesh, LatheGeometry, Matrix4, ShaderMaterial, Vector2, Vector4, type Texture } from 'three';
import { noise3 } from '../../landing/scene/glsl';
import { degrausGLSL, luz, luzGLSL } from './luz';
import type { Coluna } from '../casas';
import { ARTE } from './sala';

/**
 * O que faz quatro paredes planas parecerem uma sala redonda: um anel de pilares em volta de quem olha.
 * Ao girar, o pilar (perto) corre mais que a pintura (longe), e atrás de cada par fica escondida a quina entre duas paredes.
 */
const RAIO = 0.6;
/** ângulos dos pilares, a partir do meio de cada parede: cada vão tem 55 graus livres */
export const PILARES = [33, 57, 123, 147, 213, 237, 303, 327].map((g) => (g * Math.PI) / 180);
export const RAIO_PILAR = RAIO;

const vertice = /* glsl */ `
varying vec3 vP;varying vec3 vN;varying vec3 vL;varying vec2 vUv;varying vec3 vEixo;
void main(){
  vUv=uv;vL=position;
  #ifdef USE_INSTANCING
  mat4 m=modelMatrix*instanceMatrix;
  #else
  mat4 m=modelMatrix;
  #endif
  vEixo=vec3(m[3].x,position.y,m[3].z);
  vec4 p=m*vec4(position,1.);vP=p.xyz;vN=mat3(m)*normal;gl_Position=projectionMatrix*viewMatrix*p;
}`;

const comum = /* glsl */ `
varying vec3 vP;varying vec3 vN;varying vec3 vL;varying vec2 vUv;
${luzGLSL}
${degrausGLSL}
/** a mesma luz da parede: sol, lua, lampião e o que brilha */
vec3 acender(vec3 a,vec3 n,float claro){
  float desce=min(1.,degraus(smoothstep(0.,1.,uDia*2.1-.55+vP.y*.55)));
  // o sol cai do meio da sala: acende o lado de dentro do pilar
  vec3 soma=a*desce*claro;
  soma+=a*vec3(.55,.68,.95)*uLua*.34*claro*(1.-desce);
  vec3 d=uMaoEm-vP;
  soma+=(a*1.25+.0012)*VELA*degraus(alcance(uMaoEm,vP,.46)*(1.+.05*sin(uT*7.3)))*(.24+.76*meia(max(dot(n,normalize(d)),0.)))*2.5*uMao;
  d=uBrilhoEm-vP;
  soma+=(a+.0012)*uBrilhoCor*degraus(alcance(uBrilhoEm,vP,.95))*(.3+.7*meia(max(dot(n,normalize(d)),0.)))*2.1*uBrilho;
  if(uSol>.001){d=normalize(uSolEm-vP);soma+=(a*1.3+.0015)*OURO*degraus(solar(vP))*(.06+1.5*meia(max(dot(n,d),0.)))*claro;}
  // a luz da casa vem do meio da sala e de cima
  soma+=a*vec3(1.,.84,.62)*(uLampioes*.5+lustre()*.62)*(.35+.65*meia(max(dot(n,normalize(vec3(-vP.x,.25,-vP.z))),0.)))*(1.-.6*max(desce,uSol));
  soma*=1.-uNevoa*smoothstep(.02,-.3,vP.y+.03*sin(vP.x*9.+uT*.35))*.75;
  return soma;
}`;

const n3 = (x: number) => (x < 0 ? `(${x.toFixed(4)})` : x.toFixed(4));
/** as medidas da coluna viram duas funções: `onde` (y, x do meio e meia largura na pintura) e, no poste, a meia largura dele em cada altura */
const medidas = ({ trechos, perfil }: Coluna) => /* glsl */ `
vec4 onde(float y){
${trechos.map(([a, b, pa, pb, x, l], i) => `  ${i < trechos.length - 1 ? `if(y<${n3(b)})` : ''}return vec4(mix(${n3(pa)},${n3(pb)},clamp((y-${n3(a)})/${n3(b - a)},0.,1.)),${n3(x)},${n3(l)},0.);`).join('\n')}
}
float meiaLargura(float y){
${perfil.slice(1).map(([r, y], i, { length }) => `  ${i < length - 1 ? `if(y<${n3(y)})` : ''}return mix(${n3(perfil[i][0])},${n3(r)},clamp((y-${n3(perfil[i][1])})/${n3(Math.max(1e-4, y - perfil[i][1]))},0.,1.));`).join('\n')}
}`;

/** O pilar veste a coluna da própria pintura. */
const fragPilar = (coluna: Coluna) => /* glsl */ `
${coluna.quadrada ? noise3 : ''}
uniform sampler2D uCor;uniform vec2 uArte;
varying vec3 vEixo;
${comum}
${medidas(coluna)}
void main(){
  vec3 n=normalize(vN);
  vec3 fora=normalize(vec3(vEixo.x,0.,vEixo.z)),lado=vec3(-fora.z,0.,fora.x);
  float y=vL.y,s=dot(vP-vEixo,lado)/.0475;
  // cada altura do pilar tem o seu pedaço na pintura
  vec4 pedaco=onde(y);
  #ifdef QUADRADA
  float de=(abs(vN.x)>abs(vN.z)?vL.z:vL.x)/meiaLargura(y);
  // o pedaço de madeira se repete espelhado: esticado, o veio viraria borrão
  float px=pedaco.y+(abs(fract(de*.55+.25)*2.-1.)*2.-1.)*pedaco.z;
  #else
  ${coluna.inteira ? 'float px=pedaco.y+clamp(s*.0475/meiaLargura(y),-1.,1.)*pedaco.z;' : 'float px=pedaco.y+clamp(s*43.,-pedaco.z,pedaco.z);'}
  #endif
  vec3 c=texture2D(uCor,vec2(px/uArte.x,1.-pedaco.x/uArte.y)).rgb;
  #ifdef QUADRADA
  vec3 a=c*c*${n3(coluna.claro ?? 1)}${coluna.lisa ? '' : '*(.78+.2*snoise(vec3(de*7.,y*5.,vEixo.x*9.))+.14*snoise(vec3(de*26.,y*11.,vEixo.z*9.)))'};
  // o contorno a nanquim da quina, e o fio de luz do lado de dentro dele
  a*=mix(.16,1.,smoothstep(1.,.955,abs(de)))*(1.+.7*smoothstep(.06,.0,abs(abs(de)-.9)));
  #else
  vec3 a=${coluna.inteira ? 'c*c' : 'pow(c,vec3(2.35))*3.4'}*${n3(coluna.claro ?? 1)};
  #endif
  // o sol cai no meio da sala e pende para a nave: um lado do pilar acende, o outro afunda
  float frente=max(dot(n,normalize(-fora*.75+vec3(0.,.25,-.6))),0.);
  float beira=pow(1.-abs(dot(n,normalize(cameraPosition-vP))),3.);
  vec3 soma=acender(a,n,mix(.1,1.75,pow(frente,1.4))*mix(.45,1.,smoothstep(-.25,.2,y)));
  // um fio de claridade na beira solta o pilar do fundo escuro
  soma+=beira*(vec3(.03,.022,.014)*uDia+vec3(.004,.006,.01)*uLua);
  gl_FragColor=vec4(sqrt(soma)+vec3(.0196,.0196,.0235),1.);
}`;

/** Entre dois pilares vê-se a galeria de trás: um pedaço da mesma pintura, mais longe e mais escuro. */
const fragNicho = /* glsl */ `
uniform sampler2D uCor;uniform vec4 uTrecho;
${comum}
void main(){
  vec3 c=texture2D(uCor,mix(uTrecho.xy,uTrecho.zw,vUv)).rgb;
  vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);
  // afunda: escurece rente aos pilares
  float fundo=smoothstep(.1,.42,vUv.x)*smoothstep(.9,.58,vUv.x);
  gl_FragColor=vec4(sqrt(acender(c*c,n,.62)*mix(.3,1.,fundo))+vec3(.0196,.0196,.0235),1.);
}`;

export function Ronda({ cores, coluna }: { cores: Texture[]; coluna: Coluna }) {
  const { pilares, nichos, mNicho } = useMemo(() => {
    const { perfil, quadrada, parede, nicho } = coluna;
    // o poste é um torno de quatro lados: a quina fica a raiz de dois da meia largura, e a normal é a da face
    const torno = new LatheGeometry(perfil.map(([r, y]) => new Vector2(quadrada ? r * Math.SQRT2 : r, y)), quadrada ? 4 : 40, quadrada ? Math.PI / 4 : 0);
    const geo = quadrada ? torno.toNonIndexed() : torno;
    if (quadrada) geo.computeVertexNormals();
    const pilares = new InstancedMesh(
      geo,
      new ShaderMaterial({ defines: quadrada ? { QUADRADA: 1 } : {}, vertexShader: vertice, fragmentShader: fragPilar(coluna), uniforms: { ...luz, uCor: { value: cores[parede] }, uArte: { value: new Vector2(ARTE.w, ARTE.h) } }, side: DoubleSide }),
      PILARES.length,
    );
    const m = new Matrix4();
    PILARES.forEach((a, i) => pilares.setMatrixAt(i, m.makeTranslation(Math.sin(a) * RAIO, 0, -Math.cos(a) * RAIO)));
    pilares.frustumCulled = false;
    // cilindro aberto: thetaStart 0 é +z e cresce para +x
    const meio = ((nicho.graus / 2) * Math.PI) / 180;
    const nichos = new CylinderGeometry(nicho.raio, nicho.raio, 1.72, 8, 1, true, -meio, meio * 2).translate(0, 0.42, 0);
    const mNicho = new ShaderMaterial({ vertexShader: vertice, fragmentShader: fragNicho, uniforms: { ...luz, uCor: { value: cores[nicho.parede] }, uTrecho: { value: new Vector4(...nicho.de, ...nicho.ate) } }, side: DoubleSide });
    return { pilares, nichos, mNicho };
  }, [cores, coluna]);
  return (
    <>
      <primitive object={pilares} />
      {[45, 135, 225, 315].map((g) => (
        <mesh key={g} geometry={nichos} material={mNicho} rotation-y={(g * Math.PI) / 180} />
      ))}
    </>
  );
}
