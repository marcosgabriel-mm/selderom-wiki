import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, MathUtils, PlaneGeometry, ShaderMaterial, TextureLoader, Vector3, type Group, type Mesh, type Texture } from 'three';
import { sound } from '../../lib/audio';
import { cena } from '../palco/estado';
import { degrausGLSL, luz, luzGLSL } from '../palco/luz';
import { pocao } from './pocao';

const NO_CHAO = -0.36;
/** quem bebeu vê a sala daqui: a um palmo do chão, atrás de si mesmo */
export const DESCE = 0.285;
const ADIANTE = 0.21;
const ALTO = 0.05;
/** o lampião de quem visita ficou no chão, ao lado: onde, e a que altura está a chama */
const LAMPIAO = { x: 0.076, z: 0.25, alto: 0.086, chama: 0.036 };
/** na tela em pé cabe menos para os lados: ele fica meio atrás do sapo */
const LAMPIAO_EM_PE = { x: 0.044, z: 0.285 };

const vertice = /* glsl */ `varying vec2 vUv;varying vec3 vP;
void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
const fragBicho = /* glsl */ `uniform sampler2D uTex;uniform float uTem;varying vec2 vUv;varying vec3 vP;${luzGLSL}${degrausGLSL}
void main(){
  vec4 t=texture2D(uTex,vUv);float a=t.a*uTem;if(a<.01)discard;
  vec3 c=t.rgb*t.rgb;
  // a chama está do lado direito, um pouco à frente: o ombro desse lado pega, o outro afunda
  float k=mix(.35,1.5,smoothstep(.05,1.,vUv.x))*mix(.7,1.1,vUv.y);
  gl_FragColor=vec4(sqrt(c*(uDia+.12*uLampioes)+(c*1.5+.0015)*VELA*k*(1.+.05*sin(uT*7.3)+.04*sin(uT*3.1))),a);
}`;
const fragLampiao = /* glsl */ `uniform sampler2D uTex;uniform float uTem;uniform float uT;varying vec2 vUv;varying vec3 vP;
void main(){
  vec4 t=texture2D(uTex,vUv);float a=t.a*uTem;if(a<.01)discard;
  vec3 c=t.rgb*t.rgb;float d=length((vUv-vec2(.5,.36))*vec2(.9,1.5));
  float fogo=smoothstep(.45,.75,t.r)*smoothstep(.25,.45,t.r-t.b);
  gl_FragColor=vec4(sqrt(c*(.22+1.1*smoothstep(.5,.05,d))+c*vec3(1.6,1.2,.7)*fogo*(1.+.12*sin(uT*7.3))),a);
}`;
const fragSombra = /* glsl */ `varying vec2 vUv;uniform float uTem;void main(){float d=length(vUv-.5)*2.;gl_FragColor=vec4(.012,.008,.006,.8*uTem*smoothstep(1.,.25,d));}`;

const pes = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
const plano = new PlaneGeometry(1, 1);
const proporcao = (t: Texture) => (t.image as { width: number }).width / (t.image as { height: number }).height;

/** O sapo, visto de trás, e o lampião que caiu com ele. Vão com o olhar: quem vira a sala, vira o sapo. */
export function Sapo({ base }: { base: string }) {
  const [sentado, pulando, lampiao] = useLoader(TextureLoader, ['sapo', 'pulo', 'lampiao'].map((n) => `${base}/${n}.webp`));
  const grupo = useRef<Group>(null);
  const bichos = useRef<(Mesh | null)[]>([]);
  const chao = useRef<Mesh>(null);
  const luzNoChao = useRef<Group>(null);
  const m = useMemo(() => {
    const fazer = (fragmentShader: string, uTex?: Texture) => new ShaderMaterial({ vertexShader: vertice, fragmentShader, uniforms: { ...luz, uTem: { value: 0 }, ...(uTex && { uTex: { value: uTex } }) }, transparent: true, depthWrite: false, side: DoubleSide });
    return { sentado: fazer(fragBicho, sentado), pulando: fazer(fragBicho, pulando), lampiao: fazer(fragLampiao, lampiao), sombra: fazer(fragSombra) };
  }, [sentado, pulando, lampiao]);
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m]);
  const chama = useMemo(() => new Vector3(), []);

  useFrame(({ camera, size }, dt0) => {
    const dt = Math.min(dt0, 0.05);
    const { salto } = pocao;
    // a troca acontece de olhos fechados (a pálpebra é da Receita)
    const e = pocao.sapo > 0.5 ? 1 : 0;
    grupo.current!.visible = e > 0 || cena.aquecendo;
    if (salto.v || salto.y > 0) {
      salto.v -= 2.3 * dt;
      salto.y += salto.v * dt;
      if (salto.y <= 0) {
        Object.assign(salto, { y: 0, v: 0, amassa: 1 });
        sound.pousa();
      }
    }
    salto.amassa *= Math.exp(-dt * 9);
    cena.desce = DESCE * MathUtils.smoothstep(pocao.sapo, 0.1, 1) - salto.y * 0.42 + salto.amassa * 0.006;
    if (!e && !cena.aquecendo) return;

    grupo.current!.position.set(camera.position.x, NO_CHAO, camera.position.z);
    grupo.current!.rotation.y = -cena.olhar;
    const [quieto, voa] = bichos.current as [Mesh, Mesh];
    const noAr = salto.y > 0.006;
    quieto.visible = !noAr || cena.aquecendo;
    voa.visible = noAr || cena.aquecendo;
    // respira, e amassa quando cai
    const folego = cena.reduzido ? 0 : Math.sin(luz.uT.value * 2.1) * 0.012;
    const [sx, sy] = [1 + salto.amassa * 0.22 - folego * 0.6, 1 - salto.amassa * 0.28 + folego];
    quieto.scale.set(ALTO * proporcao(sentado) * sx, ALTO * sy, 1);
    voa.position.y = salto.y - 0.012;
    const estica = 1 + Math.abs(salto.v) * 0.12;
    voa.scale.set((ALTO * 2.05 * proporcao(pulando)) / Math.sqrt(estica), ALTO * 2.05 * estica, 1);
    const longe = Math.max(0.35, 1 - salto.y * 4);
    chao.current!.scale.set(ALTO * 1.5 * longe, ALTO * 0.7 * longe, 1);
    for (const x of Object.values(m)) x.uniforms.uTem.value = e || (cena.aquecendo ? 0.01 : 0);
    m.sombra.uniforms.uTem.value = e * longe;

    // a luz fica onde o lampião está, não onde a mão aponta
    const { x, z } = size.width < size.height * 0.9 ? LAMPIAO_EM_PE : LAMPIAO;
    luzNoChao.current!.position.set(x, 0, -z);
    chama.set(x, NO_CHAO + LAMPIAO.chama, -z + 0.012).applyAxisAngle(camera.up, -cena.olhar);
    luz.uMaoEm.value.set(camera.position.x + chama.x, chama.y, camera.position.z + chama.z);
  });
  return (
    <group ref={grupo}>
      <group ref={luzNoChao}>
        <mesh geometry={plano} material={m.sombra} position-y={0.0015} rotation-x={-Math.PI / 2} scale={[0.05, 0.02, 1]} frustumCulled={false} renderOrder={6} />
        <mesh geometry={pes} material={m.lampiao} scale={[LAMPIAO.alto * proporcao(lampiao), LAMPIAO.alto, 1]} frustumCulled={false} renderOrder={7} />
      </group>
      <mesh ref={chao} geometry={plano} material={m.sombra} position={[0, 0.0016, -ADIANTE]} rotation-x={-Math.PI / 2} frustumCulled={false} renderOrder={6} />
      <mesh ref={(el) => void (bichos.current[0] = el)} geometry={pes} material={m.sentado} position={[0, 0, -ADIANTE]} frustumCulled={false} renderOrder={7} />
      <mesh ref={(el) => void (bichos.current[1] = el)} geometry={pes} material={m.pulando} position={[0, 0, -ADIANTE]} frustumCulled={false} renderOrder={7} />
    </group>
  );
}
