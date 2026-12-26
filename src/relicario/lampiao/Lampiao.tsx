import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, Group, MathUtils, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector2, Vector3, type PerspectiveCamera, type PointLight, type SpotLight, type Sprite } from 'three';
import { halo, liso, pivos, usaMapas, usaModelo, type Mapas, type Pecas } from '../comum/modelo';
import { cabe, desvia, Reflexo, Tampo, usaPronto, usaTampo } from '../comum/Sala';
import { ABERTA, DURACAO, lampiao, TRAVA } from './estado';
import { ALMA, almas, fitas, luzNaMesa, ondeEla, SAI_ELA, vidro, type Medidas } from './materiais';

const chega = MathUtils.damp;
export type DadosDoLampiao = Pecas & Medidas;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
/** o teto em que a corrente se prende, e a mesa lá embaixo */
const TETO = 3.4;
const CHAO = -1.78;
const MAPAS = ['corpo', 'folha'].flatMap((k) => ['cor', 'normal', 'sup'].map((x) => `${k}_${x}`)).concat('folha_luz');

/** ferro: a luz de dentro também raspa o avesso das chapas */
const ferro = (t: Mapas, k: string) =>
  new MeshStandardMaterial({ map: t[`${k}_cor`], normalMap: t[`${k}_normal`], normalScale: new Vector2(1, 1), aoMap: t[`${k}_sup`], roughnessMap: t[`${k}_sup`], metalnessMap: t[`${k}_sup`], roughness: 1, metalness: 1 });

