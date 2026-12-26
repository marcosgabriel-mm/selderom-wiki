import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Tinta } from '../casas';
import { DoubleSide, MirroredRepeatWrapping, ShaderMaterial, type Mesh, type Texture } from 'three';
import { cena, volta } from './estado';
import { degrausGLSL, luz, luzGLSL } from './luz';
import { QUARTO, type Sala } from './sala';

const vertice = /* glsl */ `
varying vec2 vUv;varying vec3 vP;varying vec3 vN;varying float vLonge;varying float vLado;
#ifdef LAMPIOES
attribute vec2 aLuz;varying vec2 vLuz;
#endif
void main(){
  #ifdef LAMPIOES
  vLuz=aLuz;
  #endif
  vUv=uv;vLonge=-position.z;vLado=abs(position.x);vec4 p=modelMatrix*vec4(position,1.0);vP=p.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*p;}`;

/** `tinta`: o que só esta casa faz com a pintura dela (casas.ts) */
const fragmento = (tinta?: Tinta) => /* glsl */ `
uniform sampler2D uCor;
/** altura em que as janelas desta parede começam: na porta o céu desce até o chão */
uniform float uCeu;
varying vec2 vUv;varying vec3 vP;varying vec3 vN;varying float vLonge;varying float vLado;
${luzGLSL}
${degrausGLSL}
#ifdef LAMPIOES
/** r: chama ou vidro aceso; g: o que é claridade de fora (janela, rua, o sol no chão) */
uniform sampler2D uFogos;
varying vec2 vLuz;
const vec3 LAMPIAO=vec3(1.,.84,.62);
/** qual dos sete do lustre é este ponto, da esquerda para a direita */
float doLustre(vec2 p){
  float x=p.x;
  return uLustre[int(step(674.,x)+step(701.,x)+step(738.,x)+step(798.,x)+step(836.,x)+step(862.,x))];
}
#endif
const vec3 L=vec3(.3,.59,.11);
#ifdef LAMPIOES
#define FORCA_DO_SOL (1.-.6*uDia)
#else
#define FORCA_DO_SOL 1.
#endif
${tinta?.glsl ?? ''}
#ifndef CORTE
#define CORTE .727
#endif
void main(){
  // a parede acaba atrás do pilar (36 graus, ou onde a casa disser): dali em diante é o vão entre os dois. E nada dela atravessa o pilar
  #ifndef RENTE
  if(vLado>vLonge*CORTE||(vLado>vLonge*.53&&dot(vP.xz,vP.xz)<.44))discard;
  #endif
  #ifdef TINTA
  vec2 onde=mover(vUv);
  #else
  vec2 onde=vUv;
  #endif
  vec3 cor=texture2D(uCor,onde).rgb;
  float l=dot(cor,L);
  // o próprio desenho dá o relevo miúdo: o que é claro salta, o que é escuro afunda
  float gx=dot(texture2D(uCor,onde+vec2(.00105,0.)).rgb,L)-l;
  float gy=dot(texture2D(uCor,onde+vec2(0.,.0016)).rgb,L)-l;
  vec3 n=normalize(normalize(vN)*(gl_FrontFacing?1.:-1.)-vec3(gx,gy,0.)*2.6);
  vec3 a=cor*cor;
  #ifdef LAMPIOES
  vec3 fogos=texture2D(uFogos,onde).rgb;
  #ifdef TINTA
  a=apagar(a,fogos,onde);
  #endif
  float fora=fogos.g*(1.-max(uDia,uSol));
  vec3 ceu=min(l*l,.6)*vec3(.11,.15,.26)*uLua*fora;
  a*=1.-fora;
  #endif
  // sol: entra por cima e desce pela nave
  float desce=min(1.,degraus(smoothstep(0.,1.,uDia*2.1-.55+vP.y*.55)))*(1.-uTampa);
  vec3 soma=a*desce*(1.02+.04*sin(uT*.7));
  // lua: só o que é claro na arte, frio e raso. As janelas seguram um resto de céu
  float janela=smoothstep(uCeu,uCeu+.42,vP.y-.05*vLonge)*smoothstep(.62,.95,l);
  soma+=pow(l,2.6)*vec3(.045,.055,.075)*uLua*(1.-desce);
  #ifdef LAMPIOES
  // a luz da casa: cada lampião pinta anéis na parede dele, e o vidro acende
  vec2 px=vec2(vUv.x,1.-vUv.y)*vec2(1536.,1024.);
  bool noLustre=px.y<250.&&abs(px.x-768.)<130.;
  float treme=1.+.035*sin(uT*6.1+vP.x*3.)+.025*sin(uT*3.7+vP.z*2.);
  float acesa=1.-.55*max(desce,uSol);
  soma+=a*LAMPIAO*((.07+1.25*degraus(min(1.,vLuz.x*treme)))*uLampioes+(.1+1.05*degraus(min(1.,vLuz.y*treme)))*lustre())*acesa;
  soma+=a*fogos.r*(noLustre?doLustre(px):uLampioes)*1.15*acesa*treme+ceu;
  soma+=a*fogos.g*uSol*(1.-uDia*.8);
  #else
  soma+=janela*vec3(.16,.19,.25)*uLua*(1.-desce);
  #endif
  // o lampião da mão
  vec3 d=uMaoEm-vP;
  float k=degraus(alcance(uMaoEm,vP,.46)*(1.+.05*sin(uT*7.3)+.04*sin(uT*3.1)))*(.24+.76*meia(max(dot(n,normalize(d)),0.)));
  soma+=(a*1.25+l*.018)*VELA*k*2.5*uMao;
  // a luz que sai das coisas
  d=uBrilhoEm-vP;
  soma+=(a+l*.03)*uBrilhoCor*degraus(alcance(uBrilhoEm,vP,.95))*(.3+.7*meia(max(dot(n,normalize(d)),0.)))*2.1*uBrilho;
  // o sol pelo vitral: o vidro acende, e o resto da sala recebe
  if(uSol>.001){
    d=uSolEm-vP;
    soma+=a*OURO*(degraus(solar(vP))*FORCA_DO_SOL*(.5+.75*meia(max(dot(n,normalize(d)),0.)))*mix(1.95,1.1,smoothstep(1.,.5,length(d)))+uSol*smoothstep(.75,.1,length(d))*.25);
  }
  // luz em degraus pede tinta mais viva
  soma=max(vec3(0.),mix(vec3(dot(soma,L)),soma,1.22));
  #ifdef LAMPIOES
  // madeira dourada com luz dourada estoura para o verde: o excesso vira claridade, sem mudar a cor
  float topo=max(soma.r,max(soma.g,soma.b));
  if(topo>.85)soma=mix(soma*(.85+(topo-.85)/(1.+(topo-.85)*3.))/topo,vec3(1.,.96,.86),clamp((topo-1.)*.16,0.,.4));
  #endif
  #ifdef TINTA
  soma=acender(soma,a,fogos,onde,vP);
  #endif
  // névoa rente ao chão: a tinta sobe
  float baixo=smoothstep(.02,-.3,vP.y+.035*sin(vP.x*9.+uT*.35)+.03*sin(vP.z*7.-uT*.27));
  float longe=smoothstep(.9,2.7,vLonge);
  soma*=1.-uNevoa*clamp(baixo*.75+longe*.4,0.,.92);
  // nas pontas da tela a parede repetida some no escuro
  soma*=1.-.72*smoothstep(1.02,1.75,abs(vUv.x-.5)*2.);
  gl_FragColor=vec4(sqrt(soma)+vec3(.0196,.0196,.0235),1.);
}`;

