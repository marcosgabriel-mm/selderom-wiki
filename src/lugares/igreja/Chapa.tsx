import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, MathUtils, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type Mesh } from 'three';
import { noise3 } from '../../landing/scene/glsl';
import { cena, volta } from '../palco/estado';
import { degrausGLSL, luz, luzGLSL } from '../palco/luz';
import { ARTE, noMundo, QUARTO, type Sala } from '../palco/sala';

/** A chapa: aberta é o pedido de quem visita; abre e feixe andam de 0 a 1. Posições de -1 a 1 na tela. */
export const sol = { aberta: false, abre: 0, feixe: 0, lenha: { x: -0.6, y: -0.3, meia: 0.04 }, vao: { x: 0, y: 0, alto: 0 } };

/** O vão do vitral, em pixels da malha de parede-1: o meio, a meia largura, onde o arco começa a fechar, o pé, e o sol pintado no vidro. */
const VAO = { x: 767.5, meia: 161, ombro: 396, topo: 214, pe: 820, sol: 562, z: 2.1 };
const ALTO = VAO.pe - VAO.topo;
const M = VAO.z / ARTE.f; // pixel da malha -> mundo

const vertice = /* glsl */ `
varying vec2 vQ;varying vec3 vP;
void main(){
  // vQ: pixels a partir do sol, y para cima
  vQ=vec2((uv.x-.5)*${(VAO.meia * 2).toFixed(1)},uv.y*${ALTO.toFixed(1)}-${(VAO.pe - VAO.sol).toFixed(1)});
  vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
}`;

/** Doze lâminas em volta do sol. Cada uma passa por cima da seguinte, e juntas abrem um furo de doze lados. */
const fragmento = /* glsl */ `
uniform float uFuro;
varying vec2 vQ;varying vec3 vP;
${noise3}
${luzGLSL}
${degrausGLSL}
void main(){
  // o arco: dois círculos que se cruzam na ponta
  float y=vQ.y-${(VAO.sol - VAO.ombro).toFixed(1)};
  float borda=y>0.?length(vec2(abs(vQ.x)+${(((VAO.ombro - VAO.topo) ** 2 - VAO.meia ** 2) / (2 * VAO.meia)).toFixed(1)},y))-${(((VAO.ombro - VAO.topo) ** 2 + VAO.meia ** 2) / (2 * VAO.meia)).toFixed(1)}:abs(vQ.x)-${VAO.meia.toFixed(1)};
  float px=fwidth(vQ.y)+.001;
  float a=1.-smoothstep(-px,0.,borda);
  if(a<.01)discard;
  // de qual lâmina é este ponto: a primeira cuja beira já ficou para dentro dele
  float s=-1.,antes=0.,ao=0.,qual=0.;vec2 dir=vec2(1.,0.);
  float ult=dot(vQ,vec2(cos(-.5236),sin(-.5236)))-uFuro;
  for(int i=0;i<12;i++){
    float g=float(i)*.5236;vec2 n=vec2(cos(g),sin(g));
    float d=dot(vQ,n)-uFuro;
    if(d>0.&&ult<=0.){s=d;antes=-ult;dir=n;qual=float(i);ao=dot(vQ,vec2(-n.y,n.x));}
    ult=d;
  }
  a*=smoothstep(-.01,px,s);
  if(a<.01)discard;
  // ferro escovado ao longo da lâmina, cada uma um pouco inclinada para o seu lado
  float risco=snoise(vec3(s*.42,ao*.012,qual*7.))*.5+snoise(vec3(vQ*.03,qual))*.5;
  vec3 ferro=vec3(.05,.043,.038)*(1.+risco*.5)*(.62+.76*fract(qual*.618));
  float fio=smoothstep(3.4,1.2,s);
  float sombra=smoothstep(-2.,22.,antes);
  // rebites: dois por lâmina e uma fila no batente
  float reb=min(length(vec2(s-15.,abs(ao)-62.)),length(vec2(s-15.,abs(ao)-150.)));
  reb=min(reb,length(vec2(borda+8.,mod(vQ.y,34.)-17.)));
  float cabeca=1.-smoothstep(3.1-px,3.1,reb);
  float batente=smoothstep(-15.,-14.,borda);
  vec3 n=normalize(vec3(-1.,(dir.y*.34+risco*.1)*(1.-batente),(dir.x*.34)*(1.-batente)));
  vec3 d=normalize(uMaoEm-vP),v=normalize(cameraPosition-vP);
  float k=degraus(alcance(uMaoEm,vP,.62)*(1.+.05*sin(uT*7.3)));
  float brilho=pow(max(dot(n,normalize(d+v)),0.),26.);
  vec3 cor=ferro*(1.+cabeca*1.3+fio*1.5)*mix(.45,1.,sombra)*mix(1.,.62,batente);
  vec3 soma=cor*(uDia*.9+vec3(.5,.6,.85)*uLua*.4+vec3(.34,.29,.26)*(1.-uSol));
  soma+=cor*VELA*k*uMao*(2.6+5.*meia(max(dot(n,d),0.)));
  soma+=VELA*degraus(brilho*k)*uMao*.5*(.6+.4*risco)*sombra;
  // o sol do outro lado vaza pelas emendas, mais forte perto do meio
  float emenda=1.-smoothstep(0.,max(1.5,px*1.4),s);
  float perto=exp(-length(vQ)*.011),pulso=.88+.12*sin(uT*1.3);
  soma+=vec3(1.,.72,.36)*(emenda*(.22+1.5*perto)+exp(-s*.11)*perto*.2+exp(-length(vQ)*.045)*.3)*pulso;
  gl_FragColor=vec4(sqrt(soma)+vec3(.0196,.0196,.0235),a);
}`;

