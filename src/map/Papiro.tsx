import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Group, Plane, PointLight, Vector2, Vector3, type AmbientLight, type DirectionalLight } from 'three';
import { live } from '../landing/store';
import { sossego } from '../lib/sossego';
import { Arvores } from './maquete/Arvores';
import { acervoDe, compilar } from './maquete/acervo';
import { LUA, medidas } from './maquete/assar';
import { Barcos, Nuvens, Passaros, ponto } from './maquete/Efeitos';
import { Folha } from './maquete/Folha';
import { onda } from './maquete/glsl';
import { carregarPlanta, type PlantaViva } from './planta';

/** O que o scroll da landing manda para cá, lido a cada quadro (0..1 cada). */
export interface PassoPapiro {
  /** o papiro se desenrola */
  abre: number;
  /** a terra sobe do papel */
  ergue: number;
  /** a luz se apaga e os lugares viram rede */
  liga: number;
  /** a mesa cai enquanto os pontos levantam voo */
  solta: number;
}

interface Props {
  /** arte do mapa-múndi (vem do vault) */
  arte: string;
  passo: () => PassoPapiro;
  pinos: { x: number; y: number }[];
  /** onde cada pino está na tela, em px do canvas (x, y, x, y...); NaN enquanto não há mapa */
  tela: Float32Array;
  /** falso: não gasta quadro (fora da tela ou já escondido pelo grafo) */
  ativo: boolean;
}

const NAVIOS: [number, number, number][] = [[560, 900, 0.3], [980, 1000, 3.2], [640, 200, 4.4], [90, 800, 2.4]];
const BANDOS: [number, number, number, number][] = [[1.2, -2.2, 1.5, 1.7], [-4.6, 2.2, 1.4, 1.5], [3.4, 1.4, 1.7, 2.1]];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Espera a rolagem parar para o trabalho que prende a placa. Quem não para nunca só paga a conta a `telas` daqui.
 * O limite é a distância, não o tempo: um prazo de 2,5 s vencia em cima do último jogador e parava a página 0,4 s.
 */
async function pausa(el: Element, telas: number, segue: () => boolean) {
  const longe = () => {
    const r = el.getBoundingClientRect();
    return r.top > innerHeight * telas || r.bottom < -innerHeight * telas;
  };
  while (segue() && longe() && !(await sossego(300)));
}

/** O mapa-múndi da landing: o mesmo papiro e a mesma maquete de /mapa, conduzidos pelo scroll. */
export default function Papiro({ arte, passo, pinos, tela, ativo }: Props) {
  const [planta, setPlanta] = useState<PlantaViva | null>(null);
  const [visivel, setVisivel] = useState(false);
  const tecido = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let vivo = true;
    carregarPlanta('selderom', arte)
      // com a planta na mão a folha já compila o pincel e começa a ser pintada: três telas antes ainda dá tempo
      .then(async (p) => {
        if (tecido.current) await pausa(tecido.current, 3, () => vivo);
        if (vivo) setPlanta(p);
      })
      .catch(() => undefined); // sem o mapa, a seção segue só com a rede
    return () => {
      vivo = false;
    };
  }, [arte]);
  return (
    <Canvas
      ref={tecido}
      className="mundo-papiro"
      // sem isto o canvas só se mede quando a rolagem para por 50 ms: rolando sem parar, ele nascia na chegada
      resize={{ scroll: false, debounce: 0 }}
      camera={{ fov: 34, position: [0, 13, 2], near: 0.1, far: 80 }}
      dpr={Math.min(Math.max(devicePixelRatio || 1, 1), live.tier === 'high' ? 1.25 : 1)}
      gl={{ alpha: true, antialias: true }}
      frameloop={ativo && planta ? 'always' : 'never'}
      style={{ opacity: visivel ? 1 : 0, transition: 'opacity 0.7s' }}
    >
      {planta && <Mesa planta={planta} passo={passo} pinos={pinos} tela={tela} ativo={ativo} aoAprontar={() => setVisivel(true)} />}
    </Canvas>
  );
}

