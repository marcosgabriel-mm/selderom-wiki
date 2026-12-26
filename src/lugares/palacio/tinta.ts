import { noise3 } from '../../landing/scene/glsl';
import type { Texture } from 'three';
import type { Tinta } from '../casas';

/** O que o palácio faz com a própria pintura. Quem escreve é Salao.tsx. */
export const salao = {
  /** a tarde que entra pela porta (S013) */
  uTarde: { value: 0 },
  /** o ouro do trono, com a Deusa na sala */
  uTrono: { value: 0 },
  /** a tinta que toma o céu (0 a 1), o clarão e a coluna de fumaça atrás da serra */
  uVeu: { value: 0 },
  uClarao: { value: 0 },
  uFumo: { value: 0 },
  /** o céu e a cidade, inteiros por trás das colunas (fora.webp) */
  uFora: { value: null as Texture | null },
  /** o salão dos heróis: até onde a luz já correu pelos pedestais, e o sol que nasce no vitral */
  uOuro: { value: 0 },
  uAlvorada: { value: 0 },
};

const glsl = /* glsl */ `
uniform float uTarde,uTrono,uVeu,uClarao,uFumo,uOuro,uAlvorada;
${noise3}
vec2 mover(vec2 uv){return uv;}
vec3 apagar(vec3 a,vec3 marca,vec2 uv){return a;}
const vec3 DOURADO=vec3(1.,.74,.36);
#if PAREDE==1
uniform sampler2D uFora;
/** o lado de fora fica a esta distância, e cada vão mostra o ponto dele para onde o olho aponta */
const float LONGE=8.5;
vec2 olhaFora(vec3 p){
  vec3 o=vec3(cameraPosition.z,cameraPosition.y,-cameraPosition.x),q=vec3(p.z,p.y,-p.x);
  vec3 h=o+(q-o)*((-LONGE-o.z)/min(-.01,q.z-o.z));
  return vec2(768.,655.)+920.*vec2(h.x,-h.y)/LONGE;
}
/** de onde a tinta sai: atrás da serra, à direita do coliseu */
const vec2 FONTE=vec2(985.,490.);
vec3 ceuDepois(vec2 px,float l){
  float alto=clamp((490.-px.y)/320.,0.,1.);
  vec3 c=mix(vec3(.40,.095,.075),vec3(.085,.022,.045),smoothstep(0.,.75,alto));
  // as nuvens do pintor continuam lá, por cima da cor nova
  c+=vec3(.30,.10,.09)*smoothstep(.62,.95,l)*(1.-alto*.5);
  // faixas compridas, deitadas como nuvem de temporal, e mais fechadas no alto
  float n=snoise(vec3(px*vec2(.0022,.014)+vec2(uT*.006,0.),2.))+.45*snoise(vec3(px*vec2(.007,.034)+vec2(uT*.01,0.),6.));
  return c*(1.-.26*smoothstep(.0,.14,n+alto*.5-.3)-.24*smoothstep(.5,.64,n+alto*.4-.2));
}
#endif
vec3 acender(vec3 soma,vec3 a,vec3 marca,vec2 uv,vec3 p){
  vec2 px=vec2(uv.x,1.-uv.y)*vec2(1536.,1024.);
  // a claridade de fora já vem apagada pela hora: aqui ela volta a ser a do pintor
  vec3 cru=a/max(.04,1.-marca.g*(1.-max(uDia,uSol)));
  // a tarde: o sol baixo tinge o que ele toca
  soma*=mix(vec3(1.),vec3(1.08,.86,.6),uTarde*(1.-marca.g*.4));
  #if PAREDE==2
  // e se deita no mármore, do jardim até quem entra
  if(uTarde>.01&&px.y>700.){
    float larga=60.+(px.y-668.)*.72,borda=6.+(px.y-668.)*.03;
    float faixa=smoothstep(larga,larga-borda,abs(px.x-768.))*smoothstep(700.,740.,px.y);
    soma+=a*vec3(1.,.66,.3)*faixa*uTarde*.7;
  }
  #endif
  #if PAREDE==0
  if(uTrono>.001){
    // o ouro responde a quem está perto dele: um brilho que respira, e raios curtos em volta do espaldar
    float d=length((px-vec2(768.,560.))*vec2(1.,.9));
    soma+=a*DOURADO*marca.b*uTrono*(.5+.07*sin(uT*1.3));
    float raio=.5+.5*snoise(vec3(atan(px.y-522.,px.x-768.)*5.,0.,uT*.12));
    soma+=DOURADO*uTrono*(.16*smoothstep(190.,40.,d)+.1*step(.55,raio)*smoothstep(300.,60.,d))*step(px.y,668.);
  }
  #endif
  #if PAREDE==1
  float vao=smoothstep(.2,.55,marca.b),eCeu=0.;
  if(vao>0.){
    px=olhaFora(p);
    vec4 la=texture2D(uFora,vec2((px.x-360.)/816.,1.-(px.y-80.)/590.));
    cru=la.rgb*la.rgb;eCeu=clamp(la.a*2.-1.,0.,1.);
    float claro=max(uDia,uSol),k=dot(la.rgb,vec3(.3,.59,.11));
    soma=mix(soma,cru*claro*1.03+min(k*k,.6)*vec3(.11,.15,.26)*uLua*(1.-claro),vao);
  }
  if(uVeu>.001||uClarao>.001){
    float l=dot(sqrt(cru),vec3(.3,.59,.11));
    float d=length((px-FONTE)*vec2(1.,1.25));
    // como tinta em água: a frente avança em dedos
    float n=snoise(vec3(px*.008,3.))*90.+snoise(vec3(px*.026,uT*.08))*30.;
    float frente=uVeu*1080.-40.-d+n*smoothstep(0.,.2,uVeu);
    float tomou=smoothstep(-6.,6.,frente);
    vec3 novo=ceuDepois(px,l);
    novo=mix(novo,vec3(.02,.008,.014),.75*smoothstep(46.,8.,abs(frente-16.))*(1.-smoothstep(.85,1.,uVeu)));
    vec3 ceu=mix(soma,novo,tomou);
    // a coluna que sobe do lugar da pancada
    if(uFumo>.001){
      float h=(FONTE.y+14.-px.y)/330.,larg=mix(20.,96.,smoothstep(0.,1.,h))+snoise(vec3(px*vec2(.02,.014)+vec2(0.,uT*.25),1.))*(14.+34.*h);
      float copa=length((px-vec2(FONTE.x,FONTE.y-300.*uFumo))*vec2(.62,1.25))-70.*uFumo-snoise(vec3(px*.017,uT*.1))*26.;
      float fumo=max(smoothstep(5.,-5.,abs(px.x-FONTE.x)-larg*uFumo)*step(px.y,FONTE.y+14.)*smoothstep(uFumo+.02,uFumo-.02,h),smoothstep(5.,-5.,copa));
      float vulto=snoise(vec3(px*vec2(.03,.022)+vec2(0.,uT*.12),9.))+.4*snoise(vec3(px*.07+vec2(0.,uT*.2),5.));
      vec3 cf=mix(vec3(.034,.014,.022),vec3(.085,.032,.042),smoothstep(.05,.14,vulto))+vec3(.3,.08,.03)*smoothstep(.34,0.,h)*smoothstep(.2,.32,vulto);
      ceu=mix(ceu,cf,fumo*.94);
    }
    vec3 clarao=vec3(1.,.86,.7)*uClarao*(smoothstep(900.,0.,d)*1.6+.3);
    ceu+=clarao;
    // a cidade perde o sol, e a serra fica de recorte
    vec3 cidade=mix(soma,cru*vec3(.42,.17,.15)+vec3(.018,.005,.007),uVeu*smoothstep(-160.,120.,frente))+cru*clarao*2.;
    soma=mix(soma,mix(cidade,ceu,eCeu),vao);
    // e o salão recebe a cor de fora
    float dentro=1.-max(marca.g,vao);
    soma=mix(soma,soma*vec3(.62,.36,.36)+a*vec3(.12,.028,.026),dentro*uVeu*.86)+a*clarao*dentro*.55;
  }
  #endif
  #if PAREDE==3
  if(uOuro>.001){
    // a luz corre de quem olha até o nicho, e cada pedestal acende o seu sol
    float ordem=1.-clamp((abs(px.x-768.)-60.)/520.,0.,1.);
    float k=smoothstep(ordem*.8,ordem*.8+.2,uOuro);
    soma+=a*DOURADO*marca.b*k*.85;
    soma+=a*vec3(1.,.82,.58)*k*.26*(1.-marca.g);
  }
  if(uAlvorada>.001){
    // o vidro acende de dentro para fora, a partir do sol pintado
    float d=length(px-vec2(768.,372.));
    float nasce=smoothstep(uAlvorada*230.,uAlvorada*230.-60.,d);
    soma=mix(soma,cru*vec3(1.25,1.08,.86)+DOURADO*.5*smoothstep(46.,20.,d),marca.g*nasce);
    // e desce em leque até o nicho
    float leque=smoothstep(26.+(px.y-440.)*.42,18.+(px.y-440.)*.34,abs(px.x-768.))*step(440.,px.y);
    soma+=a*vec3(1.,.84,.58)*leque*uAlvorada*.42;
    // o fundo do nicho recua: quem brilha ali é a estátua
    vec2 g=smoothstep(vec2(6.),vec2(-6.),abs(px-vec2(768.,590.))-vec2(56.,104.));
    soma*=1.-.5*uAlvorada*g.x*g.y*(1.-marca.b);
  }
  #endif
  // o que esta tinta acendeu além da conta vira claridade, sem escorregar para o verde
  float topo=max(soma.r,max(soma.g,soma.b));
  if(topo>.85)soma=mix(soma*(.85+(topo-.85)/(1.+(topo-.85)*3.))/topo,vec3(1.,.95,.84),clamp((topo-1.)*.2,0.,.45));
  return soma;
}`;

export const tinta: Tinta = { uniforms: salao, glsl };
