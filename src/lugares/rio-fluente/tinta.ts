import { Vector2, Vector3, type Texture } from 'three';
import type { Tinta } from '../casas';
import { LONGE, MIRA, PAREDE } from './cais';

/** O que o Rio Fluente faz com a própria pintura. Quem escreve é Cais.tsx. */
export const sala = {
  uRio: { value: null as Texture | null },
  uRua: { value: null as Texture | null },
  /** a claridade em cima do que a cena mostra, e o quanto a câmera está perto (as mesas dos lados somem) */
  uFoco: { value: 0 },
  uPerto: { value: 0 },
  /** o fogo da lareira, e quanto ele treme */
  uFogo: { value: 0 },
  /** o poste que Mike conserta: 0 apagado, 1 aceso */
  uPoste: { value: 1 },
  /** as velas na água: x, y (px da pintura) e força */
  uLuz: { value: [0, 1, 2, 3].map(() => new Vector3()) },
  uTamanho: { value: new Vector2(1, 1) },
};
const n = (x: number) => x.toFixed(3);
const [RIO, RUA] = [[430, 330, 676, 276], [580, 330, 376, 336]];
const trecho = ([x, y, l, a]: number[]) => `clamp(vec2((s.x-${n(x)})/${n(l)},1.-(s.y-${n(y)})/${n(a)}),vec2(.004),vec2(.996))`;

