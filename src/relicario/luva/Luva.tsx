import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, Group, MathUtils, Mesh, MeshStandardMaterial, Quaternion, Vector2, Vector3, type Object3D, type PerspectiveCamera, type PointLight, type SpotLight, type Sprite } from 'three';
import { halo, liso, pivos, usaMapas, usaModelo, type Mapas } from '../comum/modelo';
import { cabe, desvia, Reflexo, Tampo, usaPronto, usaTampo } from '../comum/Sala';
import { DURACAO, luva, PEDRAS, PEGA } from './estado';
import { ALMA, caminho, linhas, luzNaMesa, maoDeLuz, notas, pauta, pedra } from './materiais';
import { ABERTA, esqueleto, posa, PUNHO, SOLTA, veste, type DadosDaLuva, type Pose } from './ossos';

const chega = MathUtils.damp;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
/** a barra do punho encosta na mesa */
const CHAO = -1.36;
const MAPAS = ['couro', 'cobre'].flatMap((k) => ['cor', 'normal', 'sup'].map((x) => `${k}_${x}`));
const PRESAS = ['couro', 'claro', 'linha', 'mao'];

const pele = (t: Mapas, k: string, relevo: number) =>
  new MeshStandardMaterial({ map: t[`${k}_cor`], normalMap: t[`${k}_normal`], normalScale: new Vector2(relevo, relevo), aoMap: t[`${k}_sup`], roughnessMap: t[`${k}_sup`], metalnessMap: t[`${k}_sup`], roughness: 1, metalness: 1 });

