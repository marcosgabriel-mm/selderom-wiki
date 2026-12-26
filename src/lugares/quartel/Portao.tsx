import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BackSide, DoubleSide, MathUtils, PlaneGeometry, ShaderMaterial, SphereGeometry, TextureLoader, Vector3, type Mesh } from 'three';
import { sound } from '../../lib/audio';
import { noise3 } from '../../landing/scene/glsl';
import { cena, volta } from '../palco/estado';
import { degrausGLSL, luz, luzGLSL } from '../palco/luz';
import { ARTE, noMundo, QUARTO, type Sala } from '../palco/sala';
import { CHAO_DELA, descer, ERGUIDA, grade, PINTADA, PLANO, VAO } from './grade';
import { ceuGLSL, patio } from './tinta';

const FOGO = new Vector3(1, 0.42, 0.14);
/** grade.webp, em px da pintura */
const [LARGA, ALTA] = [315, 477];
const suave = (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b);

const vertice = /* glsl */ `varying vec2 vUv;varying vec3 vP;varying vec3 vL;
void main(){vUv=uv;vec4 l=vec4(position,1.);vL=(modelMatrix*l).xyz;vP=vL;gl_Position=projectionMatrix*viewMatrix*modelMatrix*l;}`;
const fragGrade = /* glsl */ `
uniform sampler2D uTex;uniform float uLuar,uTarde,uNoite;
varying vec2 vUv;varying vec3 vP;varying vec3 vL;
${luzGLSL}
${degrausGLSL}
void main(){
  vec2 q=vec2(${VAO.x}.-vL.x*${(920 / PLANO).toFixed(2)},585.-vL.y*${(920 / PLANO).toFixed(2)});
  float x=abs(q.x-${VAO.x}.),teto=${VAO.arco}.-${VAO.alto}.*sqrt(max(0.,1.-x*x/${VAO.meia ** 2}.));
  if(x>${VAO.meia}.||q.y<teto||q.y>${CHAO_DELA + 5}.)discard;
  vec4 t=texture2D(uTex,vUv);
  if(t.a<.02)discard;
  vec3 c=t.rgb*t.rgb;
  vec3 s=c*(uDia*mix(1.,.75,uTarde)+vec3(.3,.2,.2)*uTarde*(1.-uDia)+.07*uNoite);
  s+=(c*1.6+.004)*VELA*degraus(alcance(uMaoEm,vP,.5))*uMao*1.9;
  // de noite a lua vem por trás: só a beira do ferro acende
  float beira=t.a*smoothstep(.02,.4,1.-texture2D(uTex,vUv+vec2(.004,-.004)).a);
  s+=vec3(.75,.55,.47)*beira*uLuar*.5;
  // debaixo do arco é mais escuro
  s*=mix(.45,1.,smoothstep(0.,46.,q.y-teto));
  gl_FragColor=vec4(sqrt(s)+vec3(.0196,.0196,.0235),t.a);
}`;
/** acima da pintura não há pintura: para quem está no chão, o céu continua */
const fragCeu = /* glsl */ `
varying vec3 vP;
${luzGLSL}
${noise3}
${ceuGLSL}
void main(){vec3 c=ceuDaNoite(normalize(vP-cameraPosition));gl_FragColor=vec4(mix(vec3(.2,.105,.11)*uTarde,c,uNoite)+vec3(.0196,.0196,.0235),1.);}`;

