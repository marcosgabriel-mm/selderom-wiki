import { noise3 } from '../../landing/scene/glsl';
import type { Tinta } from '../casas';
import { PINTADA, PLANO, VAO } from './grade';

/** O que o pátio faz com a própria pintura: o céu que vira noite, a marca no chão e o luar pela grade. Quem escreve é Portao.tsx. */
export const patio = {
  /** a tarde que cai (tinge a pintura) e a noite (troca o céu) */
  uTarde: { value: 0 },
  uNoite: { value: 0 },
  /** a mancha da explosão, a brasa que sobra nela e o anel de areia que a pancada levanta (0 a 1, some em 1) */
  uMarca: { value: 0 },
  uBrasa: { value: 0 },
  uOnda: { value: 1 },
  /** a grade: a ponta dos dentes, em px da pintura */
  uGrade: { value: PINTADA },
  /** a lua: altura (tangente), quanto clareia, e a coroa em volta dela */
  uLuaY: { value: 0.1 },
  uLuar: { value: 0 },
  uCoroa: { value: 0 },
  /** o fogo na cidade */
  uFogo: { value: 0 },
};

/** O céu da Lua Letárgica: tinta quase preta, vinho no horizonte e nuvem rala em dois tons. A lua fica em cima do templo, na direção do portão. */
export const ceuGLSL = /* glsl */ `
uniform float uTarde,uNoite,uLuaY,uLuar,uCoroa;
const vec3 OSSO=vec3(.93,.88,.8);
const vec3 SANGUE=vec3(.64,.14,.17);
float acaso(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
/** a lua leva o desenho da marca da letargia: a cratera grande de um lado, os riscos que saem dela e a coroa de lâminas em volta */
vec4 lua(vec2 q){
  const float R=.06;
  vec2 p=(q-vec2(0.,uLuaY))/R;
  float r=length(p),w=.035;
  vec3 c=vec3(0.);float a=0.;
  float disco=smoothstep(1.+w,1.-w,r);
  // sombra do lado de baixo, em dois degraus
  float s=dot(p,normalize(vec2(-.5,.8)));
  vec3 cor=OSSO*(.8+.12*smoothstep(-.32,-.26,s)+.1*smoothstep(.2,.26,s));
  vec2 o=p-vec2(-.42,.12);float ro=length(o*vec2(1.25,1.));
  float mancha=smoothstep(.36,.33,ro)*(1.-smoothstep(.25,.22,ro)*.75);
  mancha=max(mancha,smoothstep(.15,.12,length(p-vec2(.42,.42))));
  mancha=max(mancha,smoothstep(.1,.07,length(p-vec2(.62,-.12))));
  mancha=max(mancha,smoothstep(.17,.14,length(p-vec2(.3,-.55))));
  mancha=max(mancha,smoothstep(.08,.05,length(p-vec2(-.2,-.68))));
  // os riscos que saem da cratera e morrem na beira
  float ang=atan(o.y,o.x);
  for(int i=0;i<5;i++){float g=-1.+float(i)*.5;mancha=max(mancha,.7*smoothstep(.035,.012,abs(ang-g*.8))*smoothstep(.36,.42,ro)*smoothstep(1.5,.9,ro));}
  cor=mix(cor,SANGUE*.62+.06,mancha*.8);
  c=mix(c,cor,disco);a=disco;
  // a coroa: dezesseis lâminas, que só aparecem quando a grade chega em cima
  float n=16.,g=atan(p.x,p.y)+.55*(r-1.3);
  float fatia=fract(g/6.28318*n)-.5,qual=floor(g/6.28318*n);
  float compr=1.52+.16*step(.5,fract(qual*.5));
  float larga=.36*smoothstep(compr,1.2,r)*smoothstep(1.12,1.22,r);
  float lamina=smoothstep(.03,-.03,abs(fatia)-larga)*smoothstep(.0,.05,larga);
  float nasce=smoothstep(0.,.25,uCoroa*1.4-mod(qual,n)/n);
  // embaixo ela pinga
  float gota=smoothstep(.03,-.03,abs(p.x)-.13*smoothstep(-2.6,-2.2,p.y)*smoothstep(-1.05,-1.9,p.y)-.02*step(-2.2,p.y)*step(p.y,-1.05));
  float coroa=max(lamina*nasce*step(1.1,r),gota*smoothstep(.7,1.,uCoroa)*step(1.08,r));
  c=mix(c,SANGUE*1.15,coroa*(1.-disco)*.9);a=max(a,coroa*.9);
  // o halo desce em anéis
  float halo=.2*smoothstep(1.62,1.58,r)+.13*smoothstep(2.35,2.3,r)+.07*smoothstep(3.4,3.34,r);
  c+=mix(OSSO*.4,SANGUE,.65)*halo*(1.-a);
  return vec4(c,a);
}
vec3 ceuDaNoite(vec3 d){
  float chato=length(d.xz),el=d.y/chato;vec2 rumo=d.xz/chato;
  vec3 c=mix(vec3(.23,.105,.115),vec3(.052,.04,.062),smoothstep(-.02,.42,el));
  c=mix(c,vec3(.03,.026,.04),smoothstep(.4,1.1,el));
  // estrela: poucas, e nenhuma perto do horizonte
  vec2 k=vec2(atan(abs(rumo.x),rumo.y)*26.+step(0.,rumo.x)*90.,el*26.),o=floor(k);float h=acaso(o);
  c+=OSSO*.75*step(.86,h)*smoothstep(.11,.03,length(fract(k)-.5-(vec2(acaso(o+7.),acaso(o+19.))-.5)*.7))*(.7+.3*sin(uT*(.6+h)+h*50.))*smoothstep(.12,.34,el);
  vec4 l=vec4(0.);
  if(d.z>0.)l=lua(vec2(-d.x,d.y)/d.z);
  c=mix(c+l.rgb*(1.-l.a),l.rgb,l.a);
  // nuvem rala, deitada, que anda devagar e passa na frente da lua
  vec3 p=vec3(rumo*1.5,el*7.5-uT*.004)+vec3(uT*.006,0.,0.);
  float f=snoise(p)+.5*snoise(p*vec3(2.3,2.3,2.1)+4.);
  float perto=d.z>0.?smoothstep(.5,.0,length(vec2(-d.x,d.y)/d.z-vec2(0.,uLuaY))):0.;
  vec3 nuvem=mix(vec3(.105,.07,.09),vec3(.36,.24,.24),perto*uLuar);
  float baixa=smoothstep(.75,.1,el);
  c=mix(c,nuvem,.55*smoothstep(.34,.38,f)*baixa);
  c=mix(c,nuvem*1.35,.5*smoothstep(.74,.78,f)*baixa);
  return c;
}`;

