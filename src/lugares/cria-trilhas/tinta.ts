import { Vector4 } from 'three';
import type { Tinta } from '../casas';
import { LEAO, MORCEGO, por } from './astros';
import { RODA, RUNAS } from './leme';

/** o céu do fim: o leão no alto e o morcego embaixo dele, na direção em que se olha pela janela */
const RISCOS = [...por(LEAO, -0.045, 0.27, 0.27), ...por(MORCEGO, 0.13, 0.14, 0.12)].map((r) => new Vector4(...r));

/** O que o navio faz com a própria pintura. Quem escreve é Maquina.tsx. */
export const navio = {
  uGiro: { value: 0 },
  uRunas: { value: Array.from({ length: RUNAS }, () => 0) },
  uRunasBase: { value: 0 },
  uTeto: { value: 0 },
  uTubo: { value: 0 },
  uCorpo: { value: 0 },
  uVento: { value: 0 },
  uEscuro: { value: 0 },
  uSobe: { value: 0 },
  uTomba: { value: 0 },
  uRiscos: { value: RISCOS },
};

/** Nuvem é uma fila de bolas, desenhada em dois tamanhos, com a luz em degraus. Atrás do vidro ela está no infinito: chegar perto da janela mostra mais céu. */
const ceu = /* glsl */ `
uniform float uVento,uEscuro,uSobe,uTomba;uniform vec4 uRiscos[${RISCOS.length}];
float sorte(float n){return fract(sin(n*91.345)*47453.5453);}
float mancha(vec2 p){
  vec2 i=floor(p),f=p-i;f*=f*(3.-2.*f);float n=i.x+i.y*57.;
  return mix(mix(sorte(n),sorte(n+1.),f.x),mix(sorte(n+57.),sorte(n+58.),f.x),f.y)-.5;
}
float bolas(vec2 p,float s){
  float c=floor(p.x),m=9.;
  for(int i=-1;i<=1;i++){float k=c+float(i);
    m=min(m,length(p-vec2(k+.5+(sorte(k+s)-.5)*.5,sorte(k*1.7+s)*.75-.7))-(.36+.4*sorte(k*2.3+s)));}
  return m;
}
float monte(vec2 p,float s){return min(min(bolas(p,s),bolas(vec2(p.x*2.3+7.,p.y*2.3-.3),s+9.)/2.3),p.y+.5);}
void camada(inout vec3 c,vec2 q,float alto,float escala,float vel,float s,vec3 claro,vec3 sombra){
  vec2 p=vec2(q.x*escala+uVento*vel+s*3.1,(q.y-alto)*escala);
  float w=escala*.0016;
  // a mão que pinta treme: sem isto a borda é um compasso
  p+=vec2(mancha(p*3.1+s),mancha(p*3.1+s+40.))*.2+vec2(mancha(p*8.+s),mancha(p*8.+s+70.))*.07;
  float d=monte(p,s);
  if(d>w)return;
  float l=monte(p+vec2(-.17,.2),s)+mancha(p*5.+s)*.12;
  vec3 n=mix(sombra,claro,.4*smoothstep(-.36,-.3,l)+.35*smoothstep(-.17,-.1,l)+.25*smoothstep(-.02,.05,l));
  n=mix(n,sombra*.94,smoothstep(-.2,-2.4,p.y)*.6);
  // por dentro da nuvem passam fiapos
  n=mix(n,claro,smoothstep(-.5,-1.6,p.y)*max(0.,mancha(p*vec2(1.1,3.2)+s)+mancha(p*vec2(2.7,7.))*.5)*.75);
  n*=mix(.86,1.,smoothstep(0.,-.05,d));
  c=mix(c,n,smoothstep(w,-w,d));
}
vec3 paisagem(vec2 q,float lado){
  float s=sin(uTomba*lado),k=cos(uTomba*lado);q=vec2(k*q.x-s*q.y,s*q.x+k*q.y);
  vec3 c=mix(mix(vec3(.84,.82,.84),vec3(.4,.5,.68),smoothstep(-.02,.24,q.y)),mix(vec3(.19,.21,.31),vec3(.035,.045,.085),smoothstep(0.,.4,q.y)),uEscuro);
  // subir: as nuvens vêm por cima, fecham o vidro e ficam para baixo
  float alto=uSobe<.42?smoothstep(0.,.42,uSobe)*.75:mix(.75,-.045,smoothstep(.42,.92,uSobe));
  float limpo=smoothstep(.62,.95,uSobe);
  if(uEscuro>.02){
    vec2 g=q*54.,o=floor(g);float h=sorte(o.x*7.13+o.y*131.7);
    float brilho=smoothstep(.16,.04,length(fract(g)-.5-(vec2(sorte(h*31.),sorte(h*57.))-.5)*.6))*step(.72,h);
    c+=brilho*(.35+.65*sorte(h*97.))*(.8+.2*sin(uT*(1.+h*3.)+h*40.))*uEscuro*vec3(.95,.92,.84);
    // a lua, com os anéis do papel
    float r=length(q-vec2(.2,.36));
    c=mix(c,vec3(.93,.9,.82),smoothstep(.041,.039,r)*uEscuro);
    c+=vec3(.5,.52,.58)*uEscuro*(.16*smoothstep(.075,.073,r)+.1*smoothstep(.12,.118,r));
  }
  if(limpo>.01){
    // lá em cima estão os dois desenhos do doutor
    float risco=9.,estrela=9.;
    for(int i=0;i<${RISCOS.length};i++){
      vec4 t=uRiscos[i];vec2 a=q-t.xy,b=t.zw-t.xy;float u=clamp(dot(a,b)/dot(b,b),0.,1.);
      // o risco não encosta na estrela
      risco=min(risco,length(a-b*u)+.02*smoothstep(.16,.0,min(u,1.-u)));
      estrela=min(estrela,min(length(a),length(q-t.zw)));
    }
    c+=limpo*(vec3(1.,.86,.6)*.5*smoothstep(.0022,.0008,risco)+vec3(1.,.95,.85)*(smoothstep(.0052,.0022,estrela)+.3*smoothstep(.016,.0,estrela)));
  }
  vec3 cl=mix(vec3(.98,.94,.9),vec3(.42,.45,.56),uEscuro),so=mix(vec3(.6,.62,.73),vec3(.1,.12,.19),uEscuro);
  // depois de passar por elas, o mar de nuvens tem a lua por cima
  cl=mix(cl,vec3(.74,.76,.84),limpo*.6);
  camada(c,q,alto*.7+.062,14.,.5*lado,3.,mix(cl,so,.42),mix(so,cl,.22));
  camada(c,q,alto*.85+.022,8.,.8*lado,11.,mix(cl,so,.18),so);
  camada(c,q,alto-.045,5.,1.3*lado,23.,cl,so*.94);
  return c;
}`;

