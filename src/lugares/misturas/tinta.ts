import { Vector3, type Texture } from 'three';
import type { Tinta } from '../casas';
import { CORES } from './pocao';

/** O que a loja faz com a própria pintura. Quem escreve é Loja.tsx. */
export const loja = {
  /** os frascos das estantes, que brilham sozinhos */
  uFrascos: { value: 0 },
  /** parede das gavetas: moedas a mais em cada pilha, o quanto a balança pende e o quanto as borboletas se agitam */
  uMoedas: { value: new Vector3() },
  uPende: { value: 0 },
  uAgita: { value: 0 },
  /** a rua: a noite que chega, e as janelas da casa do norte que se apagam */
  uNoite: { value: 0 },
  uCasa: { value: 0 },
  /** o céu da rua, inteiro por trás do arco e do sino (ceu.webp) */
  uCeuTodo: { value: null as Texture | null },
  /** os alambiques: quanto resta em cada bulbo, até onde a cor já correu no vidro (cabeça) e de onde ela já saiu (cauda) */
  uBulbo: { value: new Vector3(1, 1, 1) },
  uCabeca: { value: new Vector3() },
  uCauda: { value: new Vector3() },
  /** o fio que cai no balão, o nível dele e as duas cores */
  uJorro: { value: 0 },
  uJorroCor: { value: new Vector3() },
  uBalao: { value: 0 },
  uBalaoCor: { value: new Vector3() },
};

/** Os bulbos na pintura: centro, raio e a altura do líquido que o pintor deixou. */
export const BULBOS = [[670.3, 390, 21.7, 394], [795.3, 317.7, 19.7, 324], [868, 389, 21.7, 394]];
export const BALAO = { x: 769, y: 583 };
/** O caminho de cada cor pelo vidro. A de cima desce, dá a volta e entra pelo bulbo da direita */
const DIREITA = [[863, 410], [850, 419.5], [835, 421.5], [815, 416], [797, 406], [782, 398], [768, 395.5]];
const CANOS = [
  [[673, 410], [686, 419.5], [703, 421.5], [722, 416], [740, 404.5], [754, 397.5], [768, 395.5]],
  [[796.7, 343], [797, 360], [799, 375], [805, 386], [813, 390], [820, 385], [818, 377], [813, 373], [814, 366], [822, 357], [836, 354], [850, 357], [864, 367], ...DIREITA],
  DIREITA,
];
const n = (x: number) => x.toFixed(4);
/** cada cano vira uma função: a que distância o ponto está dele, e em que altura do caminho (0 a 1) */
const cano = (pts: number[][], i: number) => {
  const passos = pts.slice(1).map((p, k) => Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]));
  const total = passos.reduce((a, b) => a + b, 0);
  let s = 0;
  const linhas = passos.map((d, k) => `  trecho(p,vec2(${n(pts[k][0])},${n(pts[k][1])}),vec2(${n(pts[k + 1][0])},${n(pts[k + 1][1])}),${n(s / total)},${n((s += d) / total)},m);`);
  return `vec2 cano${i}(vec2 p){vec2 m=vec2(99.,0.);\n${linhas.join('\n')}\n  return m;}`;
};
const cor = (c: readonly number[]) => `vec3(${c.map(n).join(',')})`;

