import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { memo, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { MathUtils, TextureLoader, Vector3, type PerspectiveCamera } from 'three';
import { detectTier } from '../../landing/store';
import type { Casa } from '../casas';
import { banhar, Mao, Poeira, Velas } from './Brilhos';
import { cena, misturar, volta, type Clima } from './estado';
import { luz } from './luz';
import { Nave } from './Nave';
import { PILARES, RAIO_PILAR, Ronda } from './Ronda';
import { ARTE, carregarSala, pisoPerto, QUADRO, QUARTO, type Sala } from './sala';

/** Move a câmera e as luzes. É o único lugar que lê a rolagem e o mouse. */
function Regente({ casa, paredes, climas, aoAprontar }: { casa: Casa; paredes: Sala[]; climas: Clima[]; aoAprontar: () => void }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const aux = useMemo(() => ({ dir: new Vector3(), alvo: new Vector3(0, 0, -1), local: new Vector3(), eixo: new Vector3(0, 1, 0), mx: 0, my: 0, giro: 0, visto: -99, quadros: 0 }), []);
  useFrame(({ size, clock, viewport }, dt0) => {
    const dt = Math.min(dt0, 0.05);
    const t = clock.elapsedTime;
    cena.em += (cena.alvo - cena.em) * (cena.reduzido ? 1 : 1 - Math.exp(-dt * 5.5));
    const c = misturar(climas, cena.em, cena.agora);

    // sem mouse (ou parado há tempo), a luz passeia sozinha
    if (cena.mouse.mexeu) aux.visto = t;
    cena.mouse.mexeu = false;
    const so = t - aux.visto > 7;
    const px = so ? Math.sin(t * 0.31) * 0.34 : cena.mouse.x;
    const py = so ? 0.12 + Math.sin(t * 0.43) * 0.3 : cena.mouse.y;
    const k = 1 - Math.exp(-dt * (so ? 1.4 : 7));
    aux.mx += (px - aux.mx) * k;
    aux.my += (py - aux.my) * k;

    // virar: a câmera gira no meio da roda de pilares, e o mouse sozinho já balança um pouco a sala
    aux.giro += (cena.giro - aux.giro) * (cena.reduzido ? 1 : 1 - Math.exp(-dt * 6.5));
    const { width: w, height: h } = size;
    const emPe = w < h * 0.9;
    // na tela em pé cabe pouco para os lados: balança menos
    const balanco = cena.reduzido ? 0 : emPe ? 0.4 : 1;
    const virado = MathUtils.smoothstep(Math.abs(volta(aux.giro)), 0.1, 0.8);
    // a cena pode olhar para um canto da parede; quem vira para outra a vê de frente
    const mira = c.vira + (emPe ? c.emPe : 0) + cena.desvio;
    const rumoDaCena = mira - (mira - Math.round(mira / QUARTO) * QUARTO) * virado;
    const olhar = (cena.olhar = rumoDaCena + aux.giro + aux.mx * 0.075 * balanco);

    // a arte cobre a altura da tela; numa tela muito larga, cobre a largura. Em pé, a nave fica no meio
    const escala = Math.max(h / QUADRO.h, w / QUADRO.w) * ARTE.f;
    const cx = MathUtils.lerp(emPe ? 0.5 : 0.62, 0.5, virado);
    const hy = MathUtils.lerp(c.horizonte, 0.27, virado) + (emPe ? (0.17 - c.baixa + cena.desce * 0.64) * (1 - virado) : 0) + (700 - paredes[0].arte.fy) / QUADRO.h;
    const perto = 0.05;
    // de frente para a cena, ela anda na direção do que a cena mostra. Virada, volta para o meio e chega um pouco perto do que olha: o pilar passa mais rápido que a parede
    const chega = 0.1 * virado;
    const reto = 1 - virado;
    const [seno, cosseno, passo] = [Math.sin(rumoDaCena), Math.cos(rumoDaCena), (c.passo - (emPe ? c.recua : 0)) * reto * (1 - cena.recuo)];
    const ginga = aux.mx * 0.035 * balanco * reto;
    camera.position.set(ginga * cosseno + passo * seno + Math.sin(olhar) * chega, aux.my * 0.02 * balanco * Math.max(0.1, 1 - cena.desce * 3.2) - c.agacha * reto - cena.desce, ginga * seno - passo * cosseno - Math.cos(olhar) * chega);
    camera.rotation.set(0, -olhar, 0);
    // a projeção é deslocada em vez de a câmera inclinar: as colunas continuam de pé, como na pintura
    const [e, d] = [(-(cx + ginga * 0.5) * w * perto) / escala, ((1 - cx - ginga * 0.5) * w * perto) / escala];
    camera.projectionMatrix.makePerspective(e, d, ((1 - hy) * h * perto) / escala, (-hy * h * perto) / escala, perto, 12);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();

    // a mão com o lampião encosta na parede, mas não passa de quem está de pé no caminho nem do pilar que cruza na frente
    aux.dir.set(aux.mx, aux.my, 0.5).unproject(camera).sub(camera.position).normalize();
    const rumo = Math.atan2(aux.dir.x, -aux.dir.z);
    const lado = Math.round(rumo / QUARTO);
    const parede = paredes[((lado % 4) + 4) % 4];
    aux.local.copy(camera.position).applyAxisAngle(aux.eixo, lado * QUARTO);
    aux.alvo.copy(aux.dir).applyAxisAngle(aux.eixo, lado * QUARTO);
    const alem = parede.toque(aux.local, aux.alvo) * 0.88;
    const nave = casa.livre(c, emPe) - c.passo;
    let limite = MathUtils.lerp(nave, 1.05, virado);
    if (PILARES.some((p) => Math.abs(volta(p - rumo)) < 0.13)) limite = Math.min(limite, MathUtils.lerp(nave, RAIO_PILAR - 0.2, virado));
    aux.alvo.copy(aux.dir).multiplyScalar(Math.min(alem, Math.max(0.35, limite))).add(camera.position);
    luz.uMaoEm.value.lerp(aux.alvo, 1 - Math.exp(-dt * 12));

    luz.uT.value = cena.reduzido ? 0 : t;
    luz.uDia.value = c.dia;
    luz.uLua.value = c.lua;
    luz.uTampa.value = c.tampa;
    luz.uLampioes.value = casa.lampioes ? c.velas : 0;
    luz.uNevoa.value = c.nevoa;
    // com o sol dentro da sala, o lampião empalidece
    luz.uMao.value = c.mao * (1 - 0.65 * luz.uSol.value);
    luz.uTela.value.set(w, h).multiplyScalar(viewport.dpr);
    if (aux.quadros < 4) {
      aux.quadros++;
      cena.aquecendo = aux.quadros < 3;
      if (aux.quadros === 4) aoAprontar();
    }
  });
  return null;
}
const LADOS = [0, 1, 2, 3];

function Sala3D({ base, casa, climas, aoAprontar, baixo }: { base: string; casa: Casa; climas: Clima[]; aoAprontar: () => void; baixo: boolean }) {
  const imagens = useLoader(TextureLoader, [...LADOS.map((n) => (n ? `${base}/parede-${n}.webp` : `${base}/cor.webp`)), ...(casa.lampioes ? LADOS.map((n) => `${base}/luz-${n}.webp`) : [])]);
  const cores = useMemo(() => imagens.slice(0, 4), [imagens]);
  // antes do primeiro quadro: a mistura já sai com os números desta casa
  useMemo(() => {
    cena.agora = { ...climas[0] };
    luz.uBrilho.value = luz.uSol.value = 0;
    luz.uLustre.value.fill(0);
    cena.desvio = cena.recuo = cena.desce = 0;
  }, [casa]); // eslint-disable-line react-hooks/exhaustive-deps
  const [paredes, setParedes] = useState<Sala[] | null>(null);
  useEffect(() => {
    let vivo = true;
    let minhas: Sala[] = [];
    Promise.all(LADOS.map((n) => carregarSala(`${base}/malha${n ? `-${n}` : ''}.bin`))).then((s) => {
      minhas = s;
      if (casa.lampioes) banhar(s, casa.velas, casa.lampioes.lustre);
      if (vivo) setParedes(s);
      else s.forEach((p) => p.geo.dispose());
    });
    return () => {
      vivo = false;
      minhas.forEach((p) => p.geo.dispose());
    };
  }, [base, casa]);
  const pisos = useMemo(() => (casa.piso && paredes ? paredes.map((p) => ({ geo: pisoPerto(p.arte) })) : []), [casa, paredes]);
  useEffect(() => () => pisos.forEach((p) => p.geo.dispose()), [pisos]);
  if (!paredes) return null;
  return (
    <>
      <Regente casa={casa} paredes={paredes} climas={climas} aoAprontar={aoAprontar} />
      {LADOS.map((n) => (
        <Nave key={n} sala={paredes[n]} cor={cores[n]} fogos={imagens[4 + n]} giro={n} ceu={casa.ceu[n]} tinta={casa.tinta} />
      ))}
      {pisos.map((p, n) => (
        <Nave key={n} sala={p} cor={cores[n]} fogos={imagens[4 + n]} giro={n} tinta={casa.tinta} rente />
      ))}
      <Ronda cores={cores} coluna={casa.coluna} />
      <casa.Dentro base={base} paredes={paredes} baixo={baixo} />
      <Velas paredes={paredes} onde={casa.velas} />
      <Poeira n={baixo ? 160 : 380} />
      <Mao />
    </>
  );
}

/** memo: a página redesenha a cada cena, e o Canvas reconfigurava tudo junto (um quadro perdido por troca) */
export const Palco = memo(function Palco({ base, casa, climas, aoAprontar, parado }: { base: string; casa: Casa; climas: Clima[]; aoAprontar: () => void; parado: boolean }) {
  const baixo = useRef(detectTier() === 'low').current;
  return (
    <Canvas
      className="lg-canvas"
      camera={{ manual: true, position: [0, 0, 0] } as never}
      dpr={[1, baixo ? 1.25 : 1.5]}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
      frameloop={parado ? 'never' : 'always'}
      flat
    >
      <color attach="background" args={['#050506']} />
      <Suspense fallback={null}>
        <Sala3D base={base} casa={casa} climas={climas} aoAprontar={aoAprontar} baixo={baixo} />
      </Suspense>
    </Canvas>
  );
});
