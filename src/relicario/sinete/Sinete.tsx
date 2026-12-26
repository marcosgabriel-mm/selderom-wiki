import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Euler, Group, MathUtils, Mesh, PlaneGeometry, Quaternion, Vector3, type MeshStandardMaterial, type PerspectiveCamera, type PointLight, type SpotLight } from 'three';
import { liso, pivos, usaMapas, usaModelo, type Pecas } from '../comum/modelo';
import { cabe, desvia, Reflexo, Tampo, usaPronto, usaTampo } from '../comum/Sala';
import { sinete } from './estado';
import { cera, face, fio, pele, type Medidas } from './materiais';

const chega = MathUtils.damp;
export type DadosDoSinete = Pecas & Medidas;

const CHAO = -1.25;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
/** a face um pouco virada para quem olha, como na foto */
export const FOTO = new Quaternion().setFromEuler(new Euler(1.02, 0.0, 0.0)).premultiply(new Quaternion().setFromAxisAngle(Y, -0.42));
/** de cabeça para baixo, com a cabeça da serpente para longe de quem olha */
const VIRADO = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI);
/** deitado na carta depois de selar, com a face à vista */
const DEITADO = new Quaternion().setFromEuler(new Euler(0.98, 0, 0)).premultiply(new Quaternion().setFromAxisAngle(Y, -0.5));
const MAPAS = ['prata', 'face', 'carta'].flatMap((k) => ['cor', 'normal', 'sup'].map((x) => `${k}_${x}`)).concat('face_altura');

