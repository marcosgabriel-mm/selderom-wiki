import { Environment, Lightformer } from '@react-three/drei';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  CanvasTexture,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  type PointLight,
  type SpotLight,
  type Sprite,
  TextureLoader,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DURACAO, orbe } from './estado';
import { arruma, esmalte, metal, NOMES, pedra, pedraDoMeio, suporte, tampo, VERDE, type Mapas } from './materiais';

const BASE = '/relicario/orbe-verde';
export interface Pecas {
  /** matriz 3x3, por colunas: a pose em que o orbe está na arte da mesa */
  pose: number[];
  pecas: Record<string, { p: number[]; q: number[]; giro?: number }>;
}

type Luzes = Record<'vidro' | 'canal', MeshStandardMaterial[]>;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
/** o medalhão de frente para quem olha */
const PERTO = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(X, Z, new Vector3(0, -1, 0)));
/** aberto, o miolo olha para cima e um pouco para a frente: as pétalas passam por cima das garras */
const ABERTO = new Quaternion().setFromAxisAngle(X, MathUtils.degToRad(24)).multiply(new Quaternion().setFromAxisAngle(Y, MathUtils.degToRad(-60)));
const TG = Math.tan(MathUtils.degToRad(15));

const liso = (x: number) => {
  const k = MathUtils.clamp(x, 0, 1);
  return k * k * k * (k * (k * 6 - 15) + 10);
};
/** trecho [a, b] do relógio da abertura, de 0 a 1 */
const trecho = (a: number, b: number) => liso((orbe.t - a) / (b - a));
const chega = (de: number, para: number, vel: number, dt: number) => MathUtils.damp(de, para, vel, dt);

const brilha = (ms: MeshStandardMaterial[], forca: number) => {
  for (const x of ms) x.emissiveIntensity = forca;
};