/** O feixe é medido na tela: sai do vidro e acaba nas palavras que ele queima, onde quer que elas estejam. */
const verticeFeixe = /* glsl */ `
uniform vec3 uDe,uAte;uniform float uMeia;uniform vec2 uTela;
varying vec2 vF;varying float vQuina;varying float vForte;
void main(){
  vF=vec2(uv.x,uv.y*2.-1.);
  mat4 pv=projectionMatrix*viewMatrix;
  vec4 a=pv*vec4(uDe,1.),b=pv*vec4(uDe+vec3(0.,0.,uMeia),1.);
  vec2 A=a.xy/a.w*uTela*.5,B=uAte.xy*uTela*.5;
  vec2 dir=normalize(B-A);
  // a ponta tem o tamanho da palavra vista de quem chega: de lado ela é baixa, de cima é larga. E o feixe corre por ela toda
  float larga=uAte.z*uTela.x,boca=length(b.xy/b.w*uTela*.5-A),ponta=larga*mix(1.,.3,abs(dir.x));
  B+=dir*larga*abs(dir.x);
  float meia=mix(boca,ponta,uv.x);
  vQuina=ponta/meia;
  // no celular o feixe desce por cima do próprio vidro: mais fraco, para o desenho não estourar
  vForte=mix(.12,1.,abs(dir.x));
  gl_Position=vec4((mix(A,B,uv.x)+vec2(-dir.y,dir.x)*vF.y*meia)/(uTela*.5),0.,1.);
}`;
const fragFeixe = /* glsl */ `
uniform float uFeixe,uT;
varying vec2 vF;varying float vQuina;varying float vForte;
${noise3}
void main(){
  float s=abs(vF.y);
  // raios: faixas de luz que se apertam juntas até a ponta
  float raios=.62+.38*smoothstep(-.1,.45,snoise(vec3(vF.y*3.4,uT*.05,2.)));
  float corpo=smoothstep(1.,.55,s)*.6+smoothstep(.5,.3,s)*.4;
  float po=pow(max(0.,snoise(vec3(vF.x*26.-uT*.16,vF.y*9.*(1.2-vF.x),uT*.12))),5.)*.5;
  float chega=smoothstep(vF.x,vF.x+.12,uFeixe*1.12);
  float longo=smoothstep(.04,.42,vF.x)*mix(.3,.62,vQuina*vQuina)*smoothstep(1.,.82,vF.x);
  gl_FragColor=vec4(vec3(1.,.8,.5)*corpo*(raios+po)*longo*chega*vForte,1.);
}`;

