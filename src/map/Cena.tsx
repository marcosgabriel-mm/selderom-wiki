import { MapControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, Mesh, Object3D, Plane, PointLight, RingGeometry, ShaderMaterial, SpotLight, Vector2, Vector3 } from 'three';
import type { MapControls as MapControlsImpl } from 'three-stdlib';
import { music } from '../lib/audio';
import { live } from '../landing/store';
import { Arvores } from './maquete/Arvores';
import { Barcos, Caravanas, CriaTrilhas, Fumaca, Nuvens, Passaros, ponto, Tempestade, Trem, Trens, type Emissor } from './maquete/Efeitos';
import { acervoDe, compilar } from './maquete/acervo';
import { LUA, medidas } from './maquete/assar';
import { Folha } from './maquete/Folha';
import { onda, type Uniformes } from './maquete/glsl';
import { LARGURA, type PlantaViva } from './planta';

export interface Pino {
  id: string;
  nome: string;
  sub?: string;
  /** posição sobre a arte, 0..1 */
  x: number;
  y: number;
  nota?: string;
  /** id do mapa para onde este lugar desce */
  mapa?: string;
  destaque?: boolean;
  /** vermelho: o que veio do outro lado do véu */
  misterio?: boolean;
  /** parágrafo do cronista; some se o corte de spoiler for anterior a `sessao` */
  texto?: string;
  sessao?: number;
  /** ids de content/linha-do-tempo.json */
  eventos?: string[];
  /** id em content/lugares.json: dá para entrar */
  lugar?: string;
  /** a posição vem da cena (o dirigível) */
  movel?: boolean;
}

/** como se chega a este mapa: o papiro abre (primeira vez), descendo do mundo ou subindo de uma cidade */
export type Entrada = { tipo: 'papiro' } | { tipo: 'descida' } | { tipo: 'subida'; de: string };
/** como se vai embora dele */
export type Saida = { tipo: 'desce'; para: string } | { tipo: 'sobe' } | { tipo: 'entra'; pino: string } | null;

/** onde cada cidade está de pé no mapa-múndi (px da arte): é para lá que a câmera mergulha */
const NO_MUNDO: Record<string, [number, number]> = { serentia: [930, 278], mirlana: [880, 708], cratera: [1118, 322] };

interface Props {
  planta: PlantaViva;
  cidade: boolean;
  pinos: Pino[];
  escolhido: string | null;
  sobre: string | null;
  onEscolher: (id: string | null) => void;
  onSobre: (id: string | null) => void;
  /** camada DOM com um botão por pino (data-id) */
  rotulos: RefObject<HTMLDivElement | null>;
  /** o lampião projeta sombra (sai quando o FPS não aguenta) */
  sombra: boolean;
  entrada: Entrada;
  saida: Saida;
  /** primeiro quadro desenhado: a névoa pode sair da frente */
  onPronta: () => void;
  editar: boolean;
  onPonto: (x: number, y: number) => void;
}

const coarse = matchMedia('(pointer: coarse)').matches;
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const ABRE = 2; // s para o papiro abrir
const ERGUE = 2.6; // s para a maquete subir

/** x, z, altura, raio do voo */
const BANDOS: [number, number, number, number][] = [[1.2, -2.2, 1.5, 1.7], [-4.6, 2.2, 1.4, 1.5], [3.4, 1.4, 1.7, 2.1], [-0.6, 4.4, 1.2, 1.3]];
const NAVIOS: [number, number, number][] = [[560, 900, 0.3], [1290, 960, 1.6], [980, 1000, 3.2], [640, 200, 4.4], [1000, 150, 0.9], [90, 800, 2.4], [330, 1130, 5]];

