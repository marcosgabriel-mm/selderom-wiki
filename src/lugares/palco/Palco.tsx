import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { memo, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { TextureLoader, Vector3, type PerspectiveCamera } from 'three';
import { detectTier } from '../../landing/store';
import { Almas, Fora, Mao, Poeira, Velas } from './Brilhos';
import { cena, misturar, type NomeClima } from './estado';
import { Figuras } from './Figuras';
import { luz } from './luz';
import { Nave } from './Nave';
import { ARTE, carregarSala, type Sala } from './sala';

/** Move a câmera e as luzes. É o único lugar que lê a rolagem e o mouse. */
function Regente({ sala, climas, aoAprontar }: { sala: Sala; climas: NomeClima[]; aoAprontar: () => void }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const aux = useMemo(() => ({ dir: new Vector3(), alvo: new Vector3(0, 0, -1), mx: 0, my: 0, visto: -99, quadros: 0 }), []);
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

    // a arte cobre a altura da tela; numa tela muito larga, cobre a largura. Em pé, a nave fica no meio
    const { width: w, height: h } = size;
    const emPe = w < h * 0.9;
    const escala = Math.max(h / ARTE.h, w / (ARTE.w * 2.5)) * ARTE.f;
    const cx = emPe ? 0.5 : 0.62;
    const hy = c.horizonte + (emPe ? 0.17 : 0);
    const perto = 0.05;
    const balanco = cena.reduzido ? 0 : 1;
    camera.position.set(aux.mx * 0.035 * balanco, aux.my * 0.02 * balanco, -c.passo);
    // a projeção é deslocada em vez de a câmera girar: as colunas continuam de pé, como na pintura
    const [e, d] = [(-(cx + camera.position.x * 0.5) * w * perto) / escala, ((1 - cx - camera.position.x * 0.5) * w * perto) / escala];
    camera.projectionMatrix.makePerspective(e, d, ((1 - hy) * h * perto) / escala, (-hy * h * perto) / escala, perto, 12);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();

    // a mão com o lampião encosta na parede, mas não passa de quem está de pé no caminho
    aux.dir.set(aux.mx, aux.my, 0.5).unproject(camera).sub(camera.position).normalize();
    sala.toque(camera.position, aux.dir, aux.alvo).sub(camera.position);
    const limite = 2.3 - 0.78 * Math.max(c.vulto, c.sonata) - 0.95 * Math.max(c.orbe, c.almas) - c.passo;
    const alem = aux.alvo.length() * 0.88;
    aux.alvo.setLength(Math.min(alem, Math.max(0.35, limite))).add(camera.position);
    luz.uMaoEm.value.lerp(aux.alvo, 1 - Math.exp(-dt * 12));

    luz.uT.value = cena.reduzido ? 0 : t;
    luz.uDia.value = c.dia;
    luz.uLua.value = c.lua;
    luz.uNevoa.value = c.nevoa;
    luz.uMao.value = c.mao;
    luz.uTela.value.set(w, h).multiplyScalar(viewport.dpr);
    if (aux.quadros < 4) {
      aux.quadros++;
      cena.aquecendo = aux.quadros < 3;
      if (aux.quadros === 4) aoAprontar();
    }
  });
  return null;
}
function Sala3D({ base, climas, aoAprontar, baixo }: { base: string; climas: NomeClima[]; aoAprontar: () => void; baixo: boolean }) {
  const cor = useLoader(TextureLoader, `${base}/cor.webp`);
  const [sala, setSala] = useState<Sala | null>(null);
  useEffect(() => {
    let vivo = true;
    let minha: Sala | null = null;
    carregarSala(`${base}/malha.bin`).then((s) => {
      minha = s;
      if (vivo) setSala(s);
      else s.geo.dispose();
    });
    return () => {
      vivo = false;
      minha?.geo.dispose();
    };
  }, [base]);
  if (!sala) return null;
  return (
    <>
      <Regente sala={sala} climas={climas} aoAprontar={aoAprontar} />
      <Nave sala={sala} cor={cor} />
      <Figuras base={base} />
      <Velas sala={sala} />
      <Fora sala={sala} />
      <Poeira n={baixo ? 160 : 380} />
      <Almas n={baixo ? 30 : 52} />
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