const n1 = (x: number) => x.toFixed(1);
const glsl = /* glsl */ `
// a céu aberto a câmera anda mais: a parede vai até a beira da pintura
#define CORTE .84
uniform float uMarca,uBrasa,uOnda,uGrade,uFogo;
${noise3}
${ceuGLSL}
vec2 mover(vec2 uv){return uv;}
vec3 apagar(vec3 a,vec3 marca,vec2 uv){
  #if PAREDE==0
  return a*(1.-marca.b*uMarca*.94);
  #else
  return a;
  #endif
}
/** dentro do vão do portão, em px da pintura */
float noVao(vec2 q){
  float x=abs(q.x-${n1(VAO.x)}),teto=${n1(VAO.arco)}-${n1(VAO.alto)}*sqrt(max(0.,1.-x*x/${n1(VAO.meia ** 2)}));
  return step(x,${n1(VAO.meia)})*smoothstep(-2.,2.,q.y-teto)*step(q.y,700.);
}
/** o luar entra pelo portão e deita no chão a sombra da grade */
float luarEm(vec3 p){
  float longe=${PLANO.toFixed(2)}-p.z;
  if(longe<.06||uLuar<.01)return 0.;
  vec2 q=vec2(${n1(VAO.x)}-p.x*${n1(920 / PLANO)},585.-(p.y+uLuaY*longe)*${n1(920 / PLANO)});
  float mole=.7+longe*.75;
  vec2 g=vec2(abs(fract((q.x-768.2)/24.07+.5)-.5)*24.07,abs(fract((q.y-uGrade+25.)/29.15+.5)-.5)*29.15);
  float barra=max(smoothstep(4.2+mole,4.2-mole,g.x),smoothstep(5.2+mole,5.2-mole,g.y));
  return noVao(q)*(1.-barra*smoothstep(mole,-mole,q.y-uGrade+18.));
}
vec3 acender(vec3 soma,vec3 a,vec3 marca,vec2 uv,vec3 p){
  vec2 px=vec2(uv.x,1.-uv.y)*vec2(1536.,1024.);
  // o céu: a pintura, tingida pela tarde, e depois a noite
  if(marca.g>.004){
    vec3 dia=a/max(.04,1.-marca.g*(1.-uDia))*mix(vec3(1.),vec3(.95,.5,.4),uTarde)*mix(1.,.55,uTarde*uTarde);
    vec3 c=dia*(1.-uNoite)*step(.05,uDia);
    if(uNoite>.004){vec3 n=ceuDaNoite(normalize(p-cameraPosition));c=mix(c,n*n,uDia>.05?uNoite:1.);}
    soma=mix(soma,c,marca.g);
  }
  float terra=1.-marca.g;
  soma*=mix(vec3(1.),mix(vec3(1.),vec3(1.08,.78,.66),uTarde),terra);
  // a claridade que sobra: vermelha quando a tarde acaba, quase nenhuma de noite
  soma+=a*terra*(vec3(.44,.24,.21)*uTarde*(1.-uDia)*(1.-uNoite*.55)+vec3(.085,.066,.075)*uNoite);
  #if PAREDE==2
  if(marca.b>.01){
    // a rua atrás da grade não é do pátio: recebe a lua por trás e o próprio fogo
    float rua=marca.b*terra,chao=smoothstep(588.,604.,px.y)*smoothstep(150.,60.,abs(px.x-768.)*150./max(30.,(px.y-585.)*1.9+20.));
    vec3 c=a*(vec3(.2,.13,.14)+vec3(.9,.76,.68)*uLuar*(.12+.55*chao));
    float f=0.;
    vec2 q=px-vec2(664.,498.);f+=exp(-dot(q,q)/420.)*(.8+.2*sin(uT*7.1));
    q=px-vec2(866.,470.);f+=exp(-dot(q,q)/300.)*(.8+.2*sin(uT*5.7+2.));
    q=px-vec2(722.,520.);f+=.8*exp(-dot(q,q)/160.)*(.8+.2*sin(uT*8.3+4.));
    q=px-vec2(842.,540.);f+=.8*exp(-dot(q,q)/200.)*(.8+.2*sin(uT*6.4+1.));
    c+=(a*2.6+.012)*vec3(1.,.4,.13)*f*uFogo;
    soma=mix(soma,c,rua*uNoite);
  }
  #endif
  float l=luarEm(p);
  soma+=a*vec3(1.,.83,.72)*l*uLuar*1.15*terra;
  #if PAREDE==0
  // a brasa respira nas rachaduras da mancha
  if(marca.b*uBrasa>.003){
    float n=snoise(vec3(px*vec2(.045,.13),uT*.12))+.5*snoise(vec3(px*vec2(.12,.3),uT*.2+7.));
    soma+=vec3(1.,.34,.07)*smoothstep(.28,.62,marca.b)*smoothstep(.25,.95,n)*uBrasa*1.5;
  }
  #endif
  if(uOnda<.999){
    float r=length((p-vec3(0.,-.36,-1.98)).xz),em=uOnda*3.4;
    float anel=smoothstep(.34,.0,abs(r-em))*smoothstep(.1,-.25,p.y)*(1.-uOnda);
    soma=mix(soma,vec3(.42,.27,.16)*(.35+uDia),step(.3,anel)*.4+step(.62,anel)*.35);
  }
  // a beira da pintura só aparece com a câmera adiantada, passada a roda de pilares: some no escuro
  return soma*smoothstep(.5,.35,abs(uv.x-.5));
}`;

export const tinta: Tinta = { uniforms: patio, glsl };