/** Uma das paredes pintadas. giro: 0 é a nave; 1, 2 e 3 são as que aparecem ao virar para a direita. `rente`: é o piso debaixo de quem olha, que vai até o meio da sala. */
export function Nave({ sala, cor, fogos, giro = 0, ceu = 0.1, tinta, rente = false }: { rente?: boolean; sala: Pick<Sala, 'geo'>; cor: Texture; fogos?: Texture; giro?: number; ceu?: number; tinta?: Tinta }) {
  const malha = useRef<Mesh>(null);
  const material = useMemo(() => {
    cor.wrapS = cor.wrapT = MirroredRepeatWrapping;
    cor.anisotropy = 4;
    return new ShaderMaterial({ vertexShader: vertice, fragmentShader: fragmento(tinta), defines: { ...(fogos && { LAMPIOES: 1 }), ...(tinta && { TINTA: 1, PAREDE: giro }), ...(rente && { RENTE: 1 }) }, uniforms: { ...luz, ...tinta?.uniforms, uCor: { value: cor }, uCeu: { value: ceu }, uFogos: { value: fogos ?? null } }, side: DoubleSide });
  }, [cor, ceu, fogos, tinta, giro, rente]);
  // só desenha a parede que pode aparecer: de cada vez são uma ou duas das quatro
  useFrame(() => void (malha.current!.visible = cena.aquecendo || Math.abs(volta(cena.olhar - giro * QUARTO)) < 1.5));
  return <mesh ref={malha} geometry={sala.geo} material={material} rotation-y={-giro * QUARTO} frustumCulled={false} />;
}
