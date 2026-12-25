import { useFrame, useThree } from '@react-three/fiber';
import { live } from '../store';
import type { Trail } from './Trail';

/** Leva o mouse para a textura de rastro, antes de todo o resto do quadro. */
export function TrailDriver({ trail }: { trail: Trail }) {
  const { gl, size } = useThree();
  useFrame((_, dt) => {
    trail.pointer(live.mouse.px / size.width, 1 - live.mouse.py / size.height);
    trail.update(gl, size.width / size.height, Math.min(dt, 0.05));
  }, -1);
  return null;
}
