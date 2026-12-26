import { Vector2, type Texture } from 'three';
import type { Tinta } from '../casas';
import { CORDAS, PARTITURA } from './arco';

/** O que a torre faz com a própria pintura. Quem escreve é Torre.tsx. */
export const sala = {
  uFora: { value: null as Texture | null },
  uFolha: { value: null as Texture | null },
  uCamara: { value: null as Texture | null },
  uPedra: { value: null as Texture | null },
  uPedestal: { value: null as Texture | null },
  /** a noite de fora nos vitrais, e o salão claro no fim do corredor */
  uAzul: { value: 0 },
  uSalao: { value: 0 },
  /** a claridade das velas em cima do que a cena mostra: a porta, a vitrine */
  uFoco: { value: 0 },
  /** os violinos da vitrine, que respondem a quem toca */
  uVitrine: { value: 0 },
  /** a porta: quanto cada corda treme, quanto dela resta, o quanto as folhas abriram e se a pedra ainda está lá */
  uTreme: { value: [0, 0, 0, 0, 0] },
  uCordas: { value: 1 },
  uAbre: { value: 0 },
  uTem: { value: 1 },
  /** a partitura escrita nas cordas: a força dela, e em x a nota da vez, em y quanto já soou */
  uPauta: { value: 0 },
  uNota: { value: new Vector2() },
};

/** Distâncias atrás da porta, no mundo: o plano dela, o meio da câmara e o raio */
export const PLANO = 6.9;
export const MEIO = 1.15;
const RAIO = 1.12;
const n = (x: number) => x.toFixed(3);
const PX = 920 / PLANO;