export function Luva({ leve, dados, onPronto }: { leve: boolean; dados: DadosDaLuva; onPronto: () => void }) {
  const { size, scene } = useThree();
  const gltf = usaModelo('luva-do-doutor');
  const t = usaMapas('luva-do-doutor', MAPAS, leve);
  const mesa = useMemo(luzNaMesa, []);
  const tampo = usaTampo(leve, 1.9, 4.4, mesa);
  const m = useMemo(() => {
    const P = pivos(gltf.scene, dados);
    const E = esqueleto(dados);
    const couro = pele(t, 'couro', 1.1);
    couro.metalness = 0;
    couro.metalnessMap = null;
    const cobre = pele(t, 'cobre', 1);
    const luz = maoDeLuz();
    const gemas = PEDRAS.map(pedra);
    const corpo = new Group();
    corpo.add(E.raiz);
    for (const nome of PRESAS)
      for (const s of veste(P[nome], E, () => (nome === 'mao' ? luz : couro))) {
        s.castShadow = s.receiveShadow = nome !== 'mao';
        if (nome === 'mao') s.renderOrder = 2;
        corpo.add(s);
      }
    // o que é duro vai inteiro num osso só
    const prende = (nome: string, mat: MeshStandardMaterial, naMao: boolean) => {
      const p = P[nome];
      p.traverse((o: Object3D) => {
        if (!(o instanceof Mesh)) return;
        o.material = mat;
        o.castShadow = o.receiveShadow = true;
      });
      if (naMao) p.position.sub(E.mao.position);
      (naMao ? E.mao : E.raiz).add(p);
      return p;
    };
    prende('metal', cobre, false);
    prende('metal_mao', cobre, true);
    const pedras = PEDRAS.map((n, i) => prende(n, gemas[i].m, n === 'pedra_mao'));
    corpo.position.y = CHAO;
    const pivo = new Group();
    pivo.add(corpo);
    const fio = linhas();
    const nota = notas(leve ? 24 : 36);
    const fios = new Mesh(fio.g, fio.m);
    const sinais = new Mesh(nota.g, nota.m);
    fios.frustumCulled = sinais.frustumCulled = false;
    fios.renderOrder = 3;
    sinais.renderOrder = 4;
    return { E, corpo, pivo, pedras, gemas, luz, couro, cobre, fios, sinais };
  }, [gltf, t, dados, leve]);
  const chave = useRef<SpotLight>(null);
  const ciano = useRef<PointLight>(null);
  const roda = useRef<PointLight>(null);
  const brilhos = useRef<(Sprite | null)[]>([]);
  const texHalo = useMemo(halo, []);
  const a = useRef({ perto: 0, aberto: 0, surge: 0, cresce: 0, some: 1, inquieto: [0, 0, 0, 0, 0], v: new Vector3(), n: new Vector3(), q: new Quaternion() }).current;

  usaPronto(onPronto);
  useEffect(
    () => () => {
      for (const x of [m.luz, m.couro, m.cobre, ...m.gemas.map((g) => g.m), m.fios.material, m.sinais.material]) x.dispose();
      m.fios.geometry.dispose();
      m.sinais.geometry.dispose();
      m.corpo.traverse((o) => o instanceof Mesh && PRESAS.length && 'skeleton' in o && o.geometry.dispose());
      m.E.esq.dispose();
      texHalo.dispose();
    },
    [m, texHalo],
  );

  useFrame((estado, bruto) => {
    const dt = Math.min(bruto, 0.05);
    const s = luva;
    const tempo = s.parado ? 3 : estado.clock.elapsedTime;
    const asp = size.width / size.height;
    const empe = asp < 0.85;
    const anda = (de: number, para: number, vel: number) => (s.parado ? para : chega(de, para, vel, dt));
    const aberto = s.fase === 'aberto' && !s.fechando;

    // ---------- os tempos ----------
    if (s.fase === 'aberto') s.t = s.parado ? DURACAO : s.t + dt;
    a.perto = anda(a.perto, s.fase === 'perto' ? 1 : aberto ? 1 - liso(s.t / 1.8) : 0, 2.8);
    a.aberto = anda(a.aberto, aberto ? 1 : 0, 1.7);
    a.surge = anda(a.surge, aberto ? liso((s.t - 0.7) / 1.5) : 0, aberto ? 12 : 3);
    a.cresce = aberto ? (s.parado ? 1.2 : 1.2 * MathUtils.smootherstep(s.t, 1.55, 5.2)) : s.parado ? 0 : a.cresce;
    a.some = anda(a.some, s.fechando || s.fase !== 'aberto' ? 0 : 1, s.fechando ? 3.6 : 9);
    if (!aberto && a.some < 0.01) a.cresce = 0;
    const pt = liso(a.perto);
    const ab = liso(a.aberto);
    s.susto = anda(s.susto, 0, 3.2);
    for (let i = 0; i < 3; i++) s.luz[i] = chega(s.luz[i], 0, 3.4, dt);
    for (let i = 0; i < 5; i++) {
      s.dedos[i] = chega(s.dedos[i], 0, 4.2, dt);
      s.fios[i] = chega(s.fios[i], 0, 1.9, dt);
    }

    // ---------- na mão ----------
    if (s.fase === 'longe' && !s.parado) {
      s.vg *= Math.exp(-(s.arrasta ? 9 : 1.8) * dt);
      s.giro += s.vg * dt;
      if (!s.arrasta) s.tomba = chega(s.tomba, 0, 2, dt);
    }
    if (s.fase !== 'longe') {
      // as pedras olham para quem chega
      const volta = Math.round(s.giro / (Math.PI * 2)) * Math.PI * 2;
      s.giro = anda(s.giro, volta + MathUtils.lerp(-0.3, -0.16, ab), 3.2);
      s.tomba = anda(s.tomba, 0, 3);
      s.vg = 0;
    }
    const sopro = s.parado ? 0 : Math.sin(tempo * 0.7);
    m.pivo.quaternion.setFromAxisAngle(X, s.tomba + 0.012 * sopro * ab).multiply(a.q.setFromAxisAngle(Y, s.giro + 0.05 * sopro * ab));
    // cheia, ela larga a mesa
    const sobe = ab * a.surge * (0.15 + 0.022 * sopro);
    m.pivo.position.set(0, sobe + Math.abs(Math.sin(s.tomba)) * 0.3, 0);

    // ---------- os dedos ----------
    // acorda fechando a mão, e abre com força
    const fecha = aberto && !s.parado ? liso((s.t - 0.1) / 0.75) * (1 - liso((s.t - 1.35) / 0.65)) : 0;
    const abre = aberto ? (s.parado ? 1 : liso((s.t - 1.35) / 0.8)) : 0;
    for (let i = 0; i < 5; i++) {
      const alvo = abre;
      a.inquieto[i] = aberto ? Math.max(a.inquieto[i] - dt * 2, alvo) : anda(a.inquieto[i], 0, 3);
      const k = a.inquieto[i];
      const junta = (j: 0 | 1 | 2 | 3) => {
        const de = (P: Pose) => P[i][j];
        return MathUtils.lerp(MathUtils.lerp(de(SOLTA), de(ABERTA), k), de(PUNHO), Math.max(fecha, s.susto * 0.45));
      };
      const vive = s.parado ? 0 : 0.045 * Math.sin(tempo * (0.8 + i * 0.13) + i * 1.7) * (0.35 + 0.65 * k);
      const cai = s.dedos[i];
      posa(m.E, i, junta(0) + vive + cai * 0.42, junta(1) + vive + cai * 0.5, junta(2) + cai * 0.28, junta(3));
    }
    m.E.mao.quaternion.setFromAxisAngle(X, MathUtils.lerp(-0.05, 0.06, a.inquieto[2]) - 0.16 * fecha - 0.12 * s.susto + (s.parado ? 0 : 0.02 * Math.sin(tempo * 0.9)));
    m.pivo.updateWorldMatrix(false, true);

    // ---------- as pedras ----------
    s.acesa = anda(s.acesa, 1, 1.1);
    const lampejo = aberto && !s.parado ? Math.exp(-(((s.t - 1.25) / 0.5) ** 2)) : 0;
    const sempre = 0.17 * ab;
    let soma = 0;
    m.gemas.forEach((g, i) => {
      const l = Math.min(1.2, s.luz[i] + lampejo + sempre * (0.85 + 0.15 * Math.sin(tempo * 1.7 + i)));
      soma += l;
      g.u.uLuz.value = l * s.acesa;
      g.u.uTempo.value = tempo;
      const p = m.pedras[i];
      a.v.setFromMatrixPosition(p.matrixWorld);
      a.n.set(0, 0, 0).applyMatrix4(p.matrixWorld);
      const b = brilhos.current[i];
      if (b) {
        // o halo sai um pouco à frente do vidro
        b.position.copy(a.v).lerp(estado.camera.position, 0.045);
        b.material.opacity = Math.min(0.85, l * 0.62);
        b.visible = l > 0.01;
        b.scale.setScalar(0.62 + 0.35 * l);
      }
    });
    m.luz.uniforms.uSurge.value = a.surge;
    m.luz.uniforms.uTempo.value = tempo;

    // ---------- a pauta ----------
    m.E.dedos.forEach((f, i) => pauta.uPonta.value[i].copy(f.ponta).applyMatrix4(f.ossos[2].matrixWorld));
    pauta.uTempo.value = tempo;
    pauta.uCresce.value = a.cresce;
    pauta.uSome.value = a.some * s.acesa;
    pauta.uRaio.value = empe ? 0.7 : 1.12;
    pauta.uVento.value = s.parado ? 0 : 0.07 * Math.sin(tempo * 0.23);
    s.fios.forEach((x, i) => (pauta.uVibra.value[i] = s.parado ? 0 : x));
    m.fios.visible = m.sinais.visible = a.cresce > 0.001;

    // ---------- a luz ----------
    if (chave.current) {
      chave.current.intensity = 155 * s.acesa * (1 - 0.3 * ab);
      chave.current.position.x = chega(chave.current.position.x, 3.0 + s.mouse.x * 1.8, 3, dt);
      chave.current.position.y = chega(chave.current.position.y, 3.6 + s.mouse.y * 1.1, 3, dt);
    }
    if (ciano.current) ciano.current.intensity = 0.85 * soma * s.acesa;
    if (roda.current) roda.current.intensity = 2.6 * MathUtils.clamp((a.cresce - 0.5) * 2, 0, 1) * a.some;
    mesa.u.uPedras.value = soma * 0.4 * s.acesa;
    mesa.u.uPauta.value = MathUtils.clamp((a.cresce - 0.6) * 2.4, 0, 1) * a.some;
    scene.environmentIntensity = (1.25 - 0.4 * ab) * s.acesa;

    // ---------- a câmera ----------
    const cam = estado.camera as PerspectiveCamera;
    const zoom = 1 - 0.42 * s.zoom;
    const longe = cabe(empe ? 0.92 : 1.6, empe ? 2.3 : 1.72, asp) * zoom;
    const junto = cabe(empe ? 0.72 : 1.3, empe ? 1.7 : 1.56, asp);
    const fim = cabe(empe ? 0.98 : 1.95, empe ? 2.2 : 1.92, asp) * zoom;
    const dist = MathUtils.lerp(MathUtils.lerp(longe, fim, ab), junto, pt);
    const elev = MathUtils.lerp(MathUtils.lerp(0.13, 0.2, ab), 0.06, pt);
    const alto = MathUtils.lerp(MathUtils.lerp(-0.04, 0.1, ab), empe ? -0.12 : -0.14, pt);
    cam.position.set(0, alto + Math.sin(elev) * dist, Math.cos(elev) * dist);
    cam.lookAt(0, alto, 0);
    desvia(cam, size, empe ? 0 : -0.15 * (1 - pt), empe ? MathUtils.lerp(MathUtils.lerp(0.085, 0.15, ab), 0.1, pt) : 0);
    cam.updateMatrixWorld();

    // ---------- onde a mão pega, em px ----------
    const naTela = (v: Vector3) => {
      v.project(cam);
      v.x = ((v.x + 1) / 2) * size.width;
      v.y = ((1 - v.y) / 2) * size.height;
      return v;
    };
    m.pedras.forEach((p, i) => {
      naTela(a.v.setFromMatrixPosition(p.matrixWorld));
      s.tela[i].x = a.v.x;
      s.tela[i].y = a.v.y;
      s.tela[i].r = (0.17 / (dist * Math.tan(MathUtils.degToRad(15)))) * (size.height / 2);
    });
    if (aberto && a.cresce > 0.9)
      for (let L = 0; L < 5; L++)
        for (let j = 0; j < PEGA(); j++) {
          naTela(caminho(L, 0.52 + (0.3 * j) / (PEGA() - 1), a.v));
          s.pega[L][j * 2] = a.v.x;
          s.pega[L][j * 2 + 1] = a.v.y;
        }
  });

  return (
    <>
      <spotLight ref={chave} position={[3, 3.6, 4.6]} angle={0.5} penumbra={0.9} intensity={0} color="#ffe3c2" castShadow={!leve} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.015} shadow-radius={5} />
      <pointLight ref={ciano} position={[0.35, -0.45, 1.05]} color={ALMA} intensity={0} distance={3.4} decay={2} />
      <pointLight ref={roda} position={[-0.2, 0.75, 1.0]} color={ALMA} intensity={0} distance={4} decay={2} />
      <Reflexo leve={leve} />
      <primitive object={m.pivo} />
      <primitive object={m.fios} />
      <primitive object={m.sinais} />
      {PEDRAS.map((n, i) => (
        <sprite
          key={n}
          ref={(x) => {
            brilhos.current[i] = x;
          }}
          renderOrder={5}
          visible={false}
        >
          <spriteMaterial map={texHalo} color={ALMA} transparent opacity={0} depthWrite={false} depthTest={false} blending={AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
      <Tampo m={tampo} y={CHAO} />
    </>
  );
}
