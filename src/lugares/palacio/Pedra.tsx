import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide, MathUtils, PlaneGeometry, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2, Vector3, type Group, type Mesh, type Points, type Texture } from 'three';
import { noise3 } from '../../landing/scene/glsl';
import { sound } from '../../lib/audio';
import { cena, volta } from '../palco/estado';
import { degrausGLSL, luz, luzGLSL } from '../palco/luz';
import { ARTE, QUARTO, type Sala } from '../palco/sala';
import { AQUI, BLOCO, heroi, LA, textura } from './heroi';

const suave = (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b);
const LADO = 3;
const LASCAS = 120;

const vertice = /* glsl */ `varying vec2 vUv;varying vec3 vP;
void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
const fragmento = /* glsl */ `
uniform sampler2D uMapa,uFig;
/** a pedra que ainda há (0: só a estátua), o resto que cai no fim, o tamanho dela no bloco e a luz do vitral */
uniform float uPedra,uCai,uTem,uAcesa,uSorte;uniform vec2 uCabe;
varying vec2 vUv;varying vec3 vP;
${noise3}
${luzGLSL}
${degrausGLSL}
void main(){
  vec2 q=vUv;
  float n=snoise(vec3(q*vec2(7.,10.),uSorte)),fino=snoise(vec3(q*vec2(30.,42.),uSorte+5.));
  float beira=max(abs(q.x-.5)-.482+.016*n+.005*fino,abs(q.y-.49)-.484+.012*n+.005*fino);
  float m=texture2D(uMapa,q).r+n*.11+fino*.08-uCai*(1.5-q.y*.4);
  float tem=uPedra*smoothstep(.004,-.004,beira)*smoothstep(.47,.53,m);
  vec3 c=vec3(0.);
  if(tem>.001){
    // duas faces e o topo: a quina tem linha de nanquim, como no resto do salão
    float quina=.63+.012*n,topo=.945-.05*abs(q.x-quina);
    vec3 pedra=vec3(.78,.715,.665);
    float veio=abs(snoise(vec3(q*vec2(1.7,2.3)+vec2(n*.12,0.),uSorte+9.)));
    pedra*=mix(.62,1.,smoothstep(0.,.05,veio))*(.93+.09*fino)*(1.-.12*step(.52,snoise(vec3(q*vec2(16.,11.),uSorte+2.))));
    pedra*=q.y>topo?1.16:(q.x<quina?1.:.6);
    float risco=min(abs(q.x-quina)*step(q.y,topo)+step(topo,q.y),abs(q.y-topo));
    pedra*=mix(.4,1.,smoothstep(.001,.007,risco));
    pedra*=mix(.16,1.,smoothstep(-.002,-.014,beira));
    // onde o cinzel passou a pedra está fresca: mais clara, em facetas, e com a borda riscada
    float fresca=smoothstep(.86,.6,m);
    pedra=mix(pedra,vec3(.95,.9,.83)*(.72+.3*step(0.,fino)),fresca*.85);
    pedra*=mix(.2,1.,smoothstep(.53,.6,m));
    c=pedra;
  }
  vec2 f=vec2((q.x-.5)/uCabe.x+.5,(q.y-.012)/uCabe.y);
  vec4 fig=f.x>0.&&f.x<1.&&f.y>0.&&f.y<1.?texture2D(uFig,f):vec4(0.);
  // a pedra que sobra faz sombra em quem está saindo dela
  float sombra=uPedra*smoothstep(.35,.7,texture2D(uMapa,q+vec2(-.025,.03)).r-uCai);
  vec3 est=fig.rgb*(1.-.55*sombra);
  float a=tem+fig.a*uTem*(1.-tem);
  if(a<.01)discard;
  c=(c*tem+est*fig.a*uTem*(1.-tem))/a;
  c*=c;
  // como as outras estátuas: mais clara em cima, e a luz da mão em degraus
  vec3 s=c*(uDia*1.3+uLua*.2+vec3(1.,.84,.62)*uLampioes*.55*(1.-.55*uDia))*mix(.72,1.,smoothstep(0.,.8,q.y));
  s+=(c*1.35+.002)*VELA*degraus(alcance(uMaoEm,vP,.5))*uMao*1.5;
  s+=c*uBrilhoCor*degraus(alcance(uBrilhoEm,vP,.95))*uBrilho*1.4;
  s+=c*vec3(1.,.87,.66)*uAcesa*mix(.55,1.15,smoothstep(0.,1.,q.y));
  gl_FragColor=vec4(sqrt(s)+vec3(.0196,.0196,.0235)*tem,a);
}`;
const fragSombra = /* glsl */ `varying vec2 vUv;varying vec3 vP;uniform float uForca;
void main(){float d=length(vUv-.5)*2.;gl_FragColor=vec4(.02,.014,.01,uForca*smoothstep(1.,.2,d));}`;
const vertLasca = /* glsl */ `attribute vec2 aDado;uniform vec2 uTela;varying float vA;varying float vG;
void main(){vA=aDado.x;vG=aDado.y;vec4 v=viewMatrix*modelMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=uTela.y*(.004+.012*fract(aDado.y*7.3))/max(.4,-v.z);}`;
const fragLasca = /* glsl */ `varying float vA;varying float vG;
void main(){vec2 p=gl_PointCoord-.5;float g=vG*6.28;p=mat2(cos(g),-sin(g),sin(g),cos(g))*p;if(abs(p.x)*1.5+abs(p.y)>.42)discard;gl_FragColor=vec4(vec3(.78,.7,.62)*(p.x>0.?1.:.62),smoothstep(0.,.3,vA));}`;

const pes = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
const plano = new PlaneGeometry(1, 1);

/** as estátuas chegam quando alguém as pede: são dez, e quase todo mundo vê uma */
const prontas = new Map<string, Texture>();
function vestir(mat: ShaderMaterial, base: string, id: string) {
  const por = (t: Texture) => {
    if (mat.userData.quer !== id) return;
    const { width: w, height: h } = t.image as { width: number; height: number };
    const alto = Math.min(0.95 * BLOCO.a, (0.93 * BLOCO.l * h) / w);
    mat.uniforms.uFig.value = t;
    mat.uniforms.uCabe.value.set((alto * w) / h / BLOCO.l, alto / BLOCO.a);
    mat.uniforms.uTem.value = 1;
  };
  if (mat.userData.quer === id) return;
  mat.userData.quer = id;
  mat.uniforms.uTem.value = 0;
  mat.uniforms.uSorte.value = id.length * 3.7 + id.charCodeAt(1);
  const feita = prontas.get(id);
  if (feita) por(feita);
  else
    new TextureLoader().load(`${base}/heroi-${id}.webp`, (t) => {
      t.anisotropy = 4;
      if (t.colorSpace === SRGBColorSpace) t.colorSpace = '';
      prontas.set(id, t);
      por(t);
    });
}

/** O bloco de mármore no meio do salão, quem sai de dentro dele e o caminho até o nicho. */
export function Pedra({ base, paredes }: { base: string; paredes: Sala[] }) {
  const grupo = useRef<Group>(null);
  const corpo = useRef<Mesh>(null);
  const antiga = useRef<Mesh>(null);
  const chao = useRef<Mesh>(null);
  const pontos = useRef<Points>(null);
  const laY = ((paredes[LADO].arte.fy - LA.y) / ARTE.f) * LA.z;
  const p = useMemo(() => new Vector3(), []);
  const { bloco, posto, sombra, lasca, geo } = useMemo(() => {
    const fazer = (pedra: number) =>
      new ShaderMaterial({
        vertexShader: vertice, fragmentShader: fragmento, transparent: true, side: DoubleSide,
        uniforms: { ...luz, uMapa: { value: textura }, uFig: { value: null }, uPedra: { value: pedra }, uCai: { value: 0 }, uTem: { value: 0 }, uAcesa: { value: 0 }, uSorte: { value: 0 }, uCabe: { value: new Vector2(1, 1) } },
      });
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(LASCAS * 3), 3));
    geo.setAttribute('aDado', new BufferAttribute(new Float32Array(LASCAS * 2), 2));
    return {
      bloco: fazer(1), posto: fazer(0), geo,
      sombra: new ShaderMaterial({ vertexShader: vertice, fragmentShader: fragSombra, transparent: true, depthWrite: false, uniforms: { uForca: { value: 0.6 } } }),
      lasca: new ShaderMaterial({ vertexShader: vertLasca, fragmentShader: fragLasca, transparent: true, depthWrite: false, uniforms: { uTela: luz.uTela } }),
    };
  }, []);
  useEffect(() => () => [bloco, posto, sombra, lasca, geo].forEach((x) => x.dispose()), [bloco, posto, sombra, lasca, geo]);
  const voo = useRef({ vel: new Float32Array(LASCAS * 3), prox: 0, cai: 0, arrasta: false }).current;

  useFrame(({ camera, size }, dt0) => {
    const dt = Math.min(dt0, 0.05);
    const c = cena.agora;
    const vista = cena.aquecendo || Math.abs(volta(cena.olhar - LADO * QUARTO)) < 1.5;
    grupo.current!.visible = vista;
    vestir(bloco, base, heroi.quem);

    // terminou: o resto da pedra cai, ela atravessa o salão e sobe no pedestal
    voo.cai = heroi.feita ? Math.min(1, voo.cai + (cena.reduzido ? 1 : dt / 1.1)) : 0;
    bloco.uniforms.uCai.value = voo.cai;
    if (voo.cai === 1) heroi.vai = Math.min(1, heroi.vai + (cena.reduzido ? 1 : dt / 3.8));
    if (heroi.vai > 0.02 && !voo.arrasta) {
      voo.arrasta = true;
      sound.pedraVai();
    } else if (!heroi.vai) voo.arrasta = false;
    if (heroi.vai > 0.72) heroi.luz = Math.min(1, heroi.luz + (cena.reduzido ? 1 : dt / 4.2));
    const k = suave(0, 1, heroi.vai);
    // quem visita vai atrás dela
    cena.recuo = -2.1 * k * suave(0.5, 1, c.herois);
    const z = MathUtils.lerp(AQUI.z, LA.z, k);
    const y = MathUtils.lerp(AQUI.y, laY, suave(0.3, 0.78, k));
    const em = c.herois > 0.004 || cena.aquecendo;
    corpo.current!.visible = chao.current!.visible = em;
    // o bloco sobe do chão da cena quando ela chega
    const nasce = suave(0.45, 1, c.herois);
    corpo.current!.position.set(0, y - (1 - nasce) * 0.02, -z);
    corpo.current!.scale.set(BLOCO.l, BLOCO.a * (0.001 + 0.999 * nasce), 1);
    chao.current!.position.set(0, y + 0.004, -z + 0.02);
    sombra.uniforms.uForca.value = 0.62 * nasce;
    bloco.uniforms.uAcesa.value = 0.8 * suave(0.45, 1, heroi.luz) + 0.05 * c.herois;

    // quem já estava no nicho fica até a outra chegar
    const mora = heroi.nicho && !(heroi.feita && c.herois > 0.004) ? heroi.nicho : null;
    if (mora) vestir(posto, base, mora);
    antiga.current!.visible = cena.aquecendo || (!!mora && c.herois < 0.5);
    antiga.current!.position.set(0, laY, -LA.z);

    // as lascas
    const pos = geo.attributes.position as BufferAttribute;
    const dado = geo.attributes.aDado as BufferAttribute;
    const soltar = (x: number, y0: number, z0: number, forca: number) => {
      const i = voo.prox++ % LASCAS;
      pos.setXYZ(i, x, y0, z0);
      dado.setXY(i, 1, Math.random());
      voo.vel.set([(Math.random() - 0.5) * 0.5 * forca, (0.1 + Math.random() * 0.45) * forca, (0.1 + Math.random() * 0.4) * forca], i * 3);
    };
    const { golpe } = heroi;
    if (!cena.reduzido) {
      if (golpe.forca > 0) for (let j = 0; j < 2 + golpe.forca * 6; j++) soltar((golpe.x - 0.5 + (Math.random() - 0.5) * 0.12) * BLOCO.l, y + (golpe.y + (Math.random() - 0.5) * 0.1) * BLOCO.a, -z + 0.03, 1);
      if (voo.cai > 0 && voo.cai < 0.8) for (let j = 0; j < 3; j++) soltar((Math.random() - 0.5) * BLOCO.l, y + Math.random() * BLOCO.a, -z + 0.03, 0.8);
    }
    golpe.forca = 0;
    let vivas = false;
    for (let i = 0; i < LASCAS; i++) {
      const vida = dado.getX(i);
      if (vida <= 0) continue;
      vivas = true;
      voo.vel[i * 3 + 1] -= 1.9 * dt;
      let ny = pos.getY(i) + voo.vel[i * 3 + 1] * dt;
      if (ny < AQUI.y + 0.006) {
        ny = AQUI.y + 0.006;
        voo.vel[i * 3 + 1] *= -0.3;
        voo.vel[i * 3] *= 0.5;
        voo.vel[i * 3 + 2] *= 0.5;
      }
      pos.setXYZ(i, pos.getX(i) + voo.vel[i * 3] * dt, ny, pos.getZ(i) + voo.vel[i * 3 + 2] * dt);
      dado.setX(i, vida - dt / 1.7);
    }
    pos.needsUpdate = dado.needsUpdate = vivas || cena.aquecendo;
    pontos.current!.visible = vivas || cena.aquecendo;

    if (heroi.no) {
      const longe = c.herois < 0.9 || heroi.feita || Math.abs(volta(cena.olhar - c.vira)) > 0.7;
      const emTela = (x: number, y0: number) => {
        p.set(x, y0, -AQUI.z).applyAxisAngle(camera.up, -LADO * QUARTO).project(camera);
        return [((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height];
      };
      const [x0, y0] = emTela(-BLOCO.l / 2, AQUI.y + BLOCO.a);
      const [x1, y1] = emTela(BLOCO.l / 2, AQUI.y);
      Object.assign(heroi.tela, { x: x0, y: y0, l: x1 - x0, a: y1 - y0 });
      heroi.no.style.transform = `translate(${x0.toFixed(1)}px,${y0.toFixed(1)}px) scale(${((x1 - x0) / 100).toFixed(4)},${((y1 - y0) / 100).toFixed(4)})`;
      heroi.no.style.visibility = longe ? 'hidden' : 'visible';
    }
  });
  return (
    <group ref={grupo} rotation-y={-LADO * QUARTO}>
      <mesh ref={antiga} geometry={pes} material={posto} scale={[BLOCO.l, BLOCO.a, 1]} frustumCulled={false} renderOrder={3} />
      <mesh ref={chao} geometry={plano} material={sombra} rotation-x={-Math.PI / 2} scale={[BLOCO.l * 1.25, 0.34, 1]} frustumCulled={false} renderOrder={3} />
      <mesh ref={corpo} geometry={pes} material={bloco} frustumCulled={false} renderOrder={4} />
      <points ref={pontos} geometry={geo} material={lasca} frustumCulled={false} renderOrder={5} />
    </group>
  );
}
