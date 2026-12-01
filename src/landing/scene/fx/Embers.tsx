import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { live } from '../../store';
import { fxWeight, halfExtents, mouseAt, type FxProps } from './common';
import { MouseMotion, createField, edgeBiased, makeFrame, sideOf, tierScale, updateFrame } from './frame';

/**
 * Bhalin: brasas subindo do fundo da cozinha, com vapor. O mouse é um fole:
 * empurra as brasas na direção do movimento e as deixa mais vivas.
 */
export function Embers({ id, accent }: FxProps) {
  const { size } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  const frame = useMemo(makeFrame, []);
  const side = useMemo(() => sideOf(id), [id]);
  const motion = useMemo(() => new MouseMotion(), []);

  const NE = Math.round(1100 * tierScale());
  const NG = 8;
  const NS = Math.round(56 * tierScale());

  const embers = useMemo(() => createField(NE + NG, { color: '#c8561a', hot: accent, additive: true, frame }), [NE, accent, frame]);
  const steam = useMemo(() => createField(NS, { color: '#8d8578', hot: '#cfc6b4', additive: false, frame }), [NS, frame]);
  useEffect(
    () => () => {
      embers.dispose();
      steam.dispose();
    },
    [embers, steam],
  );

  const sim = useMemo(() => {
    const a = (n: number) => new Float32Array(n);
    return {
      t: 0,
      x: a(NE), y: a(NE), vx: a(NE), vy: a(NE), rise: a(NE), ph: a(NE), sz: a(NE), br: a(NE),
      sx: a(NS), sy: a(NS), svx: a(NS), svy: a(NS), sph: a(NS), ssz: a(NS), sage: a(NS),
      ready: false,
      spawn(i: number, initial: boolean, ew: number, eh: number) {
        this.x[i] = edgeBiased() * ew;
        this.y[i] = initial ? (Math.random() * 2 - 1) * eh : -eh - Math.random() * 0.4;
        this.rise[i] = 0.45 + Math.random() * 1.1;
        this.vx[i] = 0;
        this.vy[i] = this.rise[i];
        this.ph[i] = Math.random() * 6.283;
        this.sz[i] = 0.034 + Math.pow(Math.random(), 2) * 0.1;
        this.br[i] = 0;
      },
    };
  }, [NE, NS]);

  useFrame((_, rawDt) => {
    const w = fxWeight[id] ?? 0;
    embers.points.visible = steam.points.visible = w > 0.01;
    if (w <= 0.01) return;
    const rm = live.reducedMotion;
    const dt = Math.min(rawDt, 0.05) * (rm ? 0.35 : 1);
    const aspect = size.width / size.height;
    const e = halfExtents(0, aspect);
    updateFrame(frame, side, size.width, size.height, e.h);
    embers.setPixels(size.height, dpr);
    steam.setPixels(size.height, dpr);
    embers.mat.uniforms.uWeight.value = w;
    steam.mat.uniforms.uWeight.value = w;

    const m = mouseAt(0, aspect);
    motion.update(m.x, m.y, rawDt);
    const mx = m.x;
    const my = m.y;
    const gust = rm ? 0 : 1;
    const bright = Math.max(0.3, Math.min(1, motion.speed * 0.1));
    const R2 = 1.7 * 1.7;
    sim.t += dt;
    const t = sim.t;

    if (!sim.ready) {
      for (let i = 0; i < NE; i++) sim.spawn(i, true, e.w, e.h);
      for (let i = 0; i < NS; i++) {
        sim.sx[i] = edgeBiased() * e.w;
        sim.sy[i] = (Math.random() * 2 - 1) * e.h;
        sim.svx[i] = 0;
        sim.svy[i] = 0.25 + Math.random() * 0.3;
        sim.sph[i] = Math.random() * 6.283;
        sim.ssz[i] = 0.55 + Math.random() * 0.8;
        sim.sage[i] = Math.random();
      }
      sim.ready = true;
    }

    const P = embers.pos;
    for (let i = 0; i < NE; i++) {
      const ph = sim.ph[i];
      // balanço de chama + subida que relaxa para a velocidade própria
      sim.vx[i] += (Math.sin(t * (0.8 + (ph % 1.7)) + ph) * 0.45 - sim.vx[i] * 0.9) * dt;
      sim.vy[i] += (sim.rise[i] - sim.vy[i]) * dt * 1.1;
      const dx = sim.x[i] - mx;
      const dy = sim.y[i] - my;
      const d2 = dx * dx + dy * dy;
      const f = Math.exp(-d2 / R2);
      if (f > 0.01) {
        const inv = 1 / Math.sqrt(d2 + 1e-3);
        // fole: leva a brasa no sentido do movimento e sopra para fora
        sim.vx[i] += (motion.vx * f * 0.1 + dx * inv * f * 4) * dt * 12 * gust * 0.5;
        sim.vy[i] += (motion.vy * f * 0.1 + f * 1.5) * dt * 12 * gust * 0.5;
        sim.br[i] = Math.max(sim.br[i], f * bright);
      }
      sim.br[i] = Math.max(0, sim.br[i] - dt * 1.2);
      sim.x[i] += sim.vx[i] * dt;
      sim.y[i] += sim.vy[i] * dt;
      if (sim.y[i] > e.h + 0.3 || Math.abs(sim.x[i]) > e.w + 1.5) sim.spawn(i, false, e.w, e.h);
      const yn = (sim.y[i] + e.h) / (2 * e.h);
      const flick = 0.5 + 0.5 * Math.sin(t * (7 + (ph % 5) * 2.3) + ph * 3.1);
      const life = Math.min(1, (sim.y[i] + e.h) / 0.5) * (1 - Math.min(1, Math.max(0, (yn - 0.55) / 0.5)));
      embers.alpha[i] = Math.min(1, 1.25 * life * (0.35 + 0.65 * flick * flick) * (1 + sim.br[i] * 1.2));
      embers.heat[i] = Math.min(1, 0.25 + 0.55 * (1 - yn) + sim.br[i] * 0.8);
      embers.size[i] = sim.sz[i] * (1 + sim.br[i] * 0.7) * (0.75 + 0.25 * flick);
      P[i * 3] = sim.x[i];
      P[i * 3 + 1] = sim.y[i];
      P[i * 3 + 2] = 0;
    }
    // brilho do fogão: sprites grandes e fracos nas quinas de baixo
    for (let g = 0; g < NG; g++) {
      const i = NE + g;
      const sgn = g % 2 === 0 ? -1 : 1;
      P[i * 3] = sgn * (e.w * (0.55 + 0.4 * ((g * 0.37) % 1)));
      P[i * 3 + 1] = -e.h * 1.02;
      P[i * 3 + 2] = 0;
      const fl = 0.5 + 0.5 * Math.sin(t * (2 + g * 0.6) + g * 2.1);
      embers.size[i] = 2.2 + (g % 3) * 0.5;
      embers.alpha[i] = 0.07 + 0.05 * fl;
      embers.heat[i] = 0.1;
    }

    const SP = steam.pos;
    for (let i = 0; i < NS; i++) {
      sim.sage[i] += dt * 0.07;
      if (sim.sage[i] > 1) {
        sim.sage[i] = 0;
        sim.sx[i] = edgeBiased() * e.w;
        sim.sy[i] = -e.h - 0.3;
        sim.svx[i] = 0;
        sim.svy[i] = 0.25 + Math.random() * 0.3;
      }
      const dx = sim.sx[i] - mx;
      const dy = sim.sy[i] - my;
      const f = Math.exp(-(dx * dx + dy * dy) / (R2 * 1.6));
      sim.svx[i] += (Math.sin(t * 0.25 + sim.sph[i]) * 0.12 - sim.svx[i] * 0.6 + motion.vx * f * 0.05 * gust) * dt;
      sim.svy[i] += (0.3 - sim.svy[i] + motion.vy * f * 0.05 * gust) * dt;
      sim.sx[i] += sim.svx[i] * dt;
      sim.sy[i] += sim.svy[i] * dt;
      const a = sim.sage[i];
      steam.alpha[i] = 0.17 * Math.sin(Math.PI * Math.min(1, a)) * (0.7 + 0.3 * Math.sin(t * 0.5 + sim.sph[i]));
      steam.size[i] = sim.ssz[i] * (0.8 + a * 1.2);
      steam.heat[i] = 0.5;
      SP[i * 3] = sim.sx[i];
      SP[i * 3 + 1] = sim.sy[i];
      SP[i * 3 + 2] = 0;
    }
    embers.commit();
    steam.commit();
  });

  return (
    <group>
      <primitive object={steam.points} />
      <primitive object={embers.points} />
    </group>
  );
}
