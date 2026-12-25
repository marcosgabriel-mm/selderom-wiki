import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState, type RefObject } from 'react';
import type { Personagem } from '../landing/data';
import { HUD_FOV, HUD_Z, fxWeight } from '../landing/scene/fx/common';
import { registry } from '../landing/scene/fx/registro';
import { Trail } from '../landing/scene/Trail';
import { TrailDriver } from '../landing/scene/TrailDriver';
import { live } from '../landing/store';

const DPRS = [1.5, 1.25, 1, 0.75];

/** o efeito entra devagar e segue o quanto do palco ainda está na tela */
function Peso({ id, palco }: { id: string; palco: RefObject<number> }) {
  useFrame((_, dt) => {
    const alvo = palco.current ?? 0;
    const agora = fxWeight[id] ?? 0;
    fxWeight[id] = agora + (alvo - agora) * Math.min(1, dt * 2.5);
  }, -2);
  return null;
}

/** O efeito WebGL de um jogador sozinho, atrás do texto da página dele (na landing eles dividem um HUD). */
export default function Efeito({ p, palco, parado }: { p: Personagem; palco: RefObject<number>; parado: boolean }) {
  const [nivel, setNivel] = useState(live.tier === 'high' ? 0 : 2);
  const trail = useMemo(() => new Trail(live.tier === 'high' ? 256 : 128), []);
  useEffect(() => {
    live.player.progress = 0.5;
    return () => {
      fxWeight[p.id] = 0;
      trail.dispose();
    };
  }, [p.id, trail]);
  const Fx = registry[p.efeito];
  if (!Fx) return null;
  return (
    <Canvas
      className="pp-webgl"
      dpr={Math.min(Math.max(devicePixelRatio || 1, 1), DPRS[nivel])}
      gl={{ alpha: true, antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: HUD_FOV, position: [0, 0, HUD_Z], near: 0.05, far: 80 }}
      style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 3 }}
      frameloop={parado ? 'never' : 'always'}
      onCreated={(s) => void (s.gl.debug.checkShaderErrors = import.meta.env.DEV)}
    >
      <PerformanceMonitor bounds={() => [45, 58]} flipflops={4} onDecline={() => setNivel((n) => Math.min(DPRS.length - 1, n + 1))} />
      <TrailDriver trail={trail} />
      <Peso id={p.id} palco={palco} />
      <Fx id={p.id} accent={p.corAcento} trail={trail} />
    </Canvas>
  );
}
