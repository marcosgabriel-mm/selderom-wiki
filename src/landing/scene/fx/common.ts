import { Vector2 } from 'three';
import { live } from '../../store';

/** Peso (0..1) de cada efeito, atualizado pelo PlayerFx a cada frame. */
export const fxWeight: Record<string, number> = {};

export interface FxProps {
  id: string;
  accent: string;
  trail: import('../Trail').Trail;
}

/** Câmera do HUD de efeitos: fov 32, z = 10, olhando para a origem. */
export const HUD_Z = 10;
export const HUD_FOV = 32;

/** Meia altura/largura visível no plano z (mundo do HUD). */
export function halfExtents(z: number, aspect: number) {
  const h = Math.tan(((HUD_FOV / 2) * Math.PI) / 180) * (HUD_Z - z);
  return { w: h * aspect, h };
}

const v = new Vector2();
/** Mouse projetado no plano z do HUD. */
export function mouseAt(z: number, aspect: number) {
  const e = halfExtents(z, aspect);
  return v.set(live.mouse.x * e.w, live.mouse.y * e.h);
}