/** A mesa no escuro: um papiro que se abre, a terra que sobe dele e o lampião na mão de quem olha. */
export function Cena({ planta, cidade, pinos, escolhido, sobre, onEscolher, onSobre, rotulos, sombra, entrada, saida, onPronta, editar, onPonto }: Props) {
  const { camera, gl, size, scene } = useThree();
  // em desenvolvimento, ou com ?medir: deixa os scripts de medição alcançarem a cena
  if (import.meta.env.DEV || location.search.includes('medir')) Object.assign(window, { __cena: { scene, gl, camera } });
  const alto = live.tier === 'high';
  const controles = useRef<MapControlsImpl>(null);
  const luz = useRef<SpotLight & PointLight>(null);
  const mira = useMemo(() => new Object3D(), []);
  const acervo = useMemo(() => acervoDe(gl, planta), [gl, planta]);
  const { u, assado } = acervo;
  const { maquete } = planta;
  const cratera = planta.id === 'cratera';

  // nada é desenhado até os shaders compilarem (em paralelo, sem travar a página) e a folha estar pintada
  const pronta = useRef(false);
  useEffect(() => {
    let vivo = true;
    assado.apressa();
    void Promise.all([assado.pronto, compilar(gl, scene, camera, acervo)]).then(() => {
      if (vivo) pronta.current = true;
    });
    return () => {
      vivo = false;
    };
  }, [acervo, assado, gl, scene, camera]);
  useFrame(() => {
    if (pronta.current) gl.render(scene, camera);
  }, 1);

  const { mx, mz } = medidas(planta);
  const h = planta.prof;
  // tela em pé: recua para a folha caber melhor
  const recuo = Math.min(1.75, Math.max(1, 1.55 / (size.width / size.height)));

  /** onde cada pino encosta (pé) e onde fica o rótulo (topo) */
  const lugares = useMemo(() => {
    const m = new Map<string, { pe: Vector3; topo: Vector3 }>();
    for (const p of pinos) {
      const [x, y] = [p.x * planta.w, p.y * planta.h];
      const pe = ponto(planta, x, y);
      const alt = cidade ? maquete.topo.get(p.id) : undefined;
      const topo = pe.clone().setY(alt !== undefined ? alt + 0.28 : Math.max(0, pe.y) + (p.destaque ? 1.25 : 0.8));
      m.set(p.id, { pe, topo });
    }
    return m;
  }, [pinos, planta, maquete, cidade]);

  // ---------------------------------------------- abertura e voo
  const tempo = useRef(live.reducedMotion ? 99 : 0);
  const soou = useRef({ abre: false, ergue: false });
  const voo = useRef<{ de: Vector3; para: Vector3; alvoDe: Vector3; alvoPara: Vector3; t: number; dur: number; curva: (t: number) => number } | null>(null);
  // em pé, a câmera olha mais de cima e chega perto: a terra enche a tela em vez de virar uma tira
  const emPe = size.width < size.height * 0.8;
  const casa = useMemo(() => {
    // a cratera é um buraco: só de cima, e de perto, se vê o fundo
    if (cratera) return emPe ? { pos: new Vector3(0.1, 12.4, 5.4), alvo: new Vector3(0.1, -0.8, -0.2) } : { pos: new Vector3(0.1, 8.2 * recuo, 5.6 * recuo), alvo: new Vector3(0.1, -0.9, -0.1) };
    if (cidade) return emPe ? { pos: new Vector3(0.25, 11.4, 7.6), alvo: new Vector3(0.25, 0, 0.35) } : { pos: new Vector3(0.6, 6.6 * recuo, 8.4 * recuo), alvo: new Vector3(0.25, 0, 0.35) };
    return emPe ? { pos: new Vector3(0.9, 14.6, 9.4), alvo: new Vector3(0.9, 0, 0.5) } : { pos: new Vector3(0, 8.8 * recuo, 10.6 * recuo), alvo: new Vector3(0, 0, 0.7) };
  }, [cidade, cratera, recuo, emPe]);
  const voar = (para: Vector3, alvoPara: Vector3, dur: number, curva = io) => {
    const c = controles.current;
    if (!c) return;
    if (live.reducedMotion) {
      camera.position.copy(para);
      c.target.copy(alvoPara);
      c.update();
      return;
    }
    voo.current = { de: camera.position.clone(), para, alvoDe: c.target.clone(), alvoPara, t: 0, dur, curva };
    // no voo a câmera pode passar dos limites de quem está só olhando
    c.minDistance = 0.1;
    c.maxDistance = 90;
  };
  const limites = () => {
    const c = controles.current;
    if (!c) return;
    c.minDistance = cidade ? 1.5 : 2.4;
    c.maxDistance = (cidade ? 14 : 18) * recuo;
  };
  const noMundo = (id: string) => {
    const [x, y] = NO_MUNDO[id] ?? [planta.w / 2, planta.h / 2];
    return ponto(planta, x, y);
  };

  useEffect(() => {
    u.uMetade.value.set(mx, mz);
    u.uAlcance.value = cidade ? 8.5 : 10.5;
    u.uEscala.value = cidade ? 1 : 0.3;
    u.uCentro.value.set(cidade ? 0.6 : 0.5, cidade ? 1 : -1.5);
    if (entrada.tipo === 'papiro') {
      tempo.current = live.reducedMotion ? 99 : 0;
      soou.current = { abre: false, ergue: false };
      camera.position.set(0, 11.5 * recuo, 1.6 * recuo);
      controles.current?.target.set(0, 0, 0);
      voar(casa.pos.clone(), casa.alvo.clone(), ABRE + ERGUE * 0.8);
    } else {
      // sem papiro: a cidade (ou o mundo) já está de pé quando a névoa abre
      tempo.current = 99;
      soou.current = { abre: true, ergue: true };
      if (entrada.tipo === 'descida') {
        camera.position.set(casa.alvo.x, 21 * recuo, casa.alvo.z + 2.4);
        controles.current?.target.copy(casa.alvo);
      } else {
        const em = noMundo(entrada.de);
        camera.position.set(em.x, em.y + 1.1, em.z + 0.7);
        controles.current?.target.copy(em);
      }
      voar(casa.pos.clone(), casa.alvo.clone(), 2.8, (t) => 1 - (1 - t) ** 3.2);
    }
    gl.shadowMap.autoUpdate = false;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
    // a abertura roda uma vez por mapa
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planta]);

  useEffect(() => {
    const c = controles.current;
    if (!c || !saida) return;
    c.enabled = false;
    const mergulho = (t: number) => t ** 2.4;
    if (saida.tipo === 'desce') {
      const em = noMundo(saida.para);
      voar(new Vector3(em.x, em.y + 0.55, em.z + 0.5), em, 1.5, mergulho);
    } else if (saida.tipo === 'entra') {
      // rente ao chão, na direção da porta
      const { pe } = lugares.get(saida.pino)!;
      voar(new Vector3(pe.x, pe.y + 0.24, pe.z + 0.5), pe.clone().setY(pe.y + 0.2), 1.5, mergulho);
    } else voar(new Vector3(c.target.x, 26 * recuo, c.target.z + 3), c.target.clone(), 1.5, mergulho);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saida]);

  const ancora = useMemo(() => new Vector3(), []);
  useEffect(() => {
    u.uMarco.value = maquete.indice.get(escolhido ?? '') ?? maquete.indice.get(sobre ?? '') ?? -1;
  }, [escolhido, sobre, maquete, u]);
  // o azul vai para o lugar sob o mouse; sem mouse em nada, fica no escolhido
  const focado = useRef<{ x: number; z: number } | null>(null);
  useEffect(() => {
    const id = [sobre, escolhido].find((k) => k && lugares.has(k) && !pinos.find((p) => p.id === k)?.movel);
    focado.current = id ? lugares.get(id)!.pe : null;
    if (id) u.uFoco.value.set(lugares.get(id)!.pe.x, lugares.get(id)!.pe.z, cidade ? 0.55 : 0.95, u.uFoco.value.w * 0.3);
    // a cratera responde em sangue, como o pino dela
    if (id) u.uCorFoco.value.set(pinos.find((p) => p.id === id)?.misterio ? '#ff5a4f' : '#37f8fb');
  }, [sobre, escolhido, lugares, pinos, cidade, u]);
  const pulso = useRef(9);
  useEffect(() => {
    const l = escolhido ? lugares.get(escolhido) : null;
    if (!l) return;
    const movel = pinos.find((p) => p.id === escolhido)?.movel;
    const alvo = movel ? ancora.clone() : l.pe.clone();
    const perto = cidade ? 2.9 : 4.1;
    // nas cidades mira o meio do prédio
    const y = movel ? Math.max(alvo.y, 0) : cidade ? alvo.y + ((maquete.topo.get(escolhido!) ?? alvo.y) - alvo.y) * 0.45 : Math.max(alvo.y, 0);
    // num desktop a ficha fica à direita: o lugar escolhido vai um pouco para a esquerda
    const lado = size.width > 860 ? perto * 0.2 : 0;
    const desce = size.width > 860 ? 0 : perto * 0.32;
    alvo.set(alvo.x + lado, y, alvo.z + desce);
    // se o terreno tapa a vista (a parede da cratera), a câmera sobe até enxergar o lugar
    const longe = perto * recuo ** 0.5;
    const mirante = [[0.74, 1], [0.95, 0.8], [1.1, 0.5], [1.2, 0.16]].map(([sobe, tras]) => new Vector3(0, longe * sobe, longe * tras));
    const pe = l.pe;
    const livre = (d: Vector3) => ![0.15, 0.3, 0.45, 0.6, 0.75].some((t) => planta.altura((pe.x + d.x * t) / planta.u + planta.w / 2, (pe.z + d.z * t) / planta.u + planta.h / 2) > pe.y + d.y * t + 0.05);
    voar(alvo.clone().add((movel ? undefined : mirante.find(livre)) ?? mirante[movel ? 0 : 3]), alvo, 1.7);
    u.uPulso.value.set(movel ? ancora.x : l.pe.x, movel ? ancora.z : l.pe.z, 0, 1);
    pulso.current = 0;
    music.varredura();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [escolhido]);

  useEffect(() => {
    const c = controles.current;
    if (!c) return;
    const parar = () => {
      voo.current = null;
      limites();
    };
    c.addEventListener('start', parar);
    return () => c.removeEventListener('start', parar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------- quadro
  const aux = useMemo(() => ({ raio: new Vector2(), chao: new Plane(new Vector3(0, 1, 0), -0.12), alvo: new Vector3(0, 0, 0), ultima: new Vector3(99, 0, 0), passo: 2, assentou: false }), []);
  const quadros = useRef(0);
  const altLuz = cidade ? 2.5 : 3.6;
  useFrame((s, dt0) => {
    const dt = Math.min(dt0, 0.1);
    if (!pronta.current) return;
    // avisa no terceiro quadro: o primeiro ainda monta o mapa de sombra
    if (quadros.current < 3 && ++quadros.current === 3) onPronta();
    const c = controles.current;
    u.uTempo.value = s.clock.elapsedTime;

    tempo.current += dt;
    const t = tempo.current;
    if (t > 0.15 && !soou.current.abre) (soou.current.abre = true), music.desenrola();
    if (t > ABRE * 0.8 && !soou.current.ergue) (soou.current.ergue = true), music.ergue();
    u.uAbre.value = 0.02 + 0.98 * io(Math.min(1, Math.max(0, (t - 0.15) / ABRE)));
    const e = Math.min(1, Math.max(0, (t - ABRE * 0.8) / ERGUE));
    u.uErgue.value = e;

    pulso.current += dt;
    const f = pulso.current;
    u.uPulso.value.z = f * 4.6;
    u.uPulso.value.w = f < 3 ? Math.exp(-f * 1.5) * Math.min(1, f * 6) : 0;

    const foco = u.uFoco.value;
    foco.w += ((focado.current ? 1 : 0) - foco.w) * Math.min(1, dt * 6);

    if (voo.current && c) {
      const v = voo.current;
      v.t += dt / v.dur;
      const k = v.curva(Math.min(1, v.t));
      camera.position.lerpVectors(v.de, v.para, k);
      c.target.lerpVectors(v.alvoDe, v.alvoPara, k);
      c.update();
      if (v.t >= 1) {
        voo.current = null;
        if (!saida) limites();
      }
    }
    if (c) {
      c.target.x = Math.max(-LARGURA / 2, Math.min(LARGURA / 2, c.target.x));
      c.target.z = Math.max(-h / 2, Math.min(h / 2, c.target.z));
    }

    // o lampião segue o mouse sobre a mesa
    aux.raio.set(live.mouse.x, live.mouse.y);
    s.raycaster.setFromCamera(aux.raio, camera);
    if (s.raycaster.ray.intersectPlane(aux.chao, aux.alvo)) {
      u.uMouse.value.set(cidade && !coarse ? aux.alvo.x : 99, aux.alvo.z);
      aux.alvo.x = Math.max(-mx, Math.min(mx, aux.alvo.x));
      aux.alvo.z = Math.max(-mz, Math.min(mz, aux.alvo.z));
    }
    const l = luz.current;
    if (l) {
      const k = Math.min(1, dt * 5);
      l.position.x += (aux.alvo.x + 0.35 - l.position.x) * k;
      l.position.z += (aux.alvo.z - 0.55 - l.position.z) * k;
      l.position.y = altLuz;
      mira.position.set(l.position.x - 0.35, 0, l.position.z + 0.55);
      mira.updateMatrixWorld();
      u.uLampiao.value.set(mira.position.x, mira.position.z);
      const tt = s.clock.elapsedTime;
      l.intensity = (cratera ? 92 : cidade ? 58 : 74) * (1 + Math.sin(tt * 7.3) * 0.03 + Math.sin(tt * 3.1) * 0.045);
      // a sombra só é refeita quando algo mudou de lugar
      // com a terra subindo tudo se mexe junto: um quadro em cada três basta, e a abertura pesa bem menos
      const subindo = e < 1 || u.uAbre.value < 1;
      if (subindo ? ++aux.passo % 3 === 0 : aux.assentou || aux.ultima.distanceToSquared(l.position) > 4e-4) {
        gl.shadowMap.needsUpdate = true;
        aux.ultima.copy(l.position);
      }
      aux.assentou = subindo;
    }
  });

  const emissores = useMemo<Emissor[]>(() => {
    const lista: Emissor[] = [];
    const chamine = (x: number, y: number, alt: number, sobe: number, tam: number, forca: number) =>
      lista.push({ em: ponto(planta, x, y, alt), cor: '#8d8981', sobe, tam, vento: [0.5, -0.16], forca });
    if (planta.id === 'mirlana') {
      chamine(742, 454, 60, 1.5, 0.15, 0.34);
      chamine(760, 457, 52, 1.3, 0.13, 0.3);
      chamine(771, 431, 44, 1.2, 0.12, 0.26);
      chamine(926, 184, 17, 0.7, 0.13, 0.3);
      chamine(978, 423, 34, 0.55, 0.055, 0.3);
      chamine(838, 542, 27, 0.5, 0.05, 0.3);
      lista.push({ em: ponto(planta, 505, 468, 112), cor: '#a6a29a', sobe: 0.22, tam: 0.42, vento: [0, 0], forca: 0.2, anel: 0.5 });
    } else if (planta.id === 'serentia') {
      chamine(633, 267, 28, 0.5, 0.05, 0.3);
      chamine(269, 465, 34, 0.7, 0.06, 0.34);
      chamine(748, 380, 34, 0.5, 0.05, 0.2);
    } else {
      lista.push({ em: ponto(planta, 1250, 186, 6), cor: '#d8d2c0', sobe: 1.5, tam: 0.62, vento: [-0.5, -0.45], forca: 0.4 });
      lista.push({ em: ponto(planta, 598, 782, 6), cor: '#8d8981', sobe: 0.8, tam: 0.22, vento: [0.5, -0.3], forca: 0.36 });
      // a ponte de Krondur, que ninguém consertou
      lista.push({ em: ponto(planta, 892, 756, 3), cor: '#4a4540', sobe: 0.6, tam: 0.12, vento: [0.4, -0.2], forca: 0.3 });
      lista.push({ em: ponto(planta, 475, 545, 10), cor: '#5f8f7c', sobe: 0.25, tam: 0.7, vento: [0, 0], forca: 0.12, anel: 0.7 });
      lista.push({ em: ponto(planta, 380, 500, 10), cor: '#3a3230', sobe: 0.3, tam: 0.9, vento: [0, 0], forca: 0.22, anel: 1.2 });
      lista.push({ em: ponto(planta, 1118, 322, 14), cor: '#6e2420', sobe: 1.3, tam: 0.5, vento: [0.3, -0.2], forca: 0.2 });
      lista.push({ em: ponto(planta, 290, 235, 20), cor: '#d8d6cc', sobe: 0.3, tam: 0.55, vento: [0, 0], forca: 0.13, anel: 1 });
    }
    return lista;
  }, [planta]);

  const pousada = lugares.get('pousada');
  const temDirigivel = pinos.some((p) => p.id === 'cria-trilhas');

  return (
    <>
      <fog attach="fog" args={['#050506', 13 * recuo, 30 * recuo]} />
      <group dispose={null}>
      <ambientLight intensity={cratera ? 0.36 : cidade ? 0.31 : 0.3} color="#c9d4d6" />
      <directionalLight position={[...LUA]} intensity={cratera ? 0.8 : cidade ? 0.5 : 0.95} color="#aebfc4" />
      {alto ? (
        <spotLight
          ref={luz}
          color="#ffcf8f"
          target={mira}
          angle={1.12}
          penumbra={1}
          distance={cidade ? 11 : 13}
          decay={1.75}
          castShadow={sombra}
          shadow-mapSize={[1024, 1024]}
          shadow-camera-near={0.4}
          shadow-camera-far={12}
          shadow-bias={-0.0005}
          shadow-normalBias={0.018}
        />
      ) : (
        <pointLight ref={luz} color="#ffcf8f" distance={cidade ? 9 : 11} decay={1.75} />
      )}
      <primitive object={mira} />

      <Folha
        planta={planta}
        acervo={acervo}
        onClick={(e, x, y) => {
          if (e.delta > 4) return; // foi arrasto
          if (editar) onPonto(Number((x / planta.w).toFixed(3)), Number((y / planta.h).toFixed(3)));
          else onEscolher(null);
        }}
      />
      <mesh geometry={acervo.maquete.g} material={acervo.maquete.m} customDepthMaterial={acervo.maquete.d} castShadow receiveShadow frustumCulled={false} raycast={() => null} />
      <Arvores acervo={acervo} />
      <Fumaca emissores={emissores} u={u} />
      {planta.id === 'mirlana' && (
        <>
          <Trem planta={planta} u={u} />
          <Barcos planta={planta} u={u} pontos={[[726, 553, 0.4], [622, 590, 2.2], [842, 150, 1.2]]} />
          {temDirigivel && <CriaTrilhas planta={planta} u={u} ancora={ancora} destaque={escolhido === 'cria-trilhas' || sobre === 'cria-trilhas'} />}
          {pousada && <Tempestade em={ponto(planta, 968, 424)} ativa={escolhido === 'pousada'} u={u} />}
        </>
      )}
      {!cidade && (
        <>
          <Nuvens planta={planta} u={u} />
          <Caravanas planta={planta} u={u} />
          <Trens planta={planta} u={u} />
          <Passaros u={u} bandos={BANDOS} />
          <Barcos planta={planta} u={u} tam={1.7} volta={46} pontos={NAVIOS} />
        </>
      )}
      {planta.id === 'serentia' && <Barcos planta={planta} u={u} pontos={[[660, 262, 0.5], [560, 560, 1.4]]} />}

      {pinos
        .filter((p) => !p.movel)
        .map((p) => (
          <Marca
            key={p.id}
            pino={p}
            pe={lugares.get(p.id)!.pe}
            topo={lugares.get(p.id)!.topo}
            predio={maquete.indice.has(p.id) && cidade}
            ativo={p.id === escolhido || p.id === sobre}
            u={u}
            onEscolher={onEscolher}
            onSobre={onSobre}
          />
        ))}
      <Rotulador pinos={pinos} lugares={lugares} ancora={ancora} escolhido={escolhido} sobre={sobre} camada={rotulos} u={u} />

      <MapControls
        ref={controles}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={cidade ? 1.5 : 2.4}
        maxDistance={(cidade ? 14 : 18) * recuo}
        minPolarAngle={0.12}
        maxPolarAngle={1.3}
        screenSpacePanning={false}
        domElement={gl.domElement}
      />
      </group>
    </>
  );
}

// as mesmas formas servem a todos os pinos de todos os mapas (cada um só as estica)
const HASTE = [new CylinderGeometry(0.008, 0.012, 1, 8, 1, true), new CylinderGeometry(0.008, 0.03, 1, 8, 1, true)];
const ANEL = new RingGeometry(0.16, 0.18, 40);
const ALVO = new CylinderGeometry(1, 1, 1, 8);

/** Haste de luz do lugar. No mundo sai do chão; na cidade, do telhado. */
function Marca({ pino, pe, topo, predio, ativo, u, onEscolher, onSobre }: { pino: Pino; pe: Vector3; topo: Vector3; predio: boolean; ativo: boolean; u: Uniformes; onEscolher: (id: string) => void; onSobre: (id: string | null) => void }) {
  const misterio = !!pino.misterio;
  const cor = misterio ? '#ff5a4f' : '#ffd9a0'; // luz de lampião em repouso; azul só sob o mouse
  const y0 = predio ? topo.y - 0.26 : pe.y;
  const alt = topo.y - y0;
  const haste = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uCor: { value: new Color(cor) }, uCorAtiva: { value: new Color(misterio ? '#ff5a4f' : '#37f8fb') }, uTempo: u.uTempo, uAtivo: { value: 0 }, uVivo: { value: 0 } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uCor, uCorAtiva; uniform float uTempo, uAtivo, uVivo; varying vec2 vUv;
          void main(){
            float sobe = step(vUv.y, uVivo);
            float conta = smoothstep(0.93, 1.0, 1.0 - abs(fract(vUv.y - uTempo * 0.35) - 0.5) * 2.0);
            float a = pow(1.0 - vUv.y, 1.1) * 0.6 + 0.10 + conta * 0.4;
            gl_FragColor = vec4(mix(uCor * 0.8, uCorAtiva * 2.0, uAtivo), a * sobe * (0.34 + uAtivo * 0.66));
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      }),
    [cor, misterio, u],
  );
  const anel = useRef<Mesh>(null);
  useFrame((s) => {
    const vivo = Math.max(0, onda(u, pe.x, pe.z) * 1.6 - 0.6);
    haste.uniforms.uVivo.value = vivo;
    const a = haste.uniforms.uAtivo;
    a.value += ((ativo ? 1 : 0) - a.value) * 0.12;
    if (anel.current) {
      const t = (s.clock.elapsedTime * 0.5 + pe.x) % 1;
      anel.current.scale.setScalar(0.35 + t * (pino.destaque || ativo ? 1.4 : 0.85));
      (anel.current.material as unknown as { opacity: number }).opacity = (1 - t) * (ativo ? 0.6 : 0.28) * vivo;
      (anel.current.material as unknown as { color: Color }).color.set(ativo && !misterio ? '#37f8fb' : cor);
    }
  });
  const raio = predio ? 0.3 : 0.26;
  return (
    <group position={[pe.x, y0, pe.z]}>
      <mesh position-y={alt / 2} scale-y={alt} geometry={HASTE[predio ? 0 : 1]} material={haste} raycast={() => null} />
      {!predio && (
        <mesh ref={anel} geometry={ANEL} rotation-x={-Math.PI / 2} position-y={0.03} raycast={() => null}>
          <meshBasicMaterial color={cor} transparent blending={AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      {/* alvo de clique generoso, do chão ao telhado */}
      <mesh
        visible={false}
        geometry={ALVO}
        scale={[raio, topo.y - pe.y + 0.1, raio]}
        position-y={(topo.y + pe.y) / 2 - y0}
        onPointerOver={(e) => {
          e.stopPropagation();
          onSobre(pino.id);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          onSobre(null);
          document.body.style.cursor = '';
        }}
        onClick={(e) => {
          if (e.delta > 4) return;
          e.stopPropagation();
          onEscolher(pino.id);
        }}
      />
    </group>
  );
}

/** Leva os botões da camada DOM até os lugares e esconde os que se atropelam (vence quem importa mais). */
function Rotulador({ pinos, lugares, ancora, escolhido, sobre, camada, u }: { pinos: Pino[]; lugares: Map<string, { pe: Vector3; topo: Vector3 }>; ancora: Vector3; escolhido: string | null; sobre: string | null; camada: RefObject<HTMLDivElement | null>; u: Uniformes }) {
  const v = useMemo(() => new Vector3(), []);
  const medidasRef = useRef(new Map<string, [number, number]>());
  useFrame(({ camera, size }) => {
    const pai = camada.current;
    if (!pai) return;
    const itens = pinos.map((p) => {
      const l = lugares.get(p.id)!;
      const em = p.movel ? ancora : l.topo;
      v.copy(em).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      const vivo = onda(u, l.pe.x, l.pe.z) > 0.85 && v.z < 1 && x > 0 && x < size.width && y > 50 && y < size.height + 20;
      return { p, x, y, vivo, ordem: (p.id === escolhido ? 100 : p.id === sobre ? 90 : 0) + (p.destaque ? 10 : 0) - v.z };
    });
    itens.sort((a, b) => b.ordem - a.ordem);
    const postos: [number, number, number, number][] = [];
    for (const { p, x: px, y, vivo } of itens) {
      const el = pai.querySelector<HTMLElement>(`[data-id="${p.id}"]`);
      if (!el) continue;
      let m = medidasRef.current.get(p.id);
      // o aceso ganha a segunda linha e precisa de mais espaço; ele é o primeiro da lista, então a leitura não força layout de novo
      const aceso = p.id === escolhido || p.id === sobre;
      if (aceso) m = [el.offsetWidth, el.offsetHeight];
      else if (!m || !m[0]) medidasRef.current.set(p.id, (m = [el.offsetWidth, 26]));
      // perto da borda o nome escorrega para dentro, em vez de sair cortado
      const x = Math.min(size.width - m[0] / 2 - 8, Math.max(m[0] / 2 + 8, px));
      const cx: [number, number, number, number] = [x - m[0] / 2 - 4, y - m[1] - 4, x + m[0] / 2 + 4, y + 2];
      const bate = postos.some((q) => cx[0] < q[2] && cx[2] > q[0] && cx[1] < q[3] && cx[3] > q[1]);
      const ve = vivo && !bate;
      if (ve) postos.push(cx);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      el.classList.toggle('is-off', !ve);
      el.tabIndex = ve ? 0 : -1;
    }
  });
  return null;
}