const glsl = /* glsl */ `
uniform float uFoco,uPerto,uFogo,uPoste;
const vec2 TELA=vec2(1536.,1024.);
vec2 naArte(vec2 uv){return vec2(uv.x,1.-uv.y)*TELA;}
#if PAREDE==1
uniform sampler2D uRio;
uniform vec3 uLuz[4];
vec3 daqui(vec3 v){return vec3(v.z,v.y,-v.x);}
const vec4 LUGAR=vec4(${n(MIRA[0])},${n(MIRA[1])},${n(PAREDE)},${n(LONGE)});
#elif PAREDE==2
uniform sampler2D uRua;
vec3 daqui(vec3 v){return vec3(-v.x,v.y,-v.z);}
const vec4 LUGAR=vec4(768.,600.,3.6,${n(LONGE)});
#endif
#if PAREDE==1||PAREDE==2
/** o ponto da paisagem para onde o olho aponta por este pedaço de vão: ela está longe, e a parede corre na frente dela */
vec2 paisagem(vec3 p){
  vec3 o=daqui(cameraPosition),q=daqui(p);
  vec3 h=o+(q-o)*((-LUGAR.w-o.z)/min(-.01,q.z-o.z));
  float anda=max(0.,-o.z),cabe=(LUGAR.z/(LUGAR.z-anda))*((LUGAR.w-anda)/LUGAR.w);
  return LUGAR.xy+(vec2(768.,610.)+920.*vec2(h.x,-h.y)/LUGAR.w-LUGAR.xy)/cabe;
}
/** a noite: luar no que é azul, e cada janela acesa pisca no seu tempo */
vec3 noite(vec3 c,vec2 s){
  float quente=smoothstep(.02,.16,c.r-c.b*.8);
  float acaso=fract(sin(dot(floor(s/7.),vec2(127.1,311.7)))*43758.5453);
  return c*(uLua*1.1+.12)+c*quente*(.55+.55*sin(uT*(.6+acaso*2.)+acaso*40.));
}
#endif
#if PAREDE==1
/** um barquinho de papel com uma vela, e o risco de luz que ele deixa na água */
vec3 barco(vec3 c,vec2 s,vec3 l,float i){
  float k=.62+.78*clamp((l.y-562.)/36.,0.,1.);
  vec2 q=(s-l.xy)/k;
  q.y+=.7*sin(uT*1.7+i*2.1);
  float g=.05*sin(uT*1.3+i);
  q+=vec2(-q.y,q.x)*g;
  const vec3 CERA=vec3(1.,.72,.36);
  float vivo=l.z*(.9+.1*sin(uT*9.+i*3.));
  // o reflexo, quebrado pela onda
  float r=q.y-3.;
  if(r>0.)c+=CERA*vivo*.85*exp(-abs(q.x+1.8*sin(s.y*1.1-uT*2.4+i))/(1.7+r*.05))*exp(-r/15.)*(.55+.45*sin(s.y*2.1-uT*3.1));
  c+=CERA*vivo*(.34*exp(-dot(q+vec2(0.,8.),q+vec2(0.,8.))/70.)+.1*exp(-length(q+vec2(0.,6.))/20.));
  // casco: papel dobrado, com as duas pontas para cima
  float borda=-2.2*smoothstep(3.,10.,abs(q.x));
  float casco=smoothstep(10.6,9.9,abs(q.x)+max(0.,q.y)*1.1)*smoothstep(borda-.35,borda+.35,q.y)*smoothstep(4.2,3.6,q.y);
  c=mix(c,vec3(.5,.36,.2)*(.4+.6*smoothstep(4.,-2.,q.y))*(1.-.45*step(0.,q.x)),casco*l.z);
  c=mix(c,vec3(.03,.02,.02),casco*smoothstep(.55,.2,abs(q.y-borda-.2))*l.z*.8);
  float vela=smoothstep(1.35,.95,abs(q.x))*step(-6.,q.y)*step(q.y,.2);
  c=mix(c,vec3(.95,.74,.46)*(.5+.5*smoothstep(0.,-6.,q.y)),vela*l.z);
  vec2 f=(q-vec2(.25*sin(uT*7.+i),-8.6))/vec2(1.5,2.9);
  f.x*=1.+.7*smoothstep(0.,-1.,f.y);
  return mix(c,vec3(1.,.93,.74),smoothstep(1.,.6,length(f))*l.z);
}
#endif
vec2 mover(vec2 uv){
  #if PAREDE==3
  // o ar em cima do fogo treme
  vec2 px=naArte(uv);
  if(abs(px.x-768.)<78.&&px.y>588.&&px.y<692.){
    float k=smoothstep(78.,50.,abs(px.x-768.))*smoothstep(588.,612.,px.y)*smoothstep(692.,668.,px.y);
    px.x+=k*(1.5*sin(px.y*.19+uT*6.3)+.9*sin(px.y*.41+uT*9.7));
    px.y+=k*1.4*sin(px.x*.23+uT*7.9);
    return vec2(px.x,TELA.y-px.y)/TELA;
  }
  #endif
  return uv;
}
vec3 apagar(vec3 a,vec3 marca,vec2 uv){
  vec2 px=naArte(uv);
  a*=1.-uPerto*.92*max(smoothstep(330.,400.,abs(px.x-768.)),smoothstep(716.,800.,px.y)*.75);
  return a;
}
vec3 acender(vec3 soma,vec3 a,vec3 marca,vec2 uv,vec3 p){
  vec2 px=naArte(vUv);
  #if PAREDE==1||PAREDE==2
  if(marca.g>.004){
    vec2 s=paisagem(p);
    #if PAREDE==1
    float agua=smoothstep(553.,560.,s.y);
    // a corrente anda para a esquerda, e leva o brilho com ela
    vec2 s0=s;
    s.x+=agua*(1.3*sin(s.y*.85+uT*1.5)+.6*sin(s.y*2.3-uT*2.2));
    vec3 c=texture2D(uRio,${trecho(RIO)}).rgb;
    c*=c;
    vec3 fora=noite(c,s);
    float crista=sin((s0.x+uT*11.)*.16+s0.y*1.9)*sin((s0.x+uT*7.)*.07-s0.y*.8);
    fora+=vec3(.05,.1,.17)*agua*smoothstep(.55,.95,crista)*uLua;
    for(int i=0;i<4;i++)if(uLuz[i].z>.004)fora=barco(fora,s0,uLuz[i],float(i));
    #else
    float agua=smoothstep(616.,622.,s.y);
    s.x+=agua*1.2*sin(s.y*.8+uT*1.5);
    vec3 c=texture2D(uRua,${trecho(RUA)}).rgb;
    c*=c;
    vec3 fora=noite(c,s);
    // o poste e o que ele deita na água
    vec2 d=s-vec2(721.,558.);
    float dele=max(exp(-dot(d,d)/150.),exp(-pow((s.x-736.)/7.,2.))*smoothstep(612.,622.,s.y));
    fora=mix(fora,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.3,.42,.7),dele*(1.-min(1.,uPoste)));
    fora+=vec3(1.,.66,.3)*uPoste*(.5*exp(-dot(d,d)/60.)+.16*exp(-length(d)/22.));
    #endif
    soma=mix(soma,fora*mix(.35,1.,smoothstep(.55,1.,marca.g)),marca.g);
  }
  #elif PAREDE==0
  if(marca.g>.004){vec3 c=texture2D(uCor,uv).rgb;c*=c;soma=mix(soma,c*(.35+uLua),marca.g);}
  #endif
  #if PAREDE!=1
  if(uFoco>.004){
    #if PAREDE==0
    vec2 perto=(px-vec2(768.,560.))/vec2(370.,300.);
    #elif PAREDE==2
    vec2 perto=(px-vec2(768.,560.))/vec2(300.,300.);
    #else
    vec2 perto=(px-vec2(768.,650.))/vec2(330.,330.);
    #endif
    float forca=PAREDE==3?.95+.05*sin(uT*7.3)+.04*sin(uT*11.9):1.;
    soma+=a*vec3(1.,.76,.5)*degraus(.6*forca*smoothstep(1.,0.,dot(perto,perto)))*uFoco*(1.-marca.g);
  }
  #endif
  #if PAREDE==3
  soma+=a*marca.b*uFogo*(1.05+.22*sin(uT*8.3+px.x*.06)+.16*sin(uT*13.1-px.y*.09));
  #endif
  return soma;
}`;

export const tinta: Tinta = { uniforms: sala, glsl };
