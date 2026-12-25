import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, MirroredRepeatWrapping, ShaderMaterial, type Mesh, type Texture } from 'three';
import { cena, volta } from './estado';
import { degrausGLSL, luz, luzGLSL } from './luz';
import { QUARTO, type Sala } from './sala';

const vertice = /* glsl */ `
varying vec2 vUv;varying vec3 vP;varying vec3 vN;varying float vLonge;varying float vLado;
void main(){vUv=uv;vLonge=-position.z;vLado=abs(position.x);vec4 p=modelMatrix*vec4(position,1.0);vP=p.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*p;}`;

const fragmento = /* glsl */ `
uniform sampler2D uCor;
/** altura em que as janelas desta parede começam: na porta o céu desce até o chão */
uniform float uCeu;
varying vec2 vUv;varying vec3 vP;varying vec3 vN;varying float vLonge;varying float vLado;
${luzGLSL}
${degrausGLSL}
const vec3 L=vec3(.3,.59,.11);
void main(){
  // a parede acaba atrás do pilar (36 graus): dali em diante é o vão entre os dois. E nada dela atravessa o pilar
  if(vLado>vLonge*.727||(vLado>vLonge*.53&&dot(vP.xz,vP.xz)<.44))discard;
  vec3 cor=texture2D(uCor,vUv).rgb;
  float l=dot(cor,L);
  // o próprio desenho dá o relevo miúdo: o que é claro salta, o que é escuro afunda
  float gx=dot(texture2D(uCor,vUv+vec2(.00105,0.)).rgb,L)-l;
  float gy=dot(texture2D(uCor,vUv+vec2(0.,.0016)).rgb,L)-l;
  vec3 n=normalize(normalize(vN)*(gl_FrontFacing?1.:-1.)-vec3(gx,gy,0.)*2.6);
  vec3 a=cor*cor;
  // sol: entra por cima e desce pela nave
  float desce=min(1.,degraus(smoothstep(0.,1.,uDia*2.1-.55+vP.y*.55)))*(1.-uTampa);
  vec3 soma=a*desce*(1.02+.04*sin(uT*.7));
  // lua: só o que é claro na arte, frio e raso. As janelas seguram um resto de céu
  float janela=smoothstep(uCeu,uCeu+.42,vP.y-.05*vLonge)*smoothstep(.62,.95,l);
  soma+=pow(l,2.6)*vec3(.045,.055,.075)*uLua*(1.-desce)+janela*vec3(.16,.19,.25)*uLua*(1.-desce);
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
    soma+=a*OURO*(degraus(solar(vP))*(.5+.75*meia(max(dot(n,normalize(d)),0.)))*mix(1.95,1.1,smoothstep(1.,.5,length(d)))+uSol*smoothstep(.75,.1,length(d))*.25);
  }
  // luz em degraus pede tinta mais viva
  soma=max(vec3(0.),mix(vec3(dot(soma,L)),soma,1.22));
  // névoa rente ao chão: a tinta sobe
  float baixo=smoothstep(.02,-.3,vP.y+.035*sin(vP.x*9.+uT*.35)+.03*sin(vP.z*7.-uT*.27));
  float longe=smoothstep(.9,2.7,vLonge);
  soma*=1.-uNevoa*clamp(baixo*.75+longe*.4,0.,.92);
  // nas pontas da tela a parede repetida some no escuro
  soma*=1.-.72*smoothstep(1.02,1.75,abs(vUv.x-.5)*2.);
  gl_FragColor=vec4(sqrt(soma)+vec3(.0196,.0196,.0235),1.);
}`;

/** Uma das paredes pintadas. giro: 0 é a nave; 1, 2 e 3 são as que aparecem ao virar para a direita. */
export function Nave({ sala, cor, giro = 0, ceu = 0.1 }: { sala: Sala; cor: Texture; giro?: number; ceu?: number }) {
  const malha = useRef<Mesh>(null);
  const material = useMemo(() => {
    cor.wrapS = cor.wrapT = MirroredRepeatWrapping;
    cor.anisotropy = 4;
    return new ShaderMaterial({ vertexShader: vertice, fragmentShader: fragmento, uniforms: { ...luz, uCor: { value: cor }, uCeu: { value: ceu } }, side: DoubleSide });
  }, [cor, ceu]);
  // só desenha a parede que pode aparecer: de cada vez são uma ou duas das quatro
  useFrame(() => void (malha.current!.visible = cena.aquecendo || Math.abs(volta(cena.olhar - giro * QUARTO)) < 1.5));
  return <mesh ref={malha} geometry={sala.geo} material={material} rotation-y={-giro * QUARTO} frustumCulled={false} />;
}
