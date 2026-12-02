import { Hud, PerspectiveCamera } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef, useState, type ComponentType } from 'react';
import { sound } from '../../../lib/audio';
import { personagens, type FxId } from '../../data';
import { live } from '../../store';
import type { Trail } from '../Trail';
import { Arrows } from './Arrows';
import { HUD_FOV, HUD_Z, fxWeight, type FxProps } from './common';
import { DemonFlame } from './DemonFlame';
import { Embers } from './Embers';
import { Gears } from './Gears';
import { Gold } from './Gold';
import { HellSmoke } from './HellSmoke';
import { Shadows } from './Shadows';
import { Spectral } from './Spectral';
import { Spirits } from './Spirits';
import { Water } from './Water';
import { Wind } from './Wind';

/** Registro de efeitos. Os que faltam caem no fallback (nada) até serem feitos. */
const registry: Partial<Record<FxId, ComponentType<FxProps>>> = {
  arrows: Arrows,
  water: Water,
  shadows: Shadows,
  embers: Embers,
  spectral: Spectral,
  spirits: Spirits,
  wind: Wind,
  gold: Gold,
  hellsmoke: HellSmoke,
  demonflame: DemonFlame,
  gears: Gears,
};

/** Envelope de entrada/saída dentro da seção de um personagem (0..1). */
function envelope(p: number) {
  const fadeIn = Math.min(1, p / 0.18);
  const fadeOut = Math.min(1, (1 - p) / 0.18);
  return Math.max(0, Math.min(fadeIn, fadeOut));
}

/**
 * Monta só os efeitos do personagem atual e dos vizinhos (o resto fica desmontado)
 * e publica o peso de cada um em fxWeight.
 */
export function PlayerFx({ trail }: { trail: Trail }) {
  const [mounted, setMounted] = useState<number[]>([]);
  // gesto do mouse -> assinatura sonora do efeito (no máximo ~2,5 por segundo)
  const gesture = useRef({ x: 0, y: 0, energy: 0, last: 0 });

  useFrame((st, dt) => {
    const { index, progress, visible } = live.player;
    for (const p of personagens) fxWeight[p.id] = 0;
    if (index >= 0 && index < personagens.length) {
      fxWeight[personagens[index].id] = envelope(progress) * visible;
    }
    const g = gesture.current;
    const moved = Math.hypot(live.mouse.px - g.x, live.mouse.py - g.y);
    g.x = live.mouse.px;
    g.y = live.mouse.py;
    g.energy = g.energy * Math.pow(0.05, dt) + moved;
    const cur = index >= 0 ? personagens[index] : null;
    const t = st.clock.elapsedTime;
    if (cur && cur.efeito !== 'water' && (fxWeight[cur.id] ?? 0) > 0.6 && g.energy > 260 && t - g.last > 0.4) {
      sound.fxSound(cur.efeito);
      g.last = t;
      g.energy = 0;
    }
    const want = index < 0 ? [] : [index - 1, index, index + 1].filter((i) => i >= 0 && i < personagens.length);
    if (want.join() !== mounted.join()) setMounted(want);
  });

  return (
    <Hud renderPriority={1}>
      <PerspectiveCamera makeDefault position={[0, 0, HUD_Z]} fov={HUD_FOV} near={0.05} far={80} />
      {mounted.map((i) => {
        const p = personagens[i];
        const Fx = registry[p.efeito];
        return Fx ? <Fx key={p.id} id={p.id} accent={p.corAcento} trail={trail} /> : null;
      })}
    </Hud>
  );
}