/** onde fica o sol do vitral, no mundo (o vitral é a parede da direita) */
const emParede = (x: number, y: number, z: number, arte: Sala['arte']) => noMundo(x, y, z, new Vector3(), arte).applyAxisAngle(new Vector3(0, 1, 0), -QUARTO);
const suave = (t: number) => t * t * (3 - 2 * t);

/** A chapa que cobre o filtro de vidro, na última cena. Fecha sozinha quando a sala vira para o vitral, e quem visita abre. */
export function Chapa({ sala }: { sala: Sala }) {
  const chapa = useRef<Mesh>(null);
  const feixe = useRef<Mesh>(null);
  const { geo, m, faixa, mFeixe, meio } = useMemo(() => {
    luz.uSolEm.value.copy(emParede(VAO.x, VAO.sol, VAO.z, sala.arte));
    return {
      geo: new PlaneGeometry(VAO.meia * 2 * M, ALTO * M),
      m: new ShaderMaterial({ vertexShader: vertice, fragmentShader: fragmento, uniforms: { ...luz, uFuro: { value: 0 } }, transparent: true, depthWrite: false }),
      faixa: new PlaneGeometry(1, 1, 24, 1),
      mFeixe: new ShaderMaterial({
        vertexShader: verticeFeixe,
        fragmentShader: fragFeixe,
        uniforms: { uT: luz.uT, uTela: luz.uTela, uDe: luz.uSolEm, uAte: { value: new Vector3() }, uMeia: { value: 110 * M }, uFeixe: { value: 0 } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
      meio: emParede(VAO.x, (VAO.pe + VAO.topo) / 2, VAO.z, sala.arte),
    };
  }, [sala]);
  const aux = useMemo(() => ({ a: new Vector3(), b: new Vector2() }), []);

  useFrame(({ camera }, dt) => {
    const s = sol;
    const c = cena.agora;
    const vai = cena.reduzido ? 1 : Math.min(dt, 0.05);
    s.abre = Math.max(0, Math.min(1, s.abre + (s.aberta ? vai / 2 : -vai / 1.5)));
    s.feixe = Math.max(0, Math.min(1, s.feixe + (s.aberta && s.abre > 0.4 ? vai / 1.1 : -vai / 0.35)));
    // longe desta cena o vitral está sempre descoberto
    const fecha = suave(Math.max(0, (c.tampa - 0.5) * 2)) * (1 - suave(s.abre));
    m.uniforms.uFuro.value = 440 * (1 - fecha);
    luz.uSol.value = c.tampa * suave(s.abre);
    // virou de costas para o vitral: o feixe ficou para trás
    const defronte = 1 - MathUtils.smoothstep(Math.abs(volta(cena.olhar - c.vira)), 0.15, 0.5);
    mFeixe.uniforms.uFeixe.value = suave(s.feixe) * Math.max(0, c.tampa * 2 - 1) * defronte;
    mFeixe.uniforms.uAte.value.set(s.lenha.x, s.lenha.y, s.lenha.meia);
    chapa.current!.visible = fecha > 0.003 || cena.aquecendo;
    feixe.current!.visible = mFeixe.uniforms.uFeixe.value > 0.003 || cena.aquecendo;
    // onde o vão aparece na tela: a página usa para o clique
    if (c.tampa > 0.9) {
      aux.a.copy(meio).project(camera);
      s.vao.x = aux.a.x;
      s.vao.y = aux.a.y;
      aux.a.copy(meio).setY(meio.y + (ALTO * M) / 2).project(camera);
      s.vao.alto = aux.a.y - s.vao.y;
    }
  });
  return (
    <>
      {/* sem descarte por quadro: no aquecimento a câmera olha para outra parede, e o shader só compilaria na chegada (100 ms parado) */}
      <mesh ref={chapa} geometry={geo} material={m} position={meio} rotation-y={-QUARTO} frustumCulled={false} renderOrder={1} />
      <mesh ref={feixe} geometry={faixa} material={mFeixe} frustumCulled={false} renderOrder={10} />
    </>
  );
}
