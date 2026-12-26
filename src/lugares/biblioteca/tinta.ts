import { Vector2, Vector4, type Texture } from 'three';
import type { Tinta } from '../casas';
import { CARTA, LEAO, MORCEGO } from './carta';

export const FIOS = LEAO.length + MORCEGO.length - 1;
const ASTROS = [...LEAO, ...MORCEGO.slice(0, -1)];
const n1 = (x: number) => x.toFixed(1);

/** O que a biblioteca faz com a própria pintura. Quem escreve é Ceu.tsx. */
export const estante = {
  /** a porta da rua: 0 aberta, como o pintor a deixou; 1 fechada */
  uFechada: { value: 0 },
  /** onde estão os pés de quem espera do lado de fora, em px a partir do meio */
  uPes: { value: 0 },
  /** o relógio da torre: o ângulo dos dois ponteiros */
  uHora: { value: new Vector2() },
  /** o céu de noite na cúpula */
  uCeuDela: { value: 0 },
  uFiguras: { value: null as Texture | null },
  /** a carta na última cena, e cada figura: leão, morcego, Sol e Lua */
  uCarta: { value: 0 },
  uFigura: { value: new Vector4() },
  /** os fios entre as estrelas; o último é o que está na mão */
  uFios: { value: Array.from({ length: FIOS }, () => new Vector4(0, 0, 0, 0)) },
  /** quanto brilha cada estrela */
  uAstros: { value: ASTROS.map(() => 0) },
  uCidade: { value: 0 },
};