const glsl = /* glsl */ `
uniform float uGiro,uRunas[${RUNAS}],uRunasBase,uTeto,uTubo,uCorpo;
const vec2 RODA=vec2(${RODA.x.toFixed(1)},${RODA.y.toFixed(1)});
const vec3 AMBAR=vec3(1.,.7,.3);
vec2 emPx(vec2 uv){return vec2(uv.x,1.-uv.y)*vec2(1536.,1024.);}
vec2 rodar(vec2 p,float a){float s=sin(a),c=cos(a);return vec2(c*p.x+s*p.y,c*p.y-s*p.x);}
${ceu}
vec2 mover(vec2 uv){
  #if PAREDE==3
  // a placa das runas gira para um lado, a engrenagem do meio gira para o outro, mais depressa
  vec2 p=emPx(uv)-RODA;float r=length(p);
  if(r>${RODA.r.toFixed(1)})return uv;
  p=(r<43.?rodar(p,-uGiro*2.):rodar(p,uGiro))+RODA;
  return vec2(p.x/1536.,1.-p.y/1024.);
  #else
  return uv;
  #endif
}
/** runa e vidro da maca só têm a luz que o navio lhes der */
vec3 apagar(vec3 a,vec3 marca,vec2 uv){return a*(1.-marca.b*(emPx(uv).y<300.?.5:.86));}

#if PAREDE==1
/** alguém deitado de costas, debaixo do lençol, visto pelo vidro embaçado: a altura do contorno a cada ponto */
float lencol(float x){
  const vec2 P[11]=vec2[11](vec2(676.,9.),vec2(688.,13.),vec2(708.,23.),vec2(728.,26.),vec2(752.,20.),vec2(778.,20.),vec2(806.,17.),vec2(832.,20.),vec2(862.,12.),vec2(882.,21.),vec2(892.,19.));
  float h=9.;
  for(int i=0;i<10;i++)h=mix(h,P[i+1].y,smoothstep(P[i].x,P[i+1].x,x));
  return h+.8*sin(uT*1.15)*smoothstep(40.,0.,abs(x-728.))-30.*smoothstep(888.,900.,x);
}
float corpo(vec2 p){
  float deitado=max(658.-lencol(p.x)-p.y,674.-p.x);
  float rosto=length((p-vec2(669.,639.))*vec2(1.,1.08))-12.;
  // o nariz e o queixo, virados para cima
  rosto=min(rosto,length((p-vec2(673.,627.))*vec2(.9,1.))-3.);
  float travesseiro=max(length((p-vec2(665.,656.))*vec2(.36,1.))-8.,p.y-660.);
  return min(min(deitado,rosto),travesseiro);
}
#endif

vec3 acender(vec3 soma,vec3 a,vec3 marca,vec2 uv,vec3 p){
  vec2 px=emPx(uv);
  if(px.y<300.)return soma+marca.b*AMBAR*uTeto*1.15;
  #if PAREDE==0||PAREDE==2
  if(marca.g>.01&&px.y<${'690.'}&&(PAREDE==2||px.y<660.)){
    vec3 d=p-cameraPosition;
    float lado=PAREDE==0?1.:-1.;
    vec3 v=paisagem(vec2(d.x*lado,d.y)/(-d.z*lado),lado);
    soma=mix(soma,v*v,marca.g);
  }
  #elif PAREDE==1
  if(marca.b>.01){
    vec3 vidro=a/(1.-.86*marca.b)*vec3(.78,.98,1.12)*(.05+.45*uDia+uTubo*(1.2+.14*sin(uT*1.15)));
    // a luz do fundo do tubo some atrás de quem está deitado
    vidro*=mix(vec3(1.),vec3(.1,.15,.2),uCorpo*.88*smoothstep(2.6,-3.4,corpo(px))*smoothstep(664.,656.,px.y));
    soma=mix(soma,vidro,marca.b);
  }
  #elif PAREDE==3
  vec2 q=px-RODA;float r=length(q);
  if(r<128.&&r>70.){
    float n=atan(q.x,-q.y)/${((Math.PI * 2) / RUNAS).toFixed(6)},i=floor(n+.5);
    float acesa=max(uRunasBase,uRunas[int(mod(i,${RUNAS}.))]);
    vec2 h=vec2((n-i)*${((Math.PI * 2) / RUNAS).toFixed(6)}*100.,r-100.);
    soma+=AMBAR*acesa*(marca.b*1.7+.2*exp(-dot(h,h)/330.));
  }
  #endif
  return soma;
}`;

export const tinta: Tinta = { uniforms: navio, glsl };
