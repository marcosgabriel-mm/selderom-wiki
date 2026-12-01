import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo } from 'react';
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

export function Scene({ sample }: { sample: TextSample }) {
  const trail = useMemo(() => new Trail(live.tier === 'high' ? 256 : 128), []);
  useEffect(() => () => trail.dispose(), [trail]);
  const dust = live.tier === 'high' ? 2600 : 1100;

  return (
    <Canvas
      className="webgl"
      dpr={[1, live.tier === 'high' ? 1.75 : 1.25]}
      gl={{ alpha: true, antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: 32, position: [0, 0, 16], near: 0.05, far: 120 }}
      style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 5 }}
      frameloop="always"
    >
      <TrailDriver trail={trail} />
      <Suspense fallback={null}>
        <Dust count={dust} trail={trail} />
        <HeroParticles sample={sample} trail={trail} />
        <PlayerFx trail={trail} />
      </Suspense>
    </Canvas>
  );
}
