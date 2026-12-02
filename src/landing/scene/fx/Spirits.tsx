import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { live } from '../../store';
import { fxWeight, halfExtents, mouseAt, type FxProps } from './common';
import { MouseMotion, createField, edgeBiased, makeFrame, sideOf, tierScale, updateFrame } from './frame';

/** pontos de rastro por espírito */
const TRAIL = 22;
/** intervalo (s) entre amostras do rastro: o comprimento não depende do FPS */
const PASSO = 0.025;

/**
 * Nico: espíritos de jade com rastro longo vagam pelas bordas; quando o mouse se mexe,
 * os que estão perto vêm girar em volta dele, como quem segue música. Faíscas de som
 * sobem do chão, e um gesto rápido solta um punhado delas no cursor (uma corda dedilhada).
 * Só partículas, sem shader de tela cheia.
 */
export function Spirits({ id, accent }: FxProps) {
  const { size } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  const frame = useMemo(makeFrame, []);
  const side = useMemo(() => sideOf(id), [id]);
  const motion = useMemo(() => new MouseMotion(), []);
  const NK = Math.max(3, Math.round(6 * tierScale()));
  const NN = Math.round(220 * tierScale());

  const field = useMemo(
    () => createField(NK * TRAIL + NN, { color: accent, hot: '#eafff4', additive: true, frame }),
    [NK, NN, accent, frame],
  );
  useEffect(() => () => field.dispose(), [field]);

  const sim = useMemo(() => {
    const a = (n: number) => new Float32Array(n);
    return {
      t: 0,
      ready: false,
      acc: 0,
      head: 0,
      // espíritos
      kx: a(NK), ky: a(NK), kvx: a(NK), kvy: a(NK), ph: a(NK), sp: a(NK), pull: a(NK),
      hx: a(NK * TRAIL), hy: a(NK * TRAIL),
      // faíscas de som
      nx: a(NN), ny: a(NN), nvx: a(NN), nvy: a(NN), nl: a(NN), ns: a(NN), nph: a(NN),
      next: 0,
    };
  }, [NK, NN]);

  useFrame((_, rawDt) => {
    const w = fxWeight[id] ?? 0;
    field.points.visible = w > 0.01;
    if (w <= 0.01) return;
    const rm = live.reducedMotion;
    const dt = Math.min(rawDt, 0.05) * (rm ? 0.35 : 1);
    const aspect = size.width / size.height;
    const e = halfExtents(0, aspect);
    updateFrame(frame, side, size.width, size.height, e.h);
    field.setPixels(size.height, dpr);
    field.mat.uniforms.uWeight.value = w;
    const m = mouseAt(0, aspect);
    motion.update(m.x, m.y, rawDt);
    sim.t += dt;
    const t = sim.t;

    const spawnNote = (n: number, x: number, y: number, vx: number, vy: number) => {
      sim.nx[n] = x;
      sim.ny[n] = y;
      sim.nvx[n] = vx;
      sim.nvy[n] = vy;
      sim.nl[n] = 0;
      sim.ns[n] = 0.02 + Math.pow(Math.random(), 2) * 0.05;
      sim.nph[n] = Math.random() * 6.283;
    };

    if (!sim.ready) {
      for (let k = 0; k < NK; k++) {
        sim.ph[k] = Math.random() * 6.283;
        sim.sp[k] = 0.7 + Math.random() * 0.6;
        sim.kx[k] = edgeBiased() * e.w;
        sim.ky[k] = (Math.random() * 2 - 1) * e.h;
        for (let j = 0; j < TRAIL; j++) {
          sim.hx[k * TRAIL + j] = sim.kx[k];
          sim.hy[k * TRAIL + j] = sim.ky[k];
        }
      }
      for (let n = 0; n < NN; n++) {
        spawnNote(n, edgeBiased() * e.w, (Math.random() * 2 - 1) * e.h, 0, 0.2 + Math.random() * 0.3);
        sim.nl[n] = Math.random();
      }
      sim.ready = true;
    }

    // espíritos: órbita lenta pela tela; perto de um cursor em movimento, dançam em volta dele
    for (let k = 0; k < NK; k++) {
      const ph = sim.ph[k];
      const sp = sim.sp[k];
      let gx = Math.sin(t * 0.13 * sp + ph) * e.w * 0.88;
      let gy = Math.sin(t * 0.19 * sp + ph * 1.7) * e.h * 0.82;
      const dx = m.x - sim.kx[k];
      const dy = m.y - sim.ky[k];
      const quer = rm ? 0 : Math.min(1, motion.speed * 0.3) * Math.exp(-(dx * dx + dy * dy) / (2.4 * 2.4));
      // segue rápido, larga devagar: o espírito continua rodando um tempo depois que a música para
      sim.pull[k] += (quer - sim.pull[k]) * Math.min(1, dt * (quer > sim.pull[k] ? 3 : 0.6));
      const ox = m.x + Math.cos(t * 1.4 * sp + ph) * 0.95;
      const oy = m.y + Math.sin(t * 1.4 * sp + ph) * 0.65;
      gx += (ox - gx) * sim.pull[k];
      gy += (oy - gy) * sim.pull[k];
      sim.kvx[k] += ((gx - sim.kx[k]) * 1.3 - sim.kvx[k] * 1.2) * dt;
      sim.kvy[k] += ((gy - sim.ky[k]) * 1.3 - sim.kvy[k] * 1.2) * dt;
      sim.kx[k] += sim.kvx[k] * dt;
      sim.ky[k] += sim.kvy[k] * dt;
    }
    sim.acc += dt;
    if (sim.acc >= PASSO) {
      sim.acc = 0;
      sim.head = (sim.head + 1) % TRAIL;
      for (let k = 0; k < NK; k++) {
        sim.hx[k * TRAIL + sim.head] = sim.kx[k];
        sim.hy[k * TRAIL + sim.head] = sim.ky[k];
      }
    }

    const P = field.pos;
    for (let k = 0; k < NK; k++) {
      for (let j = 0; j < TRAIL; j++) {
        const i = k * TRAIL + j;
        const src = k * TRAIL + ((sim.head - j + TRAIL) % TRAIL);
        const f = 1 - j / TRAIL;
        P[i * 3] = j === 0 ? sim.kx[k] : sim.hx[src];
        P[i * 3 + 1] = j === 0 ? sim.ky[k] : sim.hy[src];
        P[i * 3 + 2] = 0;
        const pulsa = 0.85 + 0.15 * Math.sin(t * 3 + sim.ph[k]);
        field.size[i] = j === 0 ? 0.3 * pulsa : 0.03 + 0.17 * f * f;
        field.alpha[i] = j === 0 ? 0.95 : Math.pow(f, 1.6) * 0.75;
        field.heat[i] = j === 0 ? 0.85 : 0.15 * f;
      }
    }

    // faíscas: sobem balançando; o gesto rápido dedilha um punhado no cursor
    const base = NK * TRAIL;
    if (!rm && motion.speed > 2.5) {
      const qtd = Math.min(4, Math.floor(motion.speed * 0.4));
      for (let q = 0; q < qtd; q++) {
        const n = sim.next;
        sim.next = (sim.next + 1) % NN;
        spawnNote(n, m.x, m.y, motion.vx * 0.04 + (Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 0.6);
      }
    }
    for (let n = 0; n < NN; n++) {
      sim.nl[n] += dt * 0.16;
      sim.nvx[n] *= 1 - Math.min(1, dt * 1.5);
      sim.nx[n] += (sim.nvx[n] + Math.sin(t * 1.5 + sim.nph[n]) * 0.12) * dt;
      sim.ny[n] += sim.nvy[n] * dt;
      if (sim.nl[n] > 1 || sim.ny[n] > e.h + 0.2) {
        spawnNote(n, edgeBiased() * e.w, -e.h - Math.random() * 0.3, 0, 0.2 + Math.random() * 0.3);
      }
      const i = base + n;
      P[i * 3] = sim.nx[n];
      P[i * 3 + 1] = sim.ny[n];
      P[i * 3 + 2] = 0;
      const brilho = 0.55 + 0.45 * Math.sin(t * 5 + sim.nph[n] * 3);
      field.size[i] = sim.ns[n];
      field.alpha[i] = Math.sin(Math.PI * Math.min(1, sim.nl[n])) * 0.7 * brilho;
      field.heat[i] = 0.4 * brilho;
    }
    field.commit();
  });

  return <primitive object={field.points} />;
}