export function Sinete({ leve, dados, onPronto, onSelou }: { leve: boolean; dados: DadosDoSinete; onPronto: () => void; onSelou: () => void }) {
  const { size, scene } = useThree();
  const gltf = usaModelo('sinete-da-rainha');
  const t = usaMapas('sinete-da-rainha', MAPAS, leve);
  const tampo = usaTampo(leve, 1.6, 4.2);
  const m = useMemo(() => {
    const P = pivos(gltf.scene, dados);
    const f = face(t);
    const c = cera(t, dados, leve);
    const prata = pele(t, 'prata');
    const papel = pele(t, 'carta', 1.2);
    papel.metalness = 0;
    papel.metalnessMap = null;
    for (const p of Object.values(P))
      p.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const n = (o.material as { name: string }).name;
        o.material = n === 'prata' ? prata : n === 'face' ? f.m : papel;
        o.castShadow = o.receiveShadow = true;
      });
    const anel = new Group();
    anel.add(P.anel);
    P.carta.position.set(0, 0, 0);
    const lado = leve ? 170 : 280;
    const poca = new Mesh(new PlaneGeometry(1.76, 1.76, lado, lado), c.m);
    poca.rotation.x = -Math.PI / 2;
    poca.receiveShadow = true;
    poca.frustumCulled = false;
    return { anel, carta: P.carta, poca, cera: c, face: f, prata, papel, fio: fio() };
  }, [gltf, t, dados, leve]);
  const chave = useRef<SpotLight>(null);
  const vela = useRef<PointLight>(null);
  const cai = useRef<Mesh>(null);
  const a = useRef({ perto: 0, aberto: 0, corre: -1, v: new Vector3(), p: new Vector3(), q: new Quaternion(), qa: new Quaternion(), mira: new Vector3(), olho: new Vector3() }).current;

  usaPronto(onPronto);
  useEffect(() => {
    sinete.pose.copy(FOTO);
    return () => {
      for (const x of [m.cera.m, m.face.m, m.prata, m.papel, m.fio]) (x as MeshStandardMaterial).dispose();
      m.poca.geometry.dispose();
    };
  }, [m]);

  useFrame((estado, bruto) => {
    const dt = Math.min(bruto, 0.05);
    const tempo = estado.clock.elapsedTime;
    const s = sinete;
    const asp = size.width / size.height;
    const empe = asp < 0.85;
    const anda = (de: number, para: number, vel: number) => (s.parado ? para : chega(de, para, vel, dt));

    // ---------- os tempos ----------
    a.perto = anda(a.perto, s.fase === 'longe' ? 0 : 1, 2.8);
    a.aberto = anda(a.aberto, s.fase === 'aberto' ? 1 : 0, 2.2);
    const pt = liso(a.perto);
    const ab = liso(a.aberto);
    if (s.fase === 'perto' && a.perto > 0.55) s.poca = s.parado ? 1 : Math.min(1, s.poca + dt / 1.7);
    if (s.fase === 'longe') {
      // afastou antes de selar: a cera derrete e some
      s.poca = anda(s.poca, 0, 5);
      s.marca = Math.min(s.marca, s.poca);
      s.fria = Math.min(s.fria, s.poca);
    }

    // ---------- a mão no anel ----------
    if (s.fase === 'perto') {
      if (s.sozinho) s.quer = Math.min(1, s.quer + dt / 0.8);
      else if (!s.naMao) s.quer = 0;
      // no ar ele acompanha; dentro da cera, custa
      const custo = s.desce > 0.72 && s.quer > s.desce ? 4.5 : 15;
      s.desce = anda(s.desce, s.poca > 0.98 ? s.quer : Math.min(s.quer, 0.45), custo);
      const crava = MathUtils.clamp((s.desce - 0.74) / 0.24, 0, 1);
      s.marca = Math.max(s.marca, crava);
      s.fundo = s.desce > 0.965 ? s.fundo + dt : 0;
      if (s.fundo > 0.28) onSelou();
    } else s.desce = anda(s.desce, 0, 3.2);
    s.sai = anda(s.sai, s.fase === 'aberto' && s.desce < 0.45 ? 1 : 0, 2);
    if (s.fase === 'aberto') s.fria = s.parado ? 1 : Math.min(1, s.fria + dt / 4.2);

    // ---------- o anel ----------
    if (s.fase === 'longe' && !s.parado) {
      if (!s.arrasta) {
        s.vx *= Math.exp(-2.6 * dt);
        s.vy *= Math.exp(-2.6 * dt);
      }
      s.pose.premultiply(a.q.setFromAxisAngle(Y, s.vx * dt));
      s.pose.premultiply(a.q.setFromAxisAngle(X, s.vy * dt)).normalize();
    }
    const vira = liso((a.perto - 0.15) / 0.8);
    a.qa.copy(s.pose);
    if (!s.parado) a.qa.premultiply(a.q.setFromAxisAngle(Y, Math.sin(tempo * 0.4) * 0.07 * (1 - vira)));
    a.qa.slerp(VIRADO, vira);
    // no ar, a mão não é firme
    const solto = (1 - MathUtils.smoothstep(s.desce, 0.4, 0.75)) * vira * (1 - ab);
    if (!s.parado) a.qa.premultiply(a.q.setFromAxisAngle(X, 0.1 * solto + 0.035 * Math.sin(tempo * 1.1) * solto)).premultiply(a.q.setFromAxisAngle(new Vector3(0, 0, 1), 0.04 * Math.sin(tempo * 0.8) * solto));
    const sai = liso(s.sai);
    a.qa.slerp(DEITADO, sai);
    m.anel.quaternion.copy(a.qa);
    const papel = CHAO + 0.068;
    const cravado = papel + 0.036 + dados.face;
    const alto = cravado + 1.02 * Math.pow(1 - MathUtils.clamp(s.desce, 0, 1), 1.25);
    m.anel.position.set(0, MathUtils.lerp(0.02 + (s.parado ? 0 : Math.sin(tempo * 0.8) * 0.02), alto, vira), 0);
    // enquanto a cera cai, o anel espera ao lado
    m.anel.position.x += 1.25 * vira * (1 - liso((s.poca - 0.72) / 0.28)) * (1 - ab);
    a.p.set(empe ? 0.78 : 1.5, papel + 0.64, empe ? -1.05 : -0.3);
    a.p.y += Math.sin(sai * Math.PI) * 0.5;
    m.anel.position.lerp(a.p, sai);
    m.anel.scale.setScalar(MathUtils.lerp(MathUtils.lerp(1.08, 1, vira), 0.72, sai));

    // ---------- a cera ----------
    m.poca.position.y = papel - 0.004;
    const u = m.cera.u;
    u.uPoca.value = liso(s.poca) * 0.98 + 0.02 * s.poca;
    u.uMarca.value = s.marca;
    u.uFria.value = s.fria;
    u.uTempo.value = tempo;
    u.uAnel.value = MathUtils.smoothstep(s.desce, 0.3, 0.7);
    m.poca.visible = s.poca > 0.01;
    if (cai.current) {
      const caindo = s.fase === 'perto' && s.poca > 0.0 && s.poca < 0.93 && !s.parado;
      cai.current.visible = caindo;
      const g = Math.min(1, s.poca * 7) * (1 - liso((s.poca - 0.62) / 0.31));
      cai.current.scale.set(0.2 + 0.8 * g, 1, 0.2 + 0.8 * g);
      cai.current.position.set(Math.sin(tempo * 5) * 0.012, papel + 2.55 * (1 - Math.min(1, s.poca * 9)) + 1.6, 0);
    }

    // ---------- o fio de luz na serpente ----------
    a.corre += dt * 0.42;
    if (a.corre > 3.4) a.corre = -0.3;
    m.face.u.uCorre.value = s.parado ? -1 : a.corre;

    // ---------- a luz ----------
    s.acesa = anda(s.acesa, 1, 1.1);
    if (chave.current) {
      // de perto a luz fecha: a carta some antes de acabar
      chave.current.intensity = 150 * s.acesa * (1 + 0.15 * pt);
      chave.current.angle = MathUtils.lerp(0.55, 0.3, pt);
      chave.current.position.set(chega(chave.current.position.x, 2.9 + s.mouse.x * 1.8, 3, dt), 4.6, chega(chave.current.position.z, MathUtils.lerp(4.2, 0.6, pt) - s.mouse.y * 1.2, 3, dt));
    }
    if (vela.current) vela.current.intensity = (1.6 + (s.parado ? 0 : 0.25 * Math.sin(tempo * 9) * Math.sin(tempo * 5.3))) * pt * s.acesa;
    scene.environmentIntensity = MathUtils.lerp(1.15, 0.6, pt) * s.acesa;

    // ---------- a câmera ----------
    const cam = estado.camera as PerspectiveCamera;
    const zoom = 1 - 0.42 * s.zoom;
    const longe = cabe(empe ? 1.2 : 1.9, 1.62, asp) * zoom;
    const junto = cabe(empe ? 1.02 : 1.5, empe ? 1.45 : 1.24, asp);
    const fim = cabe(empe ? 1.12 : 1.55, empe ? 1.3 : 1.1, asp) * zoom;
    const dist = MathUtils.lerp(MathUtils.lerp(longe, junto, pt), fim, ab);
    const elev = MathUtils.lerp(MathUtils.lerp(0.2, 0.62, pt), empe ? 1.05 : 0.98, ab);
    a.mira.set(MathUtils.lerp(0, empe ? 0.08 : 0.34, ab), MathUtils.lerp(MathUtils.lerp(-0.18, CHAO + 0.62, pt), CHAO + 0.1, ab), MathUtils.lerp(0, empe ? -0.25 : 0.02, ab));
    cam.position.set(a.mira.x, a.mira.y + Math.sin(elev) * dist, a.mira.z + Math.cos(elev) * dist);
    cam.lookAt(a.mira);
    const lado = MathUtils.lerp(1, 0, pt) + ab;
    desvia(cam, size, empe ? 0 : -0.15 * lado, empe ? MathUtils.lerp(MathUtils.lerp(0.12, 0.06, pt), 0.15, ab) : 0);
  });

  return (
    <>
      <spotLight ref={chave} position={[2.9, 4.6, 4.2]} angle={0.55} penumbra={0.9} intensity={0} color="#ffe3c2" target-position={[0, CHAO * 0.5, 0]} castShadow={!leve} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0003} shadow-normalBias={0.015} shadow-radius={5} />
      <pointLight ref={vela} position={[-1.7, CHAO + 0.75, -0.5]} color="#ffb066" intensity={0} distance={5} decay={2} />
      <Reflexo leve={leve} />
      <primitive object={m.anel} />
      <group position-y={CHAO}>
        <primitive object={m.carta} />
      </group>
      <primitive object={m.poca} />
      <mesh ref={cai} material={m.fio} visible={false}>
        <cylinderGeometry args={[0.032, 0.045, 3.2, 14]} />
      </mesh>
      <Tampo m={tampo} y={CHAO} />
    </>
  );
}
