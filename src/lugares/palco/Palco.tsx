import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { memo, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { MathUtils, TextureLoader, Vector3, type PerspectiveCamera } from 'three';
import { detectTier } from '../../landing/store';
import { Almas, Fora, Mao, Poeira, Velas } from './Brilhos';
import { Chapa } from './Chapa';
import { cena, misturar, volta, type NomeClima } from './estado';
import { Figuras } from './Figuras';
import { luz } from './luz';
import { Nave } from './Nave';
import { PILARES, RAIO_PILAR, Ronda } from './Ronda';
import { ARTE, carregarSala, QUADRO, QUARTO, type Sala } from './sala';

/** Move a câmera e as luzes. É o único lugar que lê a rolagem e o mouse. */
function Regente({ paredes, climas, aoAprontar }: { paredes: Sala[]; climas: NomeClima[]; aoAprontar: () => void }) {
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
    const rumoDaCena = c.vira;
    const olhar = (cena.olhar = rumoDaCena + aux.giro + aux.mx * 0.075 * balanco);
    const virado = MathUtils.smoothstep(Math.abs(volta(aux.giro)), 0.1, 0.8);

    // a arte cobre a altura da tela; numa tela muito larga, cobre a largura. Em pé, a nave fica no meio
    const escala = Math.max(h / QUADRO.h, w / QUADRO.w) * ARTE.f;
    const cx = MathUtils.lerp(emPe ? 0.5 : 0.62, 0.5, virado);
    const hy = MathUtils.lerp(c.horizonte, 0.27, virado) + (emPe ? 0.17 * (1 - virado) : 0);
    const perto = 0.05;
    // de frente para a cena, ela anda na direção do que a cena mostra. Virada, volta para o meio e chega um pouco perto do que olha: o pilar passa mais rápido que a parede
    const chega = 0.1 * virado;
    const reto = 1 - virado;
    const [seno, cosseno, passo] = [Math.sin(rumoDaCena), Math.cos(rumoDaCena), c.passo * reto];
    const ginga = aux.mx * 0.035 * balanco * reto;
    camera.position.set(ginga * cosseno + passo * seno + Math.sin(olhar) * chega, aux.my * 0.02 * balanco, ginga * seno - passo * cosseno - Math.cos(olhar) * chega);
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
    const nave = 2.3 - 1.02 * Math.max(c.vulto, c.sonata) - 0.95 * Math.max(c.orbe, c.almas) - c.passo;
    let limite = MathUtils.lerp(nave, 1.05, virado);
    if (PILARES.some((p) => Math.abs(volta(p - rumo)) < 0.13)) limite = Math.min(limite, MathUtils.lerp(nave, RAIO_PILAR - 0.2, virado));
    aux.alvo.copy(aux.dir).multiplyScalar(Math.min(alem, Math.max(0.35, limite))).add(camera.position);
    luz.uMaoEm.value.lerp(aux.alvo, 1 - Math.exp(-dt * 12));

    luz.uT.value = cena.reduzido ? 0 : t;
    luz.uDia.value = c.dia;
    luz.uLua.value = c.lua;
    luz.uTampa.value = c.chapa;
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
/** onde começa o céu em cada parede: atrás, a porta está aberta e a claridade vai até o chão */
const CEU = [0.1, -0.1, -0.42, 0.1];

function Sala3D({ base, climas, aoAprontar, baixo }: { base: string; climas: NomeClima[]; aoAprontar: () => void; baixo: boolean }) {
  const cores = useLoader(TextureLoader, LADOS.map((n) => (n ? `${base}/parede-${n}.webp` : `${base}/cor.webp`)));
  const [paredes, setParedes] = useState<Sala[] | null>(null);
  useEffect(() => {
    let vivo = true;
    let minhas: Sala[] = [];
    Promise.all(LADOS.map((n) => carregarSala(`${base}/malha${n ? `-${n}` : ''}.bin`))).then((s) => {
      minhas = s;
      if (vivo) setParedes(s);
      else s.forEach((p) => p.geo.dispose());
    });
    return () => {
      vivo = false;
      minhas.forEach((p) => p.geo.dispose());
    };
  }, [base]);
  if (!paredes) return null;
  return (
    <>
      <Regente paredes={paredes} climas={climas} aoAprontar={aoAprontar} />
      {LADOS.map((n) => (
        <Nave key={n} sala={paredes[n]} cor={cores[n]} giro={n} ceu={CEU[n]} />
      ))}
      <Ronda cor={cores[0]} lateral={cores[1]} />
      <Chapa sala={paredes[1]} />
      <Figuras base={base} />
      <Velas paredes={paredes} />
      <Fora paredes={paredes} />
      <Poeira n={baixo ? 160 : 380} />
      <Almas n={baixo ? 34 : 64} />
      <Mao />
    </>
  );
}

/** memo: a página redesenha a cada cena, e o Canvas reconfigurava tudo junto (um quadro perdido por troca) */
export const Palco = memo(function Palco({ base, climas, aoAprontar, parado }: { base: string; climas: NomeClima[]; aoAprontar: () => void; parado: boolean }) {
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
        <Sala3D base={base} climas={climas} aoAprontar={aoAprontar} baixo={baixo} />
      </Suspense>
    </Canvas>
  );
});