export function Lampiao({ leve, dados, onPronto, onCede }: { leve: boolean; dados: DadosDoLampiao; onPronto: () => void; onCede: () => void }) {
  const { size, scene } = useThree();
  const gltf = usaModelo('lampiao-das-almas');
  const t = usaMapas('lampiao-das-almas', MAPAS, leve);
  const proj = useMemo(() => luzNaMesa(t.folha_luz, dados), [t, dados]);
  const tampo = usaTampo(leve, 2.0, 4.4, proj);
  const m = useMemo(() => {
    const P = pivos(gltf.scene, dados);
    const mats = { corpo: ferro(t, 'corpo'), folha: ferro(t, 'folha'), vidro: vidro() };
    const lamp = new Group();
    for (const [nome, p] of Object.entries(P)) {
      p.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const n = (o.material as { name: string }).name;
        o.material = n === 'vidro' ? mats.vidro : n === 'chapa' ? mats.folha : mats.corpo;
        o.castShadow = n !== 'vidro' && nome !== 'corrente';
        o.receiveShadow = n !== 'vidro';
      });
      lamp.add(p);
    }
    const fumo = new Mesh(fitas(leve ? 16 : 34, leve ? 6 : 12), almas());
    fumo.frustumCulled = false;
    fumo.renderOrder = 4;
    lamp.add(fumo);
    // o pêndulo balança no teto; o giro é por dentro dele
    const pendulo = new Group();
    pendulo.position.y = TETO;
    lamp.position.y = -TETO;
    pendulo.add(lamp);
    const porta0 = P.folha_0.quaternion.clone();
    return { P, mats, lamp, pendulo, fumo, porta0, eixo: new Vector3().fromArray(dados.eixo) };
  }, [gltf, t, dados, leve]);
  const chave = useRef<SpotLight>(null);
  const dentro = useRef<PointLight>(null);
  const dela = useRef<PointLight>(null);
  const brilho = useRef<Sprite>(null);
  const texHalo = useMemo(halo, []);
  const a = useRef({ perto: 0, aberto: 0, some: 1, v: new Vector3(), q: new Quaternion(), inv: new Matrix4(), pousa: new Vector3(), ela: new Vector3() }).current;

  usaPronto(onPronto);
  useEffect(
    () => () => {
      for (const x of Object.values(m.mats)) x.dispose();
      m.fumo.geometry.dispose();
      m.fumo.material.dispose();
      texHalo.dispose();
    },
    [m, texHalo],
  );

  useFrame((estado, bruto) => {
    const dt = Math.min(bruto, 0.04);
    const tempo = lampiao.parado ? 3 : estado.clock.elapsedTime;
    const s = lampiao;
    const asp = size.width / size.height;
    const empe = asp < 0.85;
    const anda = (de: number, para: number, vel: number) => (s.parado ? para : chega(de, para, vel, dt));
    const aberto = s.fase === 'aberto';

    // ---------- os tempos ----------
    if (aberto) {
      if (s.parado) s.t = s.fechando ? 0 : Math.max(s.t, DURACAO) + dt;
      else if (!s.fechando) s.t += dt;
    }
    a.perto = anda(a.perto, s.fase === 'perto' ? 1 : aberto && !s.fechando ? 1 - liso((s.t - 0.1) / 1.9) : 0, 2.8);
    a.aberto = anda(a.aberto, aberto && !s.fechando ? 1 : 0, 1.6);
    a.some = anda(a.some, s.fechando ? 0 : 1, 3);
    const pt = liso(a.perto);
    s.cheio = s.fechando || !aberto ? anda(s.cheio, 1, 1.4) : Math.min(s.cheio, 1 - 0.985 * liso((s.t - 0.6) / 4.6));

    // ---------- o pêndulo e o giro ----------
    if (!s.parado) {
      const g = 3.4;
      const mola = s.arrasta ? 46 : 0;
      const atrito = s.arrasta ? 9 : 0.42 + 2.2 * pt;
      s.vax += (-g * Math.sin(s.ax) + mola * (s.puxaX - s.ax) - atrito * s.vax) * dt;
      s.vaz += (-g * Math.sin(s.az) + mola * (s.puxaZ - s.az) - atrito * s.vaz) * dt;
      s.ax += s.vax * dt;
      s.az += s.vaz * dt;
      // a corrente torce e devolve
      s.vg *= Math.exp(-(s.arrasta ? 5 : 0.8) * dt);
      s.giro += s.vg * dt;
    }
    if (s.fase !== 'longe') {
      // a portinhola vem para a frente, pelo lado mais curto
      const volta = Math.round(s.giro / (Math.PI * 2)) * Math.PI * 2;
      s.giro = anda(s.giro, volta, 3.2);
      s.vg = 0;
    }
    const sopro = s.parado ? 0 : 0.012 * Math.sin(tempo * 0.9);
    m.pendulo.quaternion.setFromAxisAngle(Z, s.ax + sopro).multiply(a.q.setFromAxisAngle(X, s.az + sopro * 0.6));
    m.lamp.quaternion.setFromAxisAngle(Y, s.giro + (s.fase === 'longe' && !s.parado ? 0.1 * Math.sin(tempo * 0.23) : 0));

    // ---------- a portinhola ----------
    if (s.fase === 'perto') {
      if (!s.naMao && s.quer < TRAVA) s.quer = anda(s.quer, 0, 9);
      s.porta = anda(s.porta, s.quer, 14);
      if (s.porta >= TRAVA - 0.02) onCede();
    } else if (aberto && !s.fechando) s.porta = anda(s.porta, ABERTA + 0.03 * Math.sin(tempo * 1.3), 3.4);
    else s.porta = anda(s.porta, 0, 4.5);
    // empurrada de dentro, ela treme antes de ceder
    const treme = s.fase === 'perto' && !s.parado ? 0.012 * Math.max(0, Math.sin(tempo * 23)) * Math.max(0, Math.sin(tempo * 1.7)) : 0;
    m.P.folha_0.quaternion.copy(m.porta0).premultiply(a.q.setFromAxisAngle(m.eixo, -(s.porta + treme)));

    // ---------- as almas ----------
    a.pousa.set(empe ? 0.52 : 1.08, empe ? 0.0 : -0.02, empe ? 1.0 : 1.1);
    const f = m.fumo.material.uniforms;
    f.uT.value = aberto ? s.t : -1;
    f.uTempo.value = tempo;
    f.uLargo.value = empe ? 0.72 : 1;
    f.uSome.value = aberto ? a.some : 1;
    f.uVaza.value = s.cheio * (aberto ? 0 : 1) * s.acesa;
    f.uPousa.value.copy(a.pousa);
    m.mats.vidro.uniforms.uTempo.value = tempo;
    m.mats.vidro.uniforms.uCheio.value = s.cheio * s.acesa;
    m.mats.vidro.uniforms.uPorta.value = MathUtils.smoothstep(s.porta, 0.15, 1.1);

    // ---------- a luz ----------
    s.acesa = anda(s.acesa, 1, 1.1);
    const pulso = 0.92 + 0.08 * Math.sin(tempo * 2.1) * Math.sin(tempo * 1.3);
    m.lamp.updateWorldMatrix(true, false);
    const pu = proj.u;
    pu.uPara.value.copy(m.lamp.matrixWorld).invert();
    pu.uFonte.value.set(0.03 * Math.sin(tempo * 1.7), -0.02 + 0.05 * Math.sin(tempo * 1.1), 0.03 * Math.cos(tempo * 1.4));
    pu.uCheia.value = s.cheio * s.acesa * pulso;
    pu.uPorta.value = MathUtils.smoothstep(s.porta, 0.1, 0.9);
    const chegou = aberto ? liso((s.t - SAI_ELA - 3.5) / 1.4) * a.some : 0;
    ondeEla(s.t, a.pousa, a.ela);
    a.v.copy(a.ela).applyMatrix4(m.lamp.matrixWorld);
    pu.uEla.value.copy(a.v);
    pu.uDela.value = chegou;
    if (dela.current) {
      dela.current.position.copy(a.v);
      dela.current.intensity = 1.5 * chegou;
    }
    if (brilho.current) {
      brilho.current.position.copy(a.v);
      brilho.current.material.opacity = 0.6 * liso((s.t - SAI_ELA - 3.7) / 1.4) * a.some * (aberto ? 1 : 0) * pulso;
      brilho.current.visible = brilho.current.material.opacity > 0.005;
    }
    if (dentro.current) {
      a.v.set(0, -0.05, 0).applyMatrix4(m.lamp.matrixWorld);
      dentro.current.position.copy(a.v);
      dentro.current.intensity = 3.4 * s.cheio * s.acesa * pulso;
    }
    if (chave.current) {
      chave.current.intensity = 150 * s.acesa * (1 - 0.12 * a.aberto);
      chave.current.position.x = chega(chave.current.position.x, 3.1 + s.mouse.x * 1.6, 3, dt);
      chave.current.position.y = chega(chave.current.position.y, 3.9 + s.mouse.y * 1.1, 3, dt);
    }
    scene.environmentIntensity = (1.25 - 0.3 * a.aberto) * s.acesa;

    // ---------- a câmera ----------
    const cam = estado.camera as PerspectiveCamera;
    const zoom = 1 - 0.4 * s.zoom;
    const longe = cabe(empe ? 1.02 : 1.9, 1.86, asp) * zoom;
    const junto = cabe(empe ? 0.62 : 1.1, empe ? 1.0 : 0.88, asp);
    const fim = cabe(empe ? 1.2 : 2.1, 2.0, asp) * zoom;
    let dist = MathUtils.lerp(longe, fim, liso(a.aberto));
    dist = MathUtils.lerp(dist, junto, pt);
    const elev = MathUtils.lerp(0.17, 0.05, pt);
    const alto = MathUtils.lerp(-0.12, -0.04, pt);
    cam.position.set(0.16 * dist * pt, alto + Math.sin(elev) * dist, Math.cos(elev) * dist);
    cam.lookAt(0, alto, 0);
    desvia(cam, size, empe ? 0 : -0.15 * (1 - pt), empe ? MathUtils.lerp(0.15, 0.07, pt) : 0);
  });

  return (
    <>
      <spotLight ref={chave} position={[3.1, 3.9, 4.4]} angle={0.5} penumbra={0.9} intensity={0} color="#ffe3c2" castShadow={!leve} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-radius={5} />
      <pointLight ref={dentro} color={ALMA} intensity={0} distance={4} decay={2} />
      <pointLight ref={dela} color="#d8fbff" intensity={0} distance={4} decay={2} />
      <Reflexo leve={leve} />
      <primitive object={m.pendulo} />
      <sprite ref={brilho} renderOrder={5} scale={0.7} visible={false}>
        <spriteMaterial map={texHalo} color="#c9fbff" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </sprite>
      <Tampo m={tampo} y={CHAO} />
    </>
  );
}
