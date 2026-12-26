import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, MathUtils, Mesh, Points, Vector3, type PerspectiveCamera, type PointLight, type SpotLight } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { liso, pivos, usaMapas, usaModelo, type Pecas } from '../comum/modelo';
import { cabe, desvia, Reflexo, Tampo, usaPronto, usaTampo } from '../comum/Sala';
import { DURACAO, pedra } from './estado';
import { faiscas, sombra, uniformes, vao, vidro } from './materiais';

const chega = MathUtils.damp;
/** a ponta quase encosta: ela fica em pé sozinha */
const CHAO = -1.095;
const Y = new Vector3(0, 1, 0);

/** as lascas viram uma malha só: o encaixe e a quebra acontecem no shader */
function junta(cena: Parameters<typeof pivos>[0], dados: Pecas) {
  const partes: BufferGeometry[] = [];
  const P = pivos(cena, dados);
  Object.values(P).forEach((pivo, i) => {
    const s = [0, 1, 2, 3].map((k) => {
      const x = Math.sin((i + 1) * (12.9898 + k * 37.7)) * 43758.5453;
      return x - Math.floor(x);
    });
    const meio = pivo.position.clone();
    pivo.position.set(0, 0, 0);
    pivo.updateMatrixWorld(true);
    pivo.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const crua = (o.geometry as BufferGeometry).clone();
      // a compressão guarda inteiros; aqui tudo volta a ser número
      const g = new BufferGeometry();
      for (const nome of ['position', 'normal', 'uv']) {
        const a = crua.getAttribute(nome);
        const k = nome === 'uv' ? 2 : 3;
        const v = new Float32Array(a.count * k);
        for (let j = 0; j < a.count; j++) for (let c = 0; c < k; c++) v[j * k + c] = a.getComponent(j, c);
        g.setAttribute(nome, new BufferAttribute(v, k));
      }
      g.setIndex([...crua.index!.array]);
      g.applyMatrix4(o.matrixWorld);
      const n = g.getAttribute('position').count;
      const corte = (o.material as { name: string }).name === 'corte' ? 1 : 0;
      const m = new Float32Array(n * 3);
      const r = new Float32Array(n * 4);
      for (let j = 0; j < n; j++) {
        meio.toArray(m, j * 3);
        r.set([s[0] - 0.5, s[1] - 0.5, s[2] - 0.5, s[3]], j * 4);
      }
      g.setAttribute('aMeio', new BufferAttribute(m, 3));
      g.setAttribute('aSorte', new BufferAttribute(r, 4));
      g.setAttribute('aCorte', new BufferAttribute(new Float32Array(n).fill(corte), 1));
      partes.push(g);
    });
  });
  return mergeGeometries(partes);
}