const glsl = /* glsl */ `
#if PAREDE==2
uniform sampler2D uCeuTodo;
#endif
uniform float uFrascos,uPende,uAgita,uNoite,uCasa,uJorro,uBalao;
uniform vec3 uMoedas,uBulbo,uCabeca,uCauda,uJorroCor,uBalaoCor;
const vec2 TELA=vec2(1536.,1024.);
vec2 naArte(vec2 uv){return vec2(uv.x,1.-uv.y)*TELA;}
#if PAREDE==1
const vec4 BULBOS[3]=vec4[3](${BULBOS.map((b) => `vec4(${b.map(n).join(',')})`).join(',')});
const vec3 COR[3]=vec3[3](${CORES.map((c) => cor(c.cor)).join(',')});
const vec2 BALAO=vec2(${n(BALAO.x)},${n(BALAO.y)});
void trecho(vec2 p,vec2 a,vec2 b,float s0,float s1,inout vec2 m){vec2 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);float e=length(p-a-t*d);if(e<m.x)m=vec2(e,mix(s0,s1,t));}
${CANOS.map(cano).join('\n')}
#endif
#if PAREDE==3
/** as borboletas nos potes: três prateleiras */
const vec2 ASAS[17]=vec2[17](vec2(669.,333.),vec2(717.,327.),vec2(770.,323.),vec2(823.,328.),vec2(868.,334.),
  vec2(651.,413.),vec2(697.,408.),vec2(746.,410.),vec2(795.,413.),vec2(842.,408.),vec2(886.,413.),
  vec2(649.,494.),vec2(693.,492.),vec2(738.,492.),vec2(787.,492.),vec2(841.,492.),vec2(889.,494.));
/** a pilha cresce por baixo: o topo sobe, e as moedas se repetem até o balcão */
float pilha(float y,float topo,float mais){
  const float MOEDA=4.4;
  float novo=topo-MOEDA*mais;
  if(y<novo-1.||y>608.||mais<.5)return y;
  if(y<novo+7.)return y+MOEDA*mais;
  return y<topo+7.?y+MOEDA*ceil((topo+7.-y)/MOEDA):y;
}
#endif
vec2 mover(vec2 uv){
  vec2 px=naArte(uv);
  #if PAREDE==1
  // o líquido que o pintor deixou some: a metade de cima do vidro, espelhada, toma o lugar dele
  for(int i=0;i<3;i++){vec2 d=px-BULBOS[i].xy;float r=BULBOS[i].z-2.;if(dot(d,d)<r*r&&px.y>BULBOS[i].w-1.)px.y=2.*BULBOS[i].w-2.-px.y;}
  vec2 b=px-BALAO;
  if(dot(b,b)<27.*27.&&px.y>581.&&px.y<603.)px.y=1162.-px.y;
  if(abs(px.x-768.7)<5.&&px.y>502.&&px.y<537.)px.x+=11.;
  return vec2(px.x,TELA.y-px.y)/TELA;
  #elif PAREDE==3
  if(px.x>625.&&px.x<912.&&px.y>300.&&px.y<516.){
    for(int i=0;i<17;i++){
      vec2 d=px-ASAS[i];
      if(abs(d.x)<20.&&abs(d.y)<19.){
        float f=float(i),bate=abs(sin(uT*(5.+mod(f,3.))+f*1.7))*smoothstep(.1,.5,sin(uT*.7+f*2.3)*.5+.5*uAgita+.15);
        px.x=ASAS[i].x+sign(d.x)*min(abs(d.x)/(1.-.62*bate),20.);
        px.y-=bate*2.*smoothstep(19.,8.,abs(d.y));
        break;
      }
    }
  }
  // a balança pende para o lado das moedas
  px.y-=uPende*clamp(px.x-768.3,-51.,51.)*smoothstep(684.,694.,px.x)*smoothstep(851.,841.,px.x)*smoothstep(502.,514.,px.y)*smoothstep(604.,591.,px.y);
  if(px.x>860.5&&px.x<878.5)px.y=pilha(px.y,589.,uMoedas.x);
  else if(px.x>878.5&&px.x<897.5)px.y=pilha(px.y,572.,uMoedas.y);
  else if(px.x>897.5&&px.x<915.5)px.y=pilha(px.y,582.5,uMoedas.z);
  return vec2(px.x,TELA.y-px.y)/TELA;
  #else
  return uv;
  #endif
}
vec3 apagar(vec3 a,vec3 marca,vec2 uv){return a;}
vec3 acender(vec3 soma,vec3 a,vec3 marca,vec2 uv,vec3 p){
  // o ponto da tela, não o de onde a tinta veio (mover)
  vec2 px=naArte(vUv);
  // o que há nos frascos tem luz própria, cada prateleira no seu fôlego
  float vidro=marca.b;
  #if PAREDE==2
  vidro*=1.-marca.g;
  #endif
  soma+=a*vidro*uFrascos*(.8+.3*sin(uT*.6+floor(px.x*.021)*2.1+floor(px.y*.013)*1.3));
  #if PAREDE==2
  if(marca.g>.004){
    // a rua não depende da luz da loja: aqui ela volta a ser a do pintor, e depois anoitece
    vec3 cru=a/max(.04,1.-marca.g*(1.-max(uDia,uSol)));
    // o céu é uma folha só, lá longe: cada ponto mostra o pedaço para onde o olho aponta, por trás do arco e do sino
    float eCeu=marca.b;
    vec2 s=px;
    if(eCeu>0.){
      vec3 o=vec3(-cameraPosition.x,cameraPosition.y,-cameraPosition.z),q=vec3(-p.x,p.y,-p.z);
      vec3 h=o+(q-o)*((-7.2-o.z)/min(-.01,q.z-o.z));
      s=vec2(768.,480.)+(vec2(768.,545.)+920.*vec2(h.x,-h.y)/7.2-vec2(768.,480.))/(1.+1.08*max(0.,-o.z));
      vec3 t=texture2D(uCeuTodo,clamp(vec2((s.x-664.)/184.,1.-(s.y-336.)/152.),vec2(.01),vec2(.99,.965))).rgb;
      // rente aos telhados vale a pintura: é a mesma cor, com o contorno dela
      cru=mix(cru,t*t,eCeu*smoothstep(484.,466.,px.y));
      s=mix(px,s,step(px.y,475.));
    }
    float alto=clamp((540.-s.y)/190.,0.,1.);
    vec2 c=floor(s/4.5);
    float h=fract(sin(dot(c,vec2(127.1,311.7)))*43758.5453);
    float astro=step(.93,h)*smoothstep(1.5,.2,length(s-(c+.5)*4.5))*(.6+.4*sin(uT*(1.+h*2.)+h*40.));
    vec3 ceu=mix(vec3(.040,.030,.070),vec3(.008,.011,.030),alto)+cru*vec3(.05,.045,.08)+vec3(.55,.6,.75)*astro*smoothstep(.45,1.,uNoite);
    // cada lampião da rua segura um pedaço dela
    float poste=smoothstep(46.,0.,length(px-vec2(686.,506.)))+.8*smoothstep(34.,0.,length(px-vec2(710.,535.)))+smoothstep(46.,0.,length(px-vec2(822.,526.)));
    vec3 rua=cru*(vec3(.12,.12,.22)+VELA*poste*.75*smoothstep(.5,.36,dot(sqrt(cru),vec3(.3,.59,.11))));
    vec3 noite=mix(rua,ceu,eCeu);
    float aNorte=step(746.,px.x)*step(px.x,786.)*step(474.,px.y)*step(px.y,572.);
    noite=mix(noite,cru*1.15,marca.r*(1.-uCasa*aNorte));
    // a beira do vão fica em linha de tinta: ali a pintura estica entre a porta e a rua
    float vao=step(664.,px.x)*step(px.x,850.);
    float beira=mix(1.,mix(.12,1.,smoothstep(671.,677.,px.x)*smoothstep(841.,835.,px.x)*smoothstep(706.,699.,px.y)),vao);
    soma=mix(soma,mix(cru,noite,uNoite)*beira,marca.g);
  }
  #endif
  #if PAREDE==1
  float l=dot(sqrt(a),vec3(.3,.59,.11));
  if(px.x>632.&&px.x<906.&&px.y>280.&&px.y<430.){
    vec2 m;
    #define CORRE(i,f,k) m=f(px);soma=mix(soma,COR[i]*(.5+.9*l),smoothstep(3.1,1.9,m.x)*smoothstep(uCabeca.k+.012,uCabeca.k-.012,m.y)*smoothstep(uCauda.k-.012,uCauda.k+.012,m.y)*step(.001,uCabeca.k)*step(uCauda.k,.995));
    CORRE(0,cano0,x)
    CORRE(1,cano1,y)
    CORRE(2,cano2,z)
    for(int i=0;i<3;i++){
      vec4 b=BULBOS[i];
      vec2 d=px-b.xy;
      float r=length(d),tem=i==0?uBulbo.x:i==1?uBulbo.y:uBulbo.z;
      float y=b.y+b.z*(.93-1.12*tem)+.7*sin(px.x*.4+uT*2.2)*smoothstep(0.,.2,tem);
      float dentro=smoothstep(b.z-1.6,b.z-3.2,r)*smoothstep(-.7,.7,px.y-y)*step(.01,tem);
      // mais claro no fundo do vidro, um fio de luz na superfície, e o brilho que o pintor pôs continua por cima
      vec3 liq=COR[i]*(.4+.75*smoothstep(-2.,b.z,d.y)*smoothstep(b.z,b.z*.4,abs(d.x))+.8*smoothstep(1.4,0.,abs(px.y-y)))+smoothstep(.45,.8,l)*.35;
      soma=mix(soma,liq,dentro);
      soma+=COR[i]*.2*tem*pow(smoothstep(37.,b.z,r),2.)*step(b.z,r)*(.1+l);
    }
  }
  vec2 d=px-BALAO;
  if(abs(d.x)<60.&&d.y>-80.&&d.y<60.){
    float fio=smoothstep(1.9,.9,abs(px.x-768.7-.5*sin(px.y*.3-uT*14.)))*step(504.,px.y)*step(px.y,602.-32.*uBalao)*uJorro;
    soma=mix(soma,uJorroCor*1.3,fio);
    float r=length(d),y=602.-33.*uBalao+.6*sin(px.x*.35+uT*2.4)*(1.+2.*uJorro)*smoothstep(0.,.15,uBalao);
    float dentro=smoothstep(27.8,26.2,r)*smoothstep(-.7,.7,px.y-y)*smoothstep(604.,602.,px.y)*step(.01,uBalao);
    // bolhas sobem do fundo
    vec2 q=vec2(px.x*.16,px.y*.16+uT*1.1);
    float g=fract(sin(dot(floor(q),vec2(41.3,289.1)))*9758.5453),bolha=step(.72,g)*smoothstep(.3,.18,abs(length(fract(q)-.5)-.12*g-.1));
    soma=mix(soma,uBalaoCor*(.4+.8*smoothstep(-14.,18.,d.y)*smoothstep(28.,8.,abs(d.x))+.8*smoothstep(1.6,0.,abs(px.y-y))+.5*bolha)+smoothstep(.5,.85,l)*.4,dentro);
    soma+=uBalaoCor*uBalao*.3*pow(smoothstep(56.,27.,r),2.)*step(27.,r)*(.15+l);
  }
  #endif
  float topo=max(soma.r,max(soma.g,soma.b));
  if(topo>.9)soma*=(.9+(topo-.9)/(1.+(topo-.9)*2.5))/topo;
  return soma;
}`;

export const tinta: Tinta = { uniforms: loja, glsl };
