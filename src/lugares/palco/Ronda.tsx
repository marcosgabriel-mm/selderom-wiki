import { useMemo } from 'react';
import { CylinderGeometry, DoubleSide, InstancedMesh, LatheGeometry, Matrix4, ShaderMaterial, Vector2, type Texture } from 'three';
import { degrausGLSL, luz, luzGLSL } from './luz';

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
  soma*=1.-uNevoa*smoothstep(.02,-.3,vP.y+.03*sin(vP.x*9.+uT*.35))*.75;
  return soma;
}`;

/** O pilar veste a coluna azul da própria pintura, que está na beira de parede-1.webp (medidas em pixels dela, a partir do meio da coluna). */
const fragPilar = /* glsl */ `
uniform sampler2D uCor;uniform vec2 uArte;
varying vec3 vEixo;
${comum}
float trecho(float y,float a,float b,float pa,float pb){return mix(pa,pb,clamp((y-a)/(b-a),0.,1.));}
void main(){
  vec3 n=normalize(vN);
  vec3 fora=normalize(vec3(vEixo.x,0.,vEixo.z)),lado=vec3(-fora.z,0.,fora.x);
  float y=vL.y,s=abs(dot(vP-vEixo,lado))/.0475;
  // cada altura do pilar tem o seu pedaço na pintura: plinto, base, fuste, capitel e arco
  float py=y<-.106?trecho(y,-.7,-.106,2420.,2130.):y<-.07?trecho(y,-.106,-.07,2130.,2070.):y<.205?trecho(y,-.07,.205,2070.,995.):y<.309?trecho(y,.205,.309,995.,856.):y<.342?trecho(y,.309,.342,856.,776.):trecho(y,.342,1.2,1900.,1100.);
  vec3 c=texture2D(uCor,vec2(min(s*60.,82.)/uArte.x,1.-py/uArte.y)).rgb;
  vec3 a=pow(c,vec3(2.35))*3.4;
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
uniform sampler2D uCor;
${comum}
void main(){
  vec3 c=texture2D(uCor,mix(vec2(.012,.02),vec2(.272,.94),vUv)).rgb;
  vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);
  // afunda: escurece rente aos pilares
  float fundo=smoothstep(.1,.42,vUv.x)*smoothstep(.9,.58,vUv.x);
  gl_FragColor=vec4(sqrt(acender(c*c,n,.62)*mix(.3,1.,fundo))+vec3(.0196,.0196,.0235),1.);
}`;

/** cor: a pintura da nave. lateral: a da direita, de onde sai a coluna. */
export function Ronda({ cor, lateral }: { cor: Texture; lateral: Texture }) {
  const { pilares, nichos, mNicho } = useMemo(() => {
    const perfil: [number, number][] = [
      [0.064, -0.7], [0.064, -0.135], [0.068, -0.13], [0.068, -0.112], [0.058, -0.106], [0.061, -0.098], [0.061, -0.086], [0.049, -0.078],
      [0.049, -0.07], [0.0455, 0.205], [0.052, 0.209], [0.052, 0.218], [0.0465, 0.223], [0.048, 0.235], [0.056, 0.262], [0.069, 0.285],
      [0.073, 0.288], [0.073, 0.304], [0.06, 0.309], [0.06, 0.322], [0.064, 0.326], [0.064, 0.334], [0.052, 0.342], [0.052, 1.6],
    ];
    const img = lateral.image as HTMLImageElement;
    const geo = new LatheGeometry(perfil.map(([r, y]) => new Vector2(r, y)), 40);
    const pilares = new InstancedMesh(geo, new ShaderMaterial({ vertexShader: vertice, fragmentShader: fragPilar, uniforms: { ...luz, uCor: { value: lateral }, uArte: { value: new Vector2(img.width, img.height) } }, side: DoubleSide }), PILARES.length);
    const m = new Matrix4();
    PILARES.forEach((a, i) => pilares.setMatrixAt(i, m.makeTranslation(Math.sin(a) * RAIO, 0, -Math.cos(a) * RAIO)));
    pilares.frustumCulled = false;
    // cilindro aberto: thetaStart 0 é +z e cresce para +x
    const meio = (15 * Math.PI) / 180;
    const nichos = new CylinderGeometry(1.15, 1.15, 1.72, 8, 1, true, -meio, meio * 2).translate(0, 0.42, 0);
    const mNicho = new ShaderMaterial({ vertexShader: vertice, fragmentShader: fragNicho, uniforms: { ...luz, uCor: { value: cor } }, side: DoubleSide });
    return { pilares, nichos, mNicho };
  }, [cor, lateral]);
  return (
    <>
      <primitive object={pilares} />
      {[45, 135, 225, 315].map((g) => (
        <mesh key={g} geometry={nichos} material={mNicho} rotation-y={(g * Math.PI) / 180} />
      ))}
    </>
  );
}