export function Pedra({ leve, dados, onPronto }: { leve: boolean; dados: Pecas; onPronto: () => void }) {
  const { size, scene } = useThree();
  const gltf = usaModelo('pedra-negra');
  const t = usaMapas('pedra-negra', ['cristal_normal', 'cristal_sup'], leve);
  const tampo = usaTampo(leve, 0.8, 3.4);
  const m = useMemo(() => {
    const u = uniformes();
    const malha = new Mesh(junta(gltf.scene, dados), vidro(t, u, leve));
    malha.customDepthMaterial = sombra(u);
    malha.castShadow = true;
    malha.frustumCulled = false;
    const po = new BufferGeometry();
    const n = leve ? 90 : 240;
    po.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    po.setAttribute('aS', new BufferAttribute(new Float32Array(n * 4).map(() => Math.random()), 4));
    const pontos = new Points(po, faiscas(u));
    pontos.frustumCulled = false;
    pontos.renderOrder = 4;
    return { u, malha, pontos, buraco: vao(u) };
  }, [gltf, t, dados, leve]);
  const chave = useRef<SpotLight>(null);
  const miolo = useRef<PointLight>(null);
  const buraco = useRef<Mesh>(null);
  const a = useRef({ perto: 0, giro: 0, inclina: 0, olha: 0, olho: { x: 0, y: 0 }, pisca: 3, v: new Vector3(), p: new Vector3(), d: new Vector3(), frente: new Vector3(), lado: new Vector3() }).current;

  usaPronto(onPronto);
  useEffect(
    () => () => {
      m.malha.geometry.dispose();
      m.malha.material.dispose();
      m.malha.customDepthMaterial?.dispose();
      m.pontos.geometry.dispose();
      m.pontos.material.dispose();
      m.buraco.dispose();
    },
    [m],
  );

  useFrame((estado, bruto) => {
    const dt = Math.min(bruto, 0.05);
    const tempo = pedra.parado ? 4 : estado.clock.elapsedTime;
    const u = m.u;
    const aberto = pedra.fase === 'aberto';
    const asp = size.width / size.height;
    const empe = asp < 0.85;

    // ---------- a resposta e a quebra ----------
    if (aberto) {
      if (pedra.parado) pedra.t = pedra.fechando ? 0 : DURACAO;
      else pedra.t = MathUtils.clamp(pedra.t + dt * (pedra.fechando ? -1.9 : 1), 0, DURACAO);
    }
    const abre = liso((pedra.t - 0.25) / 4.1);
    const nasce = liso((pedra.t - 0.5) / 3.6);
    const f = aberto ? 1 - liso(pedra.t / 0.9) * 0.4 : pedra.forca;

    // ---------- o giro na mão ----------
    if (!pedra.arrasta) {
      pedra.vx *= Math.exp(-2.4 * dt);
      pedra.vy *= Math.exp(-2.4 * dt);
      pedra.inclina = chega(pedra.inclina, 0, aberto ? 0 : 1.6, dt);
    }
    pedra.giro += pedra.vx * dt;
    pedra.inclina = MathUtils.clamp(pedra.inclina + pedra.vy * dt, -0.5, 0.85);
    a.giro = chega(a.giro, pedra.giro, 14, dt);
    a.inclina = chega(a.inclina, pedra.inclina, 10, dt);
    const quieta = !pedra.arrasta && Math.abs(pedra.vx) < 0.12;
    pedra.quieta = quieta ? pedra.quieta + dt : 0;

    // ---------- a câmera ----------
    const cam = estado.camera as PerspectiveCamera;
    a.perto = pedra.parado ? (pedra.fase === 'perto' ? 1 : 0) : chega(a.perto, pedra.fase === 'perto' ? 1 : 0, 2.6, dt);
    const pt = liso(a.perto);
    const zoom = 1 - 0.4 * pedra.zoom;
    const longe = cabe(empe ? 1.05 : 1.6, 1.62, asp) * zoom;
    const largo = cabe(empe ? 1.2 : 1.9, 1.95, asp) * zoom;
    let dist = MathUtils.lerp(longe, cabe(0.78, 1.26, asp) * (1 - 0.14 * f), pt);
    dist = MathUtils.lerp(dist, largo, abre);
    const elev = 0.1 + a.inclina + 0.06 * abre;
    const alto = MathUtils.lerp(MathUtils.lerp(-0.02, 0.1, pt), 0.08, abre);
    const treme = pedra.parado ? 0 : f * (1 - abre) * 0.004;
    cam.position.set(Math.sin(tempo * 61) * treme, alto + Math.sin(elev) * dist + Math.sin(tempo * 73) * treme, Math.cos(elev) * dist);
    cam.lookAt(0, alto, 0);
    m.malha.rotation.y = a.giro;
    m.pontos.rotation.y = a.giro;
    const lado = 1 - pt * (1 - abre);
    desvia(cam, size, empe ? 0 : -0.15 * lado, empe ? MathUtils.lerp(0.14, 0.05, pt * (1 - abre)) : 0);

    // ---------- as duas luzes ----------
    // paradas de olhar em quem olha, ou soltas quando a pedra gira
    a.olha = chega(a.olha, pedra.quieta > 1.1 || pedra.fase !== 'longe' ? 1 : 0.0, 1.7, dt);
    a.olho.x = chega(a.olho.x, pedra.mouse.x, 4, dt);
    a.olho.y = chega(a.olho.y, pedra.mouse.y, 4, dt);
    // daqui em diante, no espaço da pedra
    a.frente.copy(cam.position).setY(cam.position.y * 0.35).normalize().applyAxisAngle(Y, -a.giro);
    a.lado.set(a.frente.z, 0, -a.frente.x).normalize();
    const fundo = 0.18 + 0.16 * f;
    const poe = (alvo: Vector3, s: number) => {
      a.v.set(Math.sin(tempo * 0.31 + s) * 0.24, 0.1 + Math.sin(tempo * 0.23 + s * 2.1) * 0.42, Math.cos(tempo * 0.27 + s) * 0.24);
      a.p
        .copy(a.frente)
        .multiplyScalar(fundo)
        .addScaledVector(a.lado, s * 0.115 + a.olho.x * 0.12);
      a.p.y += 0.24 + a.olho.y * 0.16 + s * -0.045;
      alvo.lerpVectors(a.v, a.p, a.olha);
    };
    poe(u.uL1.value, -1);
    poe(u.uL2.value, 1);
    a.pisca -= dt;
    if (a.pisca < 0) a.pisca = 2.6 + Math.random() * 4.5;
    const palpebra = pedra.parado ? 1 : a.pisca < 0.16 ? Math.abs(a.pisca - 0.08) / 0.08 : 1;

    // ---------- o dedo entre as lascas ----------
    a.d.set(pedra.mouse.x, pedra.mouse.y, 0.5).unproject(cam).sub(cam.position).normalize();
    a.p.copy(cam.position).addScaledVector(a.d, (-cam.position.z / Math.min(-0.05, a.d.z)) * 0.86).applyAxisAngle(Y, -a.giro);
    u.uDedo.value.lerp(a.p, 1 - Math.exp(-7 * dt));

    u.uFrente.value.copy(cam.position).setY(cam.position.y - 0.12).normalize().applyAxisAngle(Y, -a.giro);

    // ---------- a luz ----------
    pedra.acesa = pedra.parado ? 1 : chega(pedra.acesa, 1, 1.1, dt);
    const escuro = 1 - 0.9 * liso(pedra.t / 1.3) - 0.45 * f * (aberto ? 0 : 1);
    u.uTempo.value = tempo;
    u.uForca.value = f;
    u.uFenda.value = aberto ? 1 : f * f;
    u.uAbre.value = abre;
    u.uClarao.value = aberto ? 1.4 * Math.exp(-Math.pow((pedra.t - 0.35) / 0.28, 2)) : 0;
    u.uLargo.value = empe ? 0.7 : 1;
    u.uSobe.value = 0.0;
    u.uOlho.value = (0.22 + 0.78 * a.olha) * palpebra * pedra.acesa * (1 + 0.8 * f);
    const b = m.buraco.uniforms;
    b.uNasce.value = nasce * (1 + 0.02 * Math.sin(tempo * 0.7));
    b.uPisca.value = palpebra * liso((pedra.t - 2.6) / 1.2);
    b.uO1.value.set(-0.19 + a.olho.x * 0.12, 0.1 + a.olho.y * 0.1, 0.92 * nasce);
    b.uO2.value.set(0.13 + a.olho.x * 0.12, -0.05 + a.olho.y * 0.1, 1.15 * nasce);
    if (buraco.current) {
      buraco.current.visible = pedra.t > 0.4;
      buraco.current.position.y = 0.12;
    }
    m.pontos.material.uniforms.uPuxa.value = nasce;
    m.pontos.material.uniforms.uTela.value = size.height * estado.gl.getPixelRatio() * 1.9;
    m.pontos.visible = nasce > 0.01;
    if (chave.current) {
      const c = chave.current;
      c.intensity = 165 * pedra.acesa * escuro;
      c.position.set(2.9 + pedra.mouse.x * 1.2, 4.6 + pedra.mouse.y, 4.2);
    }
    if (miolo.current) miolo.current.intensity = 0.5 * f + 5.5 * nasce + 6 * u.uClarao.value;
    scene.environmentIntensity = 0.85 * pedra.acesa * Math.max(0.16, escuro);
  });

  return (
    <>
      <spotLight ref={chave} position={[2.9, 4.6, 4.2]} angle={0.5} penumbra={0.9} intensity={0} color="#ffe3c2" castShadow={!leve} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0003} shadow-normalBias={0.02} shadow-radius={6} />
      <pointLight ref={miolo} position={[0, 0.12, 0]} color="#aebcff" intensity={0} distance={5} decay={2} />
      <Reflexo leve={leve} />
      <primitive object={m.malha} />
      <mesh ref={buraco} material={m.buraco} renderOrder={3} visible={false}>
        <planeGeometry args={[2.3, 2.3]} />
      </mesh>
      <primitive object={m.pontos} />
      <Tampo m={tampo} y={CHAO} />
    </>
  );
}
