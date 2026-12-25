import { useMemo } from 'react';
import { DoubleSide, MirroredRepeatWrapping, ShaderMaterial, type Texture } from 'three';
import { luz, luzGLSL } from './luz';
import type { Sala } from './sala';

const vertice = /* glsl */ `
varying vec2 vUv;varying vec3 vP;varying vec3 vN;
void main(){vUv=uv;vP=position;vN=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;

const fragmento = /* glsl */ `
uniform sampler2D uCor;
varying vec2 vUv;varying vec3 vP;varying vec3 vN;
${luzGLSL}
const vec3 L=vec3(.3,.59,.11);
void main(){
  vec3 cor=texture2D(uCor,vUv).rgb;
  float l=dot(cor,L);
  // o próprio desenho dá o relevo miúdo: o que é claro salta, o que é escuro afunda
  float gx=dot(texture2D(uCor,vUv+vec2(.0022,0.)).rgb,L)-l;
  float gy=dot(texture2D(uCor,vUv+vec2(0.,.0018)).rgb,L)-l;
  vec3 n=normalize(normalize(vN)*(gl_FrontFacing?1.:-1.)-vec3(gx,gy,0.)*2.6);
  vec3 a=cor*cor;
  // sol: entra por cima e desce pela nave
  float desce=smoothstep(0.,1.,uDia*2.1-.55+vP.y*.55);
  vec3 soma=a*desce*(1.02+.04*sin(uT*.7));
  // lua: só o que é claro na arte, frio e raso. As janelas seguram um resto de céu
  float janela=smoothstep(.1,.52,vP.y+.05*vP.z)*smoothstep(.62,.95,l);
  soma+=pow(l,2.6)*vec3(.045,.055,.075)*uLua*(1.-desce)+janela*vec3(.16,.19,.25)*uLua*(1.-desce);
  // o lampião da mão
  vec3 d=uMaoEm-vP;
  float k=alcance(uMaoEm,vP,.46)*(.24+.76*max(dot(n,normalize(d)),0.))*(1.+.05*sin(uT*7.3)+.04*sin(uT*3.1));
  soma+=(a*1.25+l*.018)*VELA*k*2.5*uMao;
  // a luz que sai das coisas
  d=uBrilhoEm-vP;
  soma+=(a+l*.03)*uBrilhoCor*alcance(uBrilhoEm,vP,.95)*(.3+.7*max(dot(n,normalize(d)),0.))*2.1*uBrilho;
  // névoa rente ao chão: a tinta sobe
  float baixo=smoothstep(.02,-.3,vP.y+.035*sin(vP.x*9.+uT*.35)+.03*sin(vP.z*7.-uT*.27));
  float longe=smoothstep(.9,2.7,-vP.z);
  soma*=1.-uNevoa*clamp(baixo*.75+longe*.4,0.,.92);
  // nas pontas da tela a parede repetida some no escuro
  soma*=1.-.72*smoothstep(1.02,1.75,abs(vUv.x-.5)*2.);
  gl_FragColor=vec4(sqrt(soma)+vec3(.0196,.0196,.0235),1.);
}`;

export function Nave({ sala, cor }: { sala: Sala; cor: Texture }) {
  const material = useMemo(() => {
    cor.wrapS = cor.wrapT = MirroredRepeatWrapping;
    cor.anisotropy = 4;
    return new ShaderMaterial({ vertexShader: vertice, fragmentShader: fragmento, uniforms: { ...luz, uCor: { value: cor } }, side: DoubleSide });
  }, [cor]);
  return <mesh geometry={sala.geo} material={material} frustumCulled={false} />;
}