function halo() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,255,255,.42)');
  r.addColorStop(0.5, 'rgba(255,255,255,.09)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

export function Orbe({ leve, dados, onPronto }: { leve: boolean; dados: Pecas; onPronto: () => void }) {
  const { gl, camera, scene, size } = useThree();
  const gltf = useLoader(GLTFLoader, `${BASE}/modelo.glb`, (l) => l.setMeshoptDecoder(MeshoptDecoder));
  const texturas = useLoader(TextureLoader, NOMES.map((n) => `${BASE}/${leve ? 'p/' : ''}${n}.webp`));

  const m = useMemo(() => {
    const t: Mapas = Object.fromEntries(NOMES.map((n, i) => [n, texturas[i]]));
    arruma(t, leve ? 4 : 8);
    const casca = pedra(t);
    const metais = { mec: metal(t, 'mec'), med: metal(t, 'med') };
    const pe = suporte(t);
    const mesa = tampo(t);
    const nucleo = pedraDoMeio();
    /** as luzes de cada grupo: o anel acende sozinho */
    const luzes: Record<string, Luzes> = {};
    const raiz = new Group();
    const mundo = new Group();
    const pivos: Record<string, Group> = {};
    const D = new Matrix4();
    for (const no of [...gltf.scene.children]) procura(no);
    function procura(no: Object3D) {
      const d = dados.pecas[no.name];
      if (!d) {
        for (const f of [...no.children]) procura(f);
        return;
      }
      // a compressão embutiu escala e deslocamento na matriz da peça: ficam num grupo por dentro do pivô
      const pivo = new Group();
      pivo.name = no.name;
      pivo.position.fromArray(d.p);
      pivo.quaternion.fromArray(d.q);
      pivo.updateMatrix();
      const dentro = no.clone(true);
      dentro.updateMatrix();
      D.copy(pivo.matrix).invert().multiply(dentro.matrix);
      dentro.matrixAutoUpdate = false;
      dentro.matrix.copy(D);
      pivo.add(dentro);
      pivos[no.name] = pivo;
      const grupo = no.name.startsWith('selo') ? 'selo' : no.name;
      dentro.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const inteiro = (o.material as { name: string }).name;
        const k = inteiro.startsWith('med_') ? 'med' : 'mec';
        const nome = inteiro.replace('med_', '');
        o.castShadow = nome !== 'mesa' && nome !== 'nucleo';
        o.receiveShadow = nome !== 'nucleo';
        if (nome === 'casca') o.material = casca.m;
        else if (nome === 'vidro' || nome === 'canal') {
          luzes[grupo] ??= { vidro: [esmalte(t, 'mec'), esmalte(t, 'med')], canal: [esmalte(t, 'mec'), esmalte(t, 'med')] };
          o.material = luzes[grupo][nome][k === 'mec' ? 0 : 1];
        } else if (nome === 'nucleo') {
          o.material = nucleo;
          nucleo.uniforms.uEscala.value = no.scale.x;
        }
        else if (nome === 'madeira' || nome === 'bronze') o.material = pe;
        else if (nome === 'mesa') o.material = mesa;
        else o.material = metais[k];
      });
      (no.name === 'mesa' || no.name === 'suporte' ? mundo : raiz).add(pivo);
    }
    const giros = Object.fromEntries(Object.entries(pivos).map(([k, v]) => [k, v.quaternion.clone()]));
    const petalas = [0, 1, 2, 3, 4, 5].map((k) => {
      const f = dados.pecas[`petala_${k}`].giro!;
      // no Blender o eixo da dobradiça é (-sen, cos, 0); aqui o y de lá virou -z
      return { eixo: new Vector3(-Math.sin(f), 0, -Math.cos(f)), peca: pivos[`petala_${k}`], selo: pivos[`selo_${k}`] };
    });
    return { casca, nucleo, luzes, raiz, mundo, pivos, giros, petalas, materiais: [casca.m, metais.mec, metais.med, pe, mesa, nucleo, ...Object.values(luzes).flatMap((l) => [...l.vidro, ...l.canal])] };
  }, [gltf, texturas, dados, leve]);

  const foto = useMemo(() => {
    const p = dados.pose;
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(p[0], p[1], p[2]), new Vector3(p[3], p[4], p[5]), new Vector3(p[6], p[7], p[8])));
  }, [dados]);
  const chave = useRef<SpotLight>(null);
  const dentro = useRef<PointLight>(null);
  const embaixo = useRef<PointLight>(null);
  const brilho = useRef<Sprite>(null);
  const alvo = useRef<HTMLElement | null>(null);
  const texHalo = useMemo(halo, []);
  const aux = useRef({ perto: 0, aberto: 0, g: 0, roda: 0, volta: 0, eixo: new Vector3(), p: new Vector3(), v: new Vector3(), q: new Quaternion(), qa: new Quaternion(), vista: { x: -1, y: -1 } });

  useEffect(() => {
    orbe.pose.copy(foto);
    alvo.current = gl.domElement.closest('.rl-palco')!.querySelector('[data-medalhao]');
    let vivo = true;
    // compila com tudo na cena antes de acender a luz: sem engasgo na frente de quem olha
    void gl.compileAsync(scene, camera).then(() => vivo && onPronto());
    return () => {
      vivo = false;
      for (const x of m.materiais) x.dispose();
      texHalo.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m]);

  useFrame((estado, bruto) => {
    const dt = Math.min(bruto, 0.05);
    const tempo = estado.clock.elapsedTime;
    const a = aux.current;
    const aberto = orbe.fase === 'aberto';

    // ---------- o relógio da abertura ----------
    if (aberto) {
      if (orbe.parado) orbe.t = orbe.fechando ? 0 : DURACAO;
      else orbe.t = MathUtils.clamp(orbe.t + dt * (orbe.fechando ? -2.4 : 1), 0, DURACAO);
    }
    const vira = trecho(1.7, 3.7);

    // ---------- a pose ----------
    const alvoPerto = orbe.fase === 'perto' ? 1 : aberto && !orbe.fechando ? 1 - trecho(0.5, 2.2) : 0;
    a.perto = orbe.parado ? alvoPerto : chega(a.perto, alvoPerto, 3.4, dt);
    if (orbe.fase === 'longe' && !orbe.parado) {
      if (!orbe.arrasta) {
        orbe.vx *= Math.exp(-2.6 * dt);
        orbe.vy *= Math.exp(-2.6 * dt);
      }
      a.q.setFromAxisAngle(Y, orbe.vx * dt);
      orbe.pose.premultiply(a.q);
      a.q.setFromAxisAngle(X, orbe.vy * dt);
      orbe.pose.premultiply(a.q).normalize();
    }
    a.qa.copy(orbe.pose);
    if (orbe.fase === 'longe' && !orbe.parado) a.qa.premultiply(a.q.setFromAxisAngle(Y, Math.sin(tempo * 0.35) * 0.05));
    if (a.perto > 0.001 || orbe.fase !== 'longe') a.qa.slerp(PERTO, aberto ? 1 : liso(a.perto));
    if (vira > 0) a.qa.slerp(ABERTO, vira);
    m.raiz.quaternion.copy(a.qa);
    m.raiz.position.y = 0.12 * vira + (vira > 0.99 && !orbe.parado ? Math.sin(tempo * 0.8) * 0.012 : 0);

    // ---------- os anéis ----------
    const alto = 0.36 * trecho(4.6, 7);
    const solta = trecho(6, 7.6);
    a.g += dt;
    (['anel_a', 'anel_b', 'anel_c'] as const).forEach((nome, i) => {
      const anel = orbe.aneis[i];
      if (orbe.naMao !== i) anel.ang = orbe.parado ? anel.alvo : chega(anel.ang, anel.alvo, 16, dt);
      // na mão, o dente puxa um pouco
      const visto = orbe.naMao === i ? MathUtils.lerp(anel.ang, anel.alvo, 0.4) : anel.ang;
      const p = m.pivos[nome];
      p.quaternion.setFromAxisAngle(Y, visto);
      if (solta > 0) {
        // soltos, viram uma esfera armilar em volta da pedra
        const eixo = i === 1 ? Z : X;
        const ang = solta * ([0.95, -1.15, 1.35][i] + Math.sin(a.g * [0.42, 0.55, 0.7][i] + i) * 0.55);
        p.quaternion.premultiply(a.q.setFromAxisAngle(eixo, ang)).premultiply(a.q.setFromAxisAngle(Y, solta * Math.sin(a.g * 0.23 + i) * 0.8));
      }
      p.position.y = 0.868 + alto;
    });
    m.pivos.moldura.position.y = 0.868 + alto;
    m.pivos.nucleo.position.y = 0.818 + alto + 0.05 * solta;
    m.pivos.nucleo.quaternion.setFromAxisAngle(Y, tempo * 0.12 + solta * 2);

    // ---------- as pétalas ----------
    m.petalas.forEach((p, k) => {
      const atraso = k * 0.07;
      const ang = MathUtils.degToRad(5 * trecho(3.7, 4.05) + 69 * trecho(4.4 + atraso, 6.7 + atraso));
      p.peca.quaternion.setFromAxisAngle(p.eixo, ang);
      p.selo.quaternion.copy(p.peca.quaternion);
    });

    // ---------- as engrenagens: o sol puxa, o resto segue a conta dos dentes ----------
    const ritmo = trecho(3.5, 4.6);
    a.roda += dt * (orbe.fechando ? -2.2 : 1) * ritmo * (0.28 + 1.5 * (1 - trecho(6, 7.4)));
    const gira = (nome: string, ang: number) => m.pivos[nome].quaternion.copy(m.giros[nome]).premultiply(a.q.setFromAxisAngle(Y, ang));
    gira('sol', a.roda);
    gira('coroa', (-a.roda * 24) / 60);
    for (let k = 0; k < 3; k++) gira(`planeta_${k}`, (-a.roda * 24) / 18);
    for (let k = 0; k < 6; k++) gira(`pinhao_${k}`, ((a.roda * 24) / 60) * 6);

    // ---------- a luz ----------
    const pulso = 0.5 + 0.5 * Math.sin(tempo * 1.1);
    orbe.acesa = orbe.parado ? 1 : chega(orbe.acesa, 1, 1.1, dt);
    m.casca.u.uTempo.value = tempo;
    m.casca.u.uCorre.value = MathUtils.clamp((orbe.t - 0.35) / 2.9, 0, 1);
    m.casca.u.uRespira.value = (0.42 + 0.16 * pulso) * orbe.acesa * (1 - 0.55 * a.perto);
    m.nucleo.uniforms.uTempo.value = tempo;
    m.nucleo.uniforms.uForca.value = 0.35 + 0.15 * pulso + 0.9 * trecho(4.6, 7);
    ['anel_c', 'anel_b', 'anel_a', 'moldura'].forEach((nome, i) => {
      const l = m.luzes[nome];
      const passou = orbe.passa > i;
      const sob = orbe.sob >= 0 && nome === ['anel_a', 'anel_b', 'anel_c'][orbe.sob];
      brilha(l.canal, chega(l.canal[0].emissiveIntensity, passou ? 2.6 : 0.07, 7, dt));
      brilha(l.vidro, chega(l.vidro[0].emissiveIntensity, (passou && orbe.passa > 1 ? 0.5 : 0.12) + (sob ? 0.2 : 0) + 0.25 * trecho(5, 7), 7, dt));
    });
    const la = trecho(3.4, 4.6);
    brilha(m.luzes.placa.canal, la * (2 + 0.6 * pulso));
    brilha(m.luzes.selo.canal, 2.4 * trecho(5.4, 6.4));
    brilha(m.luzes.selo.vidro, 0.05 + 0.75 * trecho(6, 7.4));
    const eixo = a.eixo;
    eixo.set(0, 1, 0).applyQuaternion(m.raiz.quaternion);
    if (dentro.current) {
      dentro.current.intensity = 1.9 * la;
      dentro.current.position.copy(eixo).multiplyScalar(0.45 + 0.75 * trecho(4.6, 7)).add(m.raiz.position);
    }
    if (embaixo.current) embaixo.current.intensity = (0.55 + 0.2 * pulso + 1.5 * m.casca.u.uCorre.value) * orbe.acesa;
    if (brilho.current) {
      const forca = 0.1 + 0.62 * trecho(5, 7);
      brilho.current.material.opacity = forca * (0.9 + 0.1 * pulso) * orbe.acesa;
      brilho.current.scale.setScalar(0.5 + 1.25 * trecho(5, 7));
      brilho.current.position.copy(eixo).multiplyScalar(0.9 + alto).add(m.raiz.position);
    }
    if (chave.current) {
      const c = chave.current;
      c.intensity = 175 * orbe.acesa;
      c.position.x = chega(c.position.x, 2.9 + orbe.mouse.x * 1.6, 3, dt);
      c.position.y = chega(c.position.y, 4.6 + orbe.mouse.y * 1.1, 3, dt);
    }
    scene.environmentIntensity = 0.75 * orbe.acesa;

    // ---------- a câmera ----------
    const cam = estado.camera as PerspectiveCamera;
    const asp = size.width / size.height;
    const empe = asp < 0.85;
    const cabe = (w: number, h: number) => Math.max(h / TG, w / (TG * asp));
    a.aberto = trecho(1.8, 5);
    const pt = liso(a.perto);
    const zoom = 1 - 0.42 * orbe.zoom;
    const longe = cabe(empe ? 1.2 : 1.9, 1.92) * zoom;
    const largo = cabe(empe ? 1.92 : 2.4, 2.12) * zoom;
    const junto = cabe(0.5, empe ? 0.6 : 0.62);
    let dist = MathUtils.lerp(longe, largo, a.aberto);
    dist = MathUtils.lerp(dist, 0.868 + junto, pt);
    if (!aberto) {
      orbe.volta = chega(orbe.volta, 0, 3, dt);
      orbe.olhar = chega(orbe.olhar, 0, 3, dt);
    }
    a.volta = chega(a.volta, orbe.volta, 8, dt);
    const elev = MathUtils.lerp(MathUtils.lerp(0.1, 0.36, a.aberto) + orbe.olhar, 0, pt);
    const mira = MathUtils.lerp(MathUtils.lerp(-0.3, 0.02, a.aberto), 0, pt);
    cam.position.set(Math.sin(a.volta) * Math.cos(elev) * dist, mira + Math.sin(elev) * dist, Math.cos(a.volta) * Math.cos(elev) * dist);
    cam.lookAt(0, mira, 0);
    // o objeto dá lugar ao texto: de lado no computador, para cima no celular
    const vx = empe ? 0 : -0.15 * (1 - pt) * size.width;
    const vy = empe ? MathUtils.lerp(MathUtils.lerp(0.13, 0.16, a.aberto), 0.05, pt) * size.height : 0;
    if (Math.abs(vx - a.vista.x) > 0.2 || Math.abs(vy - a.vista.y) > 0.2 || cam.view?.fullWidth !== size.width || cam.view?.fullHeight !== size.height) {
      a.vista = { x: vx, y: vy };
      cam.setViewOffset(size.width, size.height, vx, vy, size.width, size.height);
    }
    // o alvo do clique acompanha o medalhão, e some quando ele está de costas
    if (alvo.current && orbe.fase === 'longe') {
      a.p.copy(eixo).multiplyScalar(0.868).add(m.raiz.position);
      const frente = eixo.dot(a.v.copy(cam.position).sub(a.p).normalize());
      a.p.project(cam);
      const d = (0.94 / (2 * TG * (dist - 0.868 * eixo.z))) * size.height;
      alvo.current.hidden = frente < 0.12;
      alvo.current.style.cssText = `width:${d.toFixed(0)}px;height:${d.toFixed(0)}px;transform:translate(${(((a.p.x + 1) / 2) * size.width - d / 2).toFixed(0)}px,${(((1 - a.p.y) / 2) * size.height - d / 2).toFixed(0)}px)`;
    }
  });

  return (
    <>
      <spotLight ref={chave} position={[2.9, 4.6, 4.2]} angle={0.5} penumbra={0.9} intensity={0} color="#ffe3c2" castShadow={!leve} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0003} shadow-normalBias={0.02} shadow-radius={6} />
      <pointLight ref={dentro} color={VERDE} intensity={0} distance={3.2} decay={2} />
      <pointLight ref={embaixo} position={[0.35, -1.02, 0.75]} color={VERDE} intensity={0} distance={2.6} decay={2} />
      <Environment resolution={leve ? 128 : 256} frames={1}>
        <color attach="background" args={['#050607']} />
        <Lightformer form="rect" intensity={5} color="#ffd6a0" position={[4, 5, 3]} scale={[2.2, 3.4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={2.6} color="#b9d4e6" position={[-6, 2.5, -3]} scale={[1.2, 7, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.5} color="#ffe6c4" position={[-4, 1, 5]} scale={[3, 1.2, 1]} target={[0, 0, 0]} />
        <Lightformer form="ring" intensity={1.2} color="#ffd9ad" position={[0, 7, 0]} scale={2.4} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.35} color="#8a6a48" position={[0, -5, 0]} scale={[10, 10, 1]} target={[0, 0, 0]} />
      </Environment>
      <primitive object={m.raiz} />
      <primitive object={m.mundo} />
      <sprite ref={brilho} renderOrder={5}>
        <spriteMaterial map={texHalo} color={VERDE} transparent opacity={0} depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </sprite>
    </>
  );
}