const glsl = /* glsl */ `
uniform float uFechada,uPes,uCeuDela,uCarta,uCidade,uAstros[${ASTROS.length}];
uniform vec2 uHora;uniform vec4 uFigura,uFios[${FIOS}];uniform sampler2D uFiguras;
const vec3 MANHA=vec3(1.,.92,.8);
const vec3 DOURADO=vec3(1.,.72,.34);
const vec2 ONDE[${ASTROS.length}]=vec2[${ASTROS.length}](${ASTROS.map(([x, y]) => `vec2(${n1(x)},${n1(y)})`).join(',')});
vec2 emPx(vec2 uv){return vec2(uv.x,1.-uv.y)*vec2(1536.,1024.);}
float sorte(float n){return fract(sin(n*91.345)*47453.5453);}
/** a folha da porta foi pintada de lado: fechar é abri-la na largura até o meio do vão */
vec2 mover(vec2 uv){
  #if PAREDE==2
  vec2 p=emPx(uv);float d=768.6-abs(p.x-768.6);
  float beira=mix(722.,767.8,uFechada);
  if(p.y<304.||p.y>748.||d<623.||d>beira)return uv;
  d=623.+(d-623.)*99./(beira-623.);
  return vec2((p.x<768.6?d:1537.2-d)/1536.,uv.y);
  #else
  return uv;
  #endif
}
float risco(vec2 p,vec2 a,vec2 b){vec2 e=b-a,w=p-a;return length(w-e*clamp(dot(w,e)/max(dot(e,e),1e-4),0.,1.));}
#if PAREDE==0
/** o ponteiro: haste, lança e contrapeso */
float ponteiro(vec2 p,float a,float longo,float meia){
  float s=sin(a),c=cos(a);p=vec2(c*p.x+s*p.y,-(c*p.y-s*p.x));
  float haste=max(abs(p.x)-meia*(1.-.55*clamp(p.y/longo,0.,1.)),max(p.y-longo,-p.y-longo*.24));
  float lanca=abs(p.x)*1.5+abs(p.y-longo*.72)-meia*2.9;
  return min(haste,lanca);
}
#endif
vec3 apagar(vec3 a,vec3 marca,vec2 uv){
  #if PAREDE==0
  vec2 p=emPx(uv)-vec2(768.3,375.5);
  if(dot(p,p)<1300.){
    float d=min(min(ponteiro(p,uHora.x,16.5,1.5),ponteiro(p,uHora.y,26.5,1.05)),length(p)-3.4);
    a=mix(a,vec3(.035,.026,.022),smoothstep(1.7,.9,d));
    a=mix(a,vec3(.74,.5,.22)*(.72+.5*smoothstep(2.5,-2.5,p.x+p.y)),smoothstep(.45,-.35,d));
  }
  #elif PAREDE==2
  a*=1.-.8*marca.b*uFechada;
  #endif
  return a;
}
#if PAREDE==2
/** a sombra dos dois pés na luz que passa por baixo da porta; mais longe da porta, mais larga e mais mole */
float pes(vec2 p){
  float longe=max(0.,p.y-748.),abre=1.+longe*.03;
  float x=(p.x-768.)/abre-uPes,m=smoothstep(7.5+longe*.12,3.6-longe*.03,abs(abs(x)-9.));
  return 1.-.93*m*smoothstep(70.,20.,longe);
}
#endif
vec3 acender(vec3 soma,vec3 a,vec3 marca,vec2 uv,vec3 p){
  vec2 px=emPx(uv);
  // de noite a cúpula tem estrelas: a mesma direção é sempre a mesma estrela, em qualquer parede
  if(uCeuDela>.01&&marca.g>.02&&px.y<350.){
    vec3 d=normalize(p-cameraPosition);
    vec2 g=vec2(atan(d.x,-d.z),asin(d.y))*46.,o=floor(g);
    float h=sorte(o.x*7.13+o.y*131.7);
    float e=smoothstep(.17,.03,length(fract(g)-.5-(vec2(sorte(h*31.),sorte(h*57.))-.5)*.6))*step(.6,h);
    soma=mix(soma,vec3(.012,.018,.045)+e*(.25+.75*sorte(h*97.))*(.75+.25*sin(uT*(1.+h*3.)+h*40.))*vec3(.95,.9,.8),marca.g*uCeuDela);
  }
  #if PAREDE==2
  if(uFechada>.01&&px.y>300.&&px.y<860.){
    float x=abs(px.x-768.),luzDela=0.;
    if(px.y<749.)luzDela=step(330.,px.y)*(smoothstep(1.5,.2,x)*1.1+.05*exp(-x/11.))*(px.y>740.?pes(px):1.)+smoothstep(2.6,.6,abs(px.y-747.))*smoothstep(147.,143.,x)*pes(px)*1.2;
    float longe=px.y-748.;
    vec3 chao=longe>0.?(min(a,vec3(.2,.19,.18))*3.4+.008)*exp(-longe/24.)*smoothstep(168.+longe*.8,118.,x)*pes(px):vec3(0.);
    soma+=MANHA*uFechada*(luzDela+chao);
  }
  #elif PAREDE==1
  vec2 c=px-vec2(${n1(CARTA.x)},${n1(CARTA.y)});float r=length(c);
  if(r<${n1(CARTA.r)}&&uCarta>.01){
    float vidro=smoothstep(${n1(CARTA.r)},${n1(CARTA.r - 8)},r);
    // o papel tem um resto de luz própria: dá para ver a carta antes de acender alguma coisa
    soma+=a*uCarta*vidro*(.42+.5*uCidade);
    vec3 f=texture2D(uFiguras,vec2((px.x-528.)/480.,1.-(px.y-206.)/480.)).rgb;
    f*=f;
    float leao=smoothstep(0.,.3,uFigura.x*1.3-(px.x-632.)/255.),morcego=smoothstep(0.,.3,uFigura.y*1.3-(px.x-826.)/170.);
    float some=1.-smoothstep(.0,.13,uCidade);
    float astro=px.x<768.?uFigura.z*(1.05+.12*sin(uT*1.7)):uFigura.w;
    soma+=DOURADO*uCarta*some*(f.r*leao*.95+f.g*morcego*.95+f.b*astro);
    // o Sol e a Lua acendem o papel em volta
    soma+=a*uCarta*some*(vec3(3.4,2.3,1.1)*uFigura.z*smoothstep(95.,20.,length(px-vec2(640.,479.)))+vec3(1.7,1.9,2.4)*uFigura.w*smoothstep(80.,15.,length(px-vec2(884.,520.))));
    float fio=9.,estrela=0.;
    for(int i=0;i<${FIOS};i++){vec4 t=uFios[i];if(t.x>0.)fio=min(fio,risco(px,t.xy,t.zw));}
    for(int i=0;i<${ASTROS.length};i++){
      vec2 q=abs(px-ONDE[i]);float v=uAstros[i],t=.55+v*.75;
      // estrela de quatro pontas, como as do pintor
      estrela=max(estrela,min(1.4,v)*(smoothstep(1.,.2,(q.x+q.y+3.2*sqrt(q.x*q.y))/(7.5*t))+.32*exp(-dot(q,q)/(34.*t*t))));
    }
    soma+=uCarta*some*(DOURADO*(.95*smoothstep(1.15,.35,fio)+.16*smoothstep(6.,.0,fio))+vec3(1.,.93,.76)*estrela);
  }
  #endif
  return soma;
}`;

export const tinta: Tinta = { uniforms: estante, glsl };