/** O pátio andando: a tarde que cai, a pancada, a grade com o peso dela e a lua que sobe junto. */
export function Portao({ base, paredes }: { base: string; paredes: Sala[] }) {
  const tex = useLoader(TextureLoader, `${base}/grade.webp`);
  const ferro = useRef<Mesh>(null);
  const alto = useRef<Mesh>(null);
  const p = useMemo(() => new Vector3(), []);
  const brasa = useMemo(() => noMundo(768, 740, 2.02, new Vector3(), paredes[0].arte), [paredes]);
  const { geo, mat, domo, mDomo } = useMemo(() => {
    tex.anisotropy = 4;
    const f = PLANO / ARTE.f;
    return {
      // a origem é a ponta dos dentes
      geo: new PlaneGeometry(LARGA * f, ALTA * f).translate(0, (ALTA / 2 - 3) * f, 0),
      mat: new ShaderMaterial({ vertexShader: vertice, fragmentShader: fragGrade, uniforms: { ...luz, ...patio, uTex: { value: tex } }, transparent: true, side: DoubleSide }),
      domo: new SphereGeometry(10.5, 24, 16),
      mDomo: new ShaderMaterial({ vertexShader: vertice, fragmentShader: fragCeu, uniforms: { ...luz, ...patio }, side: BackSide, depthWrite: false }),
    };
  }, [tex]);
  useEffect(() => () => descer(), []);
  const antes = useRef({ marca: 0, tremor: 0 }).current;

  useFrame(({ camera, size }, dt0) => {
    const dt = Math.min(dt0, 0.05);
    const c = cena.agora;
    const t = luz.uT.value;

    patio.uTarde.value = c.tarde;
    patio.uMarca.value = c.marca;
    patio.uBrasa.value = c.brasa;
    // a pancada: só quando se chega à cena descendo por ela
    if (antes.marca < 0.5 && c.marca >= 0.5 && c.pancada > 0.4 && !cena.reduzido) {
      patio.uOnda.value = 0;
      sound.pancada();
    }
    antes.marca = c.marca;
    if (patio.uOnda.value < 1) patio.uOnda.value = Math.min(1, patio.uOnda.value + dt / 1.5);
    const clarao = patio.uOnda.value < 1 ? Math.pow(1 - patio.uOnda.value, 5) * 5 : 0;
    luz.uBrilhoEm.value.copy(brasa);
    luz.uBrilhoCor.value.copy(FOGO);
    luz.uBrilho.value = c.brilho * (0.82 + 0.1 * Math.sin(t * 6.3) + 0.08 * Math.sin(t * 9.7 + 1)) + clarao;

    // a grade: chega a última cena, ela cai; a mão ergue, e a catraca segura
    if (c.grade > 0.62) {
      if (!grade.caiu) {
        if (cena.reduzido) [grade.y, grade.caiu] = [CHAO_DELA, true];
        else {
          grade.vel += 1500 * dt;
          grade.y += grade.vel * dt;
          if (grade.y >= CHAO_DELA) {
            grade.y = CHAO_DELA;
            if (grade.vel > 260) {
              sound.gradeCai(grade.vel > 500 ? 1 : 0.4);
              antes.tremor = grade.vel > 500 ? 1 : 0.3;
              grade.vel *= -0.2;
            } else [grade.vel, grade.caiu] = [0, true];
          }
        }
      } else {
        const quer = CHAO_DELA + (ERGUIDA - CHAO_DELA) * (grade.aberta ? 1 : grade.alvo);
        // pesada: chega depois da mão
        grade.y += (quer - grade.y) * (cena.reduzido ? 1 : 1 - Math.exp(-dt * (grade.aberta ? 2.4 : 9)));
      }
    } else if (c.grade < 0.4) {
      if (grade.caiu || grade.dente) descer();
      grade.vel = 0;
      grade.y += (PINTADA - grade.y) * (cena.reduzido ? 1 : 1 - Math.exp(-dt * 4));
    }
    antes.tremor *= Math.exp(-dt * 7);
    if (antes.tremor > 0.01) camera.position.y += Math.sin(t * 70) * 0.006 * antes.tremor;
    const subiu = MathUtils.clamp((CHAO_DELA - grade.y) / (CHAO_DELA - ERGUIDA), 0, 1) * suave(0.4, 0.7, c.grade);
    grade.noite = MathUtils.clamp(grade.noite + (grade.aberta ? (cena.reduzido ? 1 : dt / 5) : cena.reduzido ? -1 : -dt / 1.2), 0, 1);
    const f = PLANO / ARTE.f;
    ferro.current!.position.set(0, (585 - grade.y) * f, PLANO - 0.02);

    // a lua sobe com a grade, por trás do templo, e a claridade dela chega ao pátio. Em pé ela para mais baixo: em cima fica o nome da parede
    const emPe = size.width < size.height * 0.9;
    patio.uGrade.value = grade.y;
    patio.uNoite.value = c.noite;
    patio.uLuaY.value = MathUtils.lerp(0.09, emPe ? 0.272 : 0.322, suave(0, 1, subiu));
    patio.uLuar.value = c.noite * suave(0.4, 0.8, c.grade) * (0.16 + 0.84 * suave(0.15, 0.95, subiu));
    patio.uCoroa.value = suave(0.25, 1, grade.noite);
    patio.uFogo.value = c.noite * (0.35 + 0.65 * suave(0.3, 1, subiu)) * suave(0.2, 0.6, c.grade + c.fogo);

    mat.visible = cena.aquecendo || Math.abs(volta(cena.olhar - 2 * QUARTO)) < 1.5;
    alto.current!.visible = cena.aquecendo || c.noite > 0.02;

    if (grade.no) {
      const longe = c.grade < 0.9 || !grade.caiu || grade.aberta || Math.abs(volta(cena.olhar - c.vira)) > 0.7;
      const emTela = (x: number, y: number) => {
        p.set(-((x - VAO.x) * f), (585 - y) * f, PLANO).project(camera);
        return [((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height];
      };
      const [x0, y0] = emTela(VAO.x - VAO.meia, VAO.arco - VAO.alto);
      const [x1, y1] = emTela(VAO.x + VAO.meia, CHAO_DELA);
      grade.alto = y1 - y0;
      grade.no.style.transform = `translate(${x0.toFixed(1)}px,${y0.toFixed(1)}px) scale(${((x1 - x0) / 100).toFixed(4)},${((y1 - y0) / 100).toFixed(4)})`;
      grade.no.style.visibility = longe ? 'hidden' : 'visible';
    }
  });
  return (
    <>
      <mesh ref={alto} geometry={domo} material={mDomo} frustumCulled={false} renderOrder={-2} />
      <mesh ref={ferro} geometry={geo} material={mat} rotation-y={Math.PI} frustumCulled={false} renderOrder={2} />
    </>
  );
}