function Mesa({ planta, passo, pinos, tela, ativo, aoAprontar }: { planta: PlantaViva; passo: () => PassoPapiro; pinos: { x: number; y: number }[]; tela: Float32Array; ativo: boolean; aoAprontar: () => void }) {
  const { camera, gl, scene, size } = useThree();
  const acervo = useMemo(() => acervoDe(gl, planta), [gl, planta]);
  const { u, assado } = acervo;
  useMemo(() => {
    const { mx, mz } = medidas(planta);
    u.uMetade.value.set(mx, mz);
    u.uAlcance.value = 10.5;
    u.uCentro.value.set(0.5, -1.5);
    u.uEscala.value = 0.3;
  }, [planta, u]);
  const pes = useMemo(() => pinos.map((p) => ponto(planta, p.x * planta.w, p.y * planta.h)), [pinos, planta]);

  const pronta = useRef(false);
  const naTela = useRef(ativo);
  naTela.current = ativo;
  useEffect(() => {
    let vivo = true;
    const calma = async () => {
      if (!naTela.current) await pausa(gl.domElement, 2, () => vivo && !naTela.current);
      return !vivo ? 'nenhum' : naTela.current ? 'todos' : 'proximo';
    };
    void Promise.all([assado.pronto, compilar(gl, scene, camera, acervo, calma)]).then(() => {
      if (!vivo) return;
      pronta.current = true;
      aoAprontar();
    });
    return () => {
      vivo = false;
      tela.fill(NaN);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acervo, assado, gl, scene, camera, tela]);
  // longe, a folha é pintada sem pressa; com a seção na tela, o visitante já está esperando
  useEffect(() => {
    if (ativo) assado.apressa();
  }, [ativo, assado]);
  useFrame(() => {
    if (pronta.current) gl.render(scene, camera);
  }, 1);

  const mesa = useRef<Group>(null);
  const luz = useRef<PointLight>(null);
  const lua = useRef<DirectionalLight>(null);
  const geral = useRef<AmbientLight>(null);
  const aux = useMemo(() => ({ v: new Vector3(), raio: new Vector2(), chao: new Plane(new Vector3(0, 1, 0), 0), alvo: new Vector3(), olho: new Vector3() }), []);
  // celular em pé: o mapa passa um pouco das bordas em vez de virar uma tira
  const recuo = Math.min(1.9, Math.max(1, 1.42 / (size.width / size.height)));
  // em pé, depois de aberto, a câmera chega mais perto e olha mais de cima: a terra enche a tela
  const emPe = size.width < size.height;

  useFrame((s, dt0) => {
    if (!pronta.current) return;
    const dt = Math.min(dt0, 0.1);
    const { abre, ergue, liga, solta } = passo();
    u.uTempo.value = s.clock.elapsedTime;
    u.uAbre.value = mix(0.03, 1, abre);
    u.uErgue.value = ergue;

    // de cima, com o rolo fechado, até deitar o olhar sobre a terra; virando rede, a câmera sobe de novo
    const k = Math.max(ergue * 0.85 + abre * 0.15 - liga * 0.45, 0);
    const [mx, my] = live.reducedMotion ? [0, 0] : [live.mouse.x, live.mouse.y];
    const perto = emPe ? mix(recuo, 1.22, k) : recuo;
    aux.olho.set(mx * 0.7, mix(15.4, emPe ? 12.2 : 9.6, k) * perto - my * 0.35, mix(3.2, emPe ? 7.4 : 11.4, k) * perto);
    camera.position.lerp(aux.olho, Math.min(1, dt * 6));
    aux.alvo.set(mx * 0.12, 0, mix(0.1, 0.55, k));
    camera.lookAt(aux.alvo);
    camera.updateMatrixWorld();
    if (mesa.current) {
      mesa.current.position.y = -solta * solta * 5;
      mesa.current.rotation.x = -solta * 0.22;
      mesa.current.updateMatrixWorld();
    }

    // o lampião anda com o mouse; parado, fica no meio da mesa
    const apaga = 1 - liga * 0.96;
    aux.raio.set(live.mouse.moved ? mx * 0.8 : 0, live.mouse.moved ? my * 0.8 : 0.1);
    s.raycaster.setFromCamera(aux.raio, camera);
    if (luz.current && s.raycaster.ray.intersectPlane(aux.chao, aux.v)) {
      const f = Math.min(1, dt * 4);
      luz.current.position.x += (aux.v.x - luz.current.position.x) * f;
      luz.current.position.z += (aux.v.z - 0.5 - luz.current.position.z) * f;
      u.uLampiao.value.set(luz.current.position.x, luz.current.position.z);
      const t = s.clock.elapsedTime;
      luz.current.intensity = 74 * apaga * (1 + Math.sin(t * 7.3) * 0.03 + Math.sin(t * 3.1) * 0.045);
    }
    if (lua.current) lua.current.intensity = 1.25 * apaga;
    if (geral.current) geral.current.intensity = 0.62 * apaga;

    pes.forEach((p, i) => {
      aux.v.set(p.x, p.y * onda(u, p.x, p.z), p.z);
      if (mesa.current) aux.v.applyMatrix4(mesa.current.matrixWorld);
      aux.v.project(camera);
      tela[i * 2] = (aux.v.x * 0.5 + 0.5) * size.width;
      tela[i * 2 + 1] = (-aux.v.y * 0.5 + 0.5) * size.height;
    });
  });

  return (
    <>
      <ambientLight ref={geral} color="#d8d2c4" />
      <directionalLight ref={lua} position={[...LUA]} color="#c6cdc8" />
      <pointLight ref={luz} color="#ffcf8f" position={[0, 3.4, 0]} distance={15} decay={1.7} />
      <group ref={mesa} dispose={null}>
        <Folha planta={planta} acervo={acervo} />
        <mesh geometry={acervo.maquete.g} material={acervo.maquete.m} frustumCulled={false} raycast={() => null} />
        <Arvores acervo={acervo} />
        {live.tier === 'high' && (
          <>
            <Nuvens planta={planta} u={u} />
            <Passaros u={u} bandos={BANDOS} />
            <Barcos planta={planta} u={u} tam={1.7} volta={46} pontos={NAVIOS} />
          </>
        )}
      </group>
    </>
  );
}
