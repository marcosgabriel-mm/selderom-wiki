import type { ComponentType } from 'react';
import type { FxId } from '../../data';
import type { FxProps } from './common';
import { Arrows } from './Arrows';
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

/** Registro de efeitos (landing e página do personagem). Os que faltam caem no fallback (nada) até serem feitos. */
export const registry: Partial<Record<FxId, ComponentType<FxProps>>> = {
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
