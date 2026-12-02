import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { live } from '../store';
import { Dust } from './Dust';
import { HeroParticles } from './HeroParticles';
import { PlayerFx } from './fx/PlayerFx';
import type { TextSample } from './sampleText';
import { Trail } from './Trail';

function TrailDriver({ trail }: { trail: Trail }) {
  const { gl, size } = useThree();
  useFrame((_, dt) => {
    trail.pointer(live.mouse.px / size.width, 1 - live.mouse.py / size.height);
    trail.update(gl, size.width / size.height, Math.min(dt, 0.05));
  }, -1);
  return null;
}

/** densidades de pixel possíveis, da mais nítida à mais leve; a qualidade adaptativa desce por elas */
const DPRS = [1.75, 1.5, 1.25, 1, 0.75];

export function Scene({ sample }: { sample: TextSample }) {
  // começa no teto do tier e desce sozinho se o FPS cair (notebook com GPU integrada, por exemplo)
  const teto = live.tier === 'high' ? 1.75 : 1.25;
  const [nivel, setNivel] = useState(DPRS.indexOf(teto));
  const dprMax = Math.min(Math.max(devicePixelRatio || 1, 1), DPRS[nivel]);
  const trail = useMemo(() => new Trail(live.tier === 'high' ? 256 : 128), []);
  useEffect(() => () => trail.dispose(), [trail]);
  const dust = live.tier === 'high' ? 2600 : 1100;

  return (
    <Canvas
      className="webgl"
      dpr={dprMax}
      gl={{ alpha: true, antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: 32, position: [0, 0, 16], near: 0.05, far: 120 }}
      style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 5 }}
      frameloop="always"
    >
      <PerformanceMonitor
        bounds={() => [45, 58]}
        flipflops={4}
        onDecline={() => setNivel((n) => Math.min(DPRS.length - 1, n + 1))}
        onIncline={() => setNivel((n) => Math.max(DPRS.indexOf(teto), n - 1))}
      />
      <TrailDriver trail={trail} />
      <Suspense fallback={null}>
        <Dust count={dust} trail={trail} />
        <HeroParticles sample={sample} trail={trail} />
        <PlayerFx trail={trail} />
      </Suspense>
    </Canvas>
  );
}