const glsl = /* glsl */ `
uniform float uAzul,uSalao,uFoco;
const vec2 TELA=vec2(1536.,1024.);
vec2 naArte(vec2 uv){return vec2(uv.x,1.-uv.y)*TELA;}
#if PAREDE==0
uniform sampler2D uFolha,uCamara,uPedra,uPedestal;
uniform float uTreme[5],uCordas,uAbre,uTem,uPauta;
uniform vec2 uNota;
const float CORDAS[5]=float[5](${CORDAS.map(n).join(',')});
const vec3 NOTAS[${PARTITURA.length}]=vec3[${PARTITURA.length}](${PARTITURA.map((p, i) => `vec3(${n(CORDAS[p.corda])},${n(p.y)},${n(i)})`).join(',')});
/** quanto a corda i saiu do lugar nesta altura: presa em cima e embaixo */
float barriga(int i,float y){return uTreme[i]*2.3*sin(3.14159*clamp((y-429.)/270.,0.,1.))*sin(uT*83.+float(i)*2.);}
/** a tinta da folha que está na distância u da dobradiça, no lado s. a: 0 fora dela */
vec4 folha(float s,vec3 P,vec3 r,out float t){
  float th=max(.002,uAbre*1.42),D=-r.z;
  t=(s*94.-P.x)/(r.x+s*D*cos(th)/sin(th));
  float u=t*D/sin(th);
  vec2 q=vec2(768.5+s*(94.-u),691.-(P.y+t*r.y));
  if(t<-.0001||u<0.||u>94.5)return vec4(0.);
  float dentro=texture2D(uFogos,vec2(q.x,1024.-q.y)/TELA).b;
  vec3 c=texture2D(uFolha,vec2((q.x-660.)/217.,1.-(q.y-432.)/312.)).rgb;
  // a beira do meio é um filete de ouro
  c=mix(c,vec3(.72,.55,.32),smoothstep(92.2,93.,u));
  return vec4(c*c,smoothstep(.35,.65,dentro));
}
/** a sala redonda atrás da porta: parede, chão, pedestal e a luz da pedra */
vec3 camara(vec3 P,vec3 r){
  const float Z=${n(MEIO * PX)},R=${n(RAIO * PX)},CHAO=-48.;
  const vec3 AZUL=vec3(.34,.52,1.);
  // o cilindro: a parede de lá é a segunda batida
  vec2 o=vec2(P.x,P.z+Z),d=r.xz;
  float A=dot(d,d),B=dot(o,d),C=dot(o,o)-R*R;
  float t=(-B+sqrt(max(0.,B*B-A*C)))/A;
  vec3 q=P+t*r,c;
  vec3 em=vec3(0.,4.,-Z);
  if(q.y<CHAO){
    t=(CHAO-P.y)/r.y;q=P+t*r;
    vec2 m=q.xz/${n(PX)};
    float zv=1.7+abs(fract(m.y*.5)*2.-1.)*1.6,xv=(abs(fract(m.x*.5+.25)*2.-1.)-.5)*1.1;
    c=texture2D(uCor,vec2(768.+xv/zv*920.,1024.-(691.+331./zv))/TELA).rgb;c*=c;
    // o chão é polido: a pedra se vê nele
    float risca=smoothstep(12.,0.,abs(q.x-(P.x+r.x*Z/-r.z)*.9))*smoothstep(-Z-20.,-Z+90.,q.z);
    c=c*.9+AZUL*.05*risca*uTem;
  }else{
    float k=atan(q.x,-(q.z+Z))/1.0472,h=(q.y-CHAO)/309.;
    c=texture2D(uCamara,vec2(1.-abs(fract(k+.5)-.5)*2.,min(h,.998))).rgb;c*=c;
    c*=smoothstep(1.25,.8,h);
  }
  float longe=length(q-em);
  float pulso=.94+.06*sin(uT*1.7);
  vec3 s=c*(AZUL*uTem*pulso*2.6*degraus(1./(1.+longe*longe/5200.))+vec3(1.,.72,.45)*.16*smoothstep(-Z*1.3,0.,q.z)+.012);
  // o pedestal e a pedra ficam em pé no meio, virados para quem olha
  t=Z/-r.z;q=P+t*r;
  vec2 e=vec2(q.x/19.+.5,(q.y-CHAO)/40.);
  if(e.x>.04&&e.x<.96&&e.y>0.&&e.y<.985){
    vec3 p=texture2D(uPedestal,e).rgb;
    float corpo=e.y>.93||e.y<.16?1.:step(.13,e.x)*step(e.x,.84);
    s=mix(s,p*p*(AZUL*uTem*1.5*smoothstep(-.4,1.,e.y)+vec3(1.,.72,.45)*.22),corpo);
  }
  vec2 g=q.xy-vec2(0.,7.+.8*sin(uT*1.1));
  e=g/vec2(16.5,22.)+.5;
  if(uTem>.01){
    s+=AZUL*uTem*pulso*(.42*exp(-dot(g,g)/170.)+.12*exp(-dot(g,g)/1500.));
    if(e.x>0.&&e.x<1.&&e.y>0.&&e.y<1.){vec4 p=texture2D(uPedra,e);s=mix(s,p.rgb*p.rgb*1.25*pulso,p.a*uTem);}
  }
  return s;
}
#endif
#if PAREDE==2
uniform sampler2D uFora;
#endif
#if PAREDE==3
uniform float uVitrine;
#endif
vec2 mover(vec2 uv){
  #if PAREDE==0
  vec2 px=naArte(uv);
  if(px.y>429.&&px.y<699.&&px.x>742.&&px.x<795.){
    for(int i=0;i<5;i++){
      float x=px.x-CORDAS[i];
      if(abs(x)<5.){px.x=CORDAS[i]+clamp(x-barriga(i,px.y)*smoothstep(5.,2.6,abs(x)),-5.,5.);break;}
    }
    return vec2(px.x,TELA.y-px.y)/TELA;
  }
  #elif PAREDE==3
  vec2 px=naArte(uv);
  if(uVitrine>.002&&px.y>500.&&px.y<604.&&px.x>640.&&px.x<896.){
    float k=(px.x-666.)/51.1,i=floor(k+.5),d=(k-i)*51.1;
    px.x+=uVitrine*1.5*sin(uT*71.+i*1.9)*smoothstep(19.,14.,abs(d))*smoothstep(500.,506.,px.y)*smoothstep(604.,598.,px.y);
    return vec2(px.x,TELA.y-px.y)/TELA;
  }
  #endif
  return uv;
}
vec3 apagar(vec3 a,vec3 marca,vec2 uv){
  #if PAREDE==0
  // com a câmera perto da porta, as mesas passam rente aos lados: ficam no escuro
  vec2 px=naArte(uv);
  a*=1.-uFoco*.9*smoothstep(128.,190.,abs(px.x-768.))*smoothstep(585.,650.,px.y);
  #endif
  return a;
}
vec3 acender(vec3 soma,vec3 a,vec3 marca,vec2 uv,vec3 p){
  vec2 px=naArte(vUv);
  #if PAREDE==2
  if(marca.g>.004){
    // a cidade está lá longe: cada ponto do vidro mostra o pedaço para onde o olho aponta
    vec3 o=vec3(-cameraPosition.x,cameraPosition.y,-cameraPosition.z),q=vec3(-p.x,p.y,-p.z);
    const float LONGE=14.;
    vec3 h=o+(q-o)*((-LONGE-o.z)/min(-.01,q.z-o.z));
    float anda=max(0.,-o.z),cabe=(4.8/(4.8-anda))*((LONGE-anda)/LONGE);
    vec2 s=vec2(768.,360.)+(vec2(768.,691.)+920.*vec2(h.x,-h.y)/LONGE-vec2(768.,360.))/cabe;
    // o que a lua deita na água nunca para
    float agua=smoothstep(372.,384.,s.y)*smoothstep(540.,500.,s.y);
    s.x+=agua*1.1*sin(s.y*.9+uT*1.6);
    vec3 c=texture2D(uFora,clamp(vec2((s.x-520.)/496.,1.-(s.y-50.)/620.),vec2(.004),vec2(.996))).rgb;
    c*=c;
    float quente=smoothstep(.02,.16,c.r-c.b*.8);
    vec2 g=floor(s/7.);
    float acaso=fract(sin(dot(g,vec2(127.1,311.7)))*43758.5453);
    vec3 fora=c*(uLua*1.05+.1)+c*quente*(.5+.7*sin(uT*(.7+acaso*2.4)+acaso*40.));
    fora+=c*agua*smoothstep(.2,.5,c.b)*.8*sin(s.y*1.7-uT*2.3+sin(s.x*.4)*2.);
    // estrelas, no que é céu
    vec2 e=floor(s/5.);
    float acha=fract(sin(dot(e,vec2(41.3,289.1)))*9758.5453);
    fora+=vec3(.6,.7,.95)*step(.975,acha)*smoothstep(1.4,.2,length(s-(e+.5)*5.))*smoothstep(300.,200.,s.y)*smoothstep(.12,.04,c.b)*(.5+.5*sin(uT*(.6+acaso)+acha*300.))*uLua;
    // rente ao caixilho o vidro escurece: é a espessura da pedra
    soma=mix(soma,fora*mix(.4,1.,smoothstep(.6,1.,marca.g)),marca.g);
  }
  #else
  if(marca.g>.004){
    vec3 cru=texture2D(uCor,uv).rgb;cru*=cru;
    #if PAREDE==1
    float vitral=smoothstep(250.,240.,px.y);
    soma=mix(soma,mix(cru*(.25+uSalao*1.05)*vec3(.9,.97,1.06),cru*uAzul,vitral),marca.g*mix(.85,1.,vitral));
    #else
    soma=mix(soma,cru*uAzul,marca.g);
    #endif
  }
  #endif
  #if PAREDE==0||PAREDE==3
  if(uFoco>.004){
    #if PAREDE==0
    vec2 perto=(px-vec2(768.,560.))/vec2(230.,300.);
    #else
    vec2 perto=(px-vec2(768.,560.))/vec2(270.,300.);
    #endif
    float d2=dot(perto,perto);
    soma+=a*vec3(1.,.8,.56)*degraus(.62*smoothstep(1.,0.,d2)*(1.+.03*sin(uT*5.3)))*uFoco*(1.-marca.g);
  }
  #endif
  #if PAREDE==3
  soma+=a*marca.b*uVitrine*1.6;
  #endif
  #if PAREDE==0
  if(marca.b>.004&&(uAbre>.0005||uCordas<.999)){
    vec3 P=vec3(px.x-768.5,691.-px.y,0.);
    vec3 r=P-vec3(cameraPosition.x,cameraPosition.y,${n(PLANO)}+cameraPosition.z)*${n(PX)};
    float t1,t2;
    vec4 f1=folha(-1.,P,r,t1),f2=folha(1.,P,r,t2);
    vec3 c=camara(P,r);
    // a folha recebe a luz da sala enquanto está de frente, e a da pedra quando vira
    vec3 luzDela=vec3(1.,.8,.58)*(.09+.34*uLampioes)*(1.-.75*uAbre)+vec3(.3,.46,1.)*uTem*.4*uAbre;
    vec3 d=uMaoEm-p;
    luzDela+=VELA*degraus(alcance(uMaoEm,p,.46))*uMao*1.6*(1.-.6*uAbre);
    c=mix(c,f1.rgb*luzDela,f1.a);
    c=mix(c,f2.rgb*luzDela,f2.a);
    // o espelho das cravelhas desce para dentro da soleira
    float desceu=px.y-60.*uAbre;
    if(desceu>696.){
      vec2 v=vec2(px.x-768.5,738.-desceu);
      float tem=max(smoothstep(1.04,.97,length(v/vec2(39.,25.))),0.);
      for(int i=0;i<5;i++)tem=max(tem,smoothstep(4.2,3.4,abs(px.x-CORDAS[i]))*step(desceu,718.));
      vec3 o=texture2D(uCor,vec2(px.x,1024.-desceu)/TELA).rgb;
      c=mix(c,o*o*luzDela*1.3,tem);
    }
    // as cordas soltam de baixo e sobem, uma depois da outra
    for(int i=0;i<5;i++){
      float fim=mix(425.,699.,clamp(uCordas*1.8-float(i)*.2,0.,1.));
      float x=abs(px.x-CORDAS[i]-barriga(i,px.y));
      float fio=smoothstep(1.9,1.1,x)*step(px.y,fim);
      c=mix(c,vec3(.62,.42,.2)*(smoothstep(1.5,.2,x)*.9+.05)*(.5+.6*uLampioes),fio);
    }
    soma=mix(soma,c,smoothstep(.3,.7,marca.b));
  }
  if(px.x>738.&&px.x<800.&&px.y>425.&&px.y<702.){
    vec3 ouro=vec3(1.,.72,.34);
    for(int i=0;i<5;i++)soma+=ouro*.5*uTreme[i]*exp(-abs(px.x-CORDAS[i])*.7)*sin(3.14159*clamp((px.y-429.)/270.,0.,1.))*uCordas;
    // a partitura, em pé nas cinco cordas
    if(uPauta>.002)for(int i=0;i<${PARTITURA.length};i++){
      vec2 q=px-NOTAS[i].xy;
      float k=NOTAS[i].z-uNota.x;
      float d=length(vec2(q.x*.96+q.y*.3,(q.y-q.x*.3)*1.28));
      float haste=smoothstep(1.1,.4,abs(q.y+2.6))*step(-17.,q.x)*step(q.x,-2.);
      float cabeca=max(smoothstep(5.2,4.2,d),haste);
      if(k<-.5){soma=mix(soma,ouro*.95,cabeca*uPauta);soma+=ouro*.16*exp(-d*.22)*uPauta;}
      else if(k<.5){
        float pisca=.72+.28*sin(uT*4.2);
        soma=mix(soma,mix(ouro*.85,vec3(1.,.95,.8),uNota.y)*pisca,cabeca*uPauta);
        soma+=ouro*(.34+.4*uNota.y)*pisca*exp(-d*.17)*uPauta;
        // o anel fecha com o arco
        float volta=atan(q.x,q.y)/6.28318+.5;
        soma=mix(soma,vec3(1.,.93,.76),smoothstep(1.1,.4,abs(length(q)-10.5))*(volta<uNota.y?1.:.22)*uPauta);
      }else{soma=mix(soma,vec3(.02,.014,.01),smoothstep(8.5,5.,d)*.75*uPauta);soma=mix(soma,ouro*.62,cabeca*uPauta*.9);}
    }
  }
  #endif
  return soma;
}`;

export const tinta: Tinta = { uniforms: sala, glsl };
