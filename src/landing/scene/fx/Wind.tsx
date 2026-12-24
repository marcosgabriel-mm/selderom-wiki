import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  MeshLambertMaterial,
  Object3D,
  Shape,
  ShapeGeometry,
} from 'three';
import { live } from '../../store';
import { fxWeight, halfExtents, mouseAt, type FxProps } from './common';
import { MouseMotion, frameMask, makeFrame, sideOf, tierScale, updateFrame } from './frame';

function leafGeometry() {
  const s = new Shape();
  s.moveTo(-0.5, 0);
  s.quadraticCurveTo(-0.1, 0.34, 0.5, 0.02);
  s.quadraticCurveTo(-0.1, -0.3, -0.5, 0);
  const g = new ShapeGeometry(s, 8);
  g.scale(0.42, 0.42, 1);
  return g;
}

const STREAKS = 9;
const SEGS = 16;

/**
 * Annatar: folhas pálidas levadas pelo vento, um tom de memória. O mouse levanta
 * rajadas na direção em que se move; poucas linhas de vento cruzam a tela.
 */
export function Wind({ id, accent }: FxProps) {
  const { size } = useThree();
  const mesh = useRef<InstancedMesh>(null);
  const frame = useMemo(makeFrame, []);
  const side = useMemo(() => sideOf(id), [id]);
  const motion = useMemo(() => new MouseMotion(), []);
  const N = Math.round(84 * tierScale());

  const acc = useMemo(() => new Color(accent), [accent]);
  const amb = useRef<AmbientLight>(null);
  const sun = useRef<DirectionalLight>(null);
  const geom = useMemo(leafGeometry, []);
  const mat = useMemo(
    () =>
      new MeshLambertMaterial({
        color: new Color('#ffffff'),
        emissive: new Color(accent).multiplyScalar(0.12),
        transparent: true,
        side: DoubleSide,
        depthWrite: false,
      }),
    [accent],
  );

  const streak = useMemo(() => {
    const geo = new BufferGeometry();
    const n = STREAKS * SEGS * 2;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 4);
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('color', new BufferAttribute(col, 4));
    const m = new LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest: false });
    const lines = new LineSegments(geo, m);
    lines.frustumCulled = false;
    lines.renderOrder = 12;
    return { geo, mat: m, lines, pos, col };
  }, []);

  useEffect(
    () => () => {
      geom.dispose();
      mat.dispose();
      streak.geo.dispose();
      streak.mat.dispose();
    },
    [geom, mat, streak],
  );

  const sim = useMemo(() => {
    const a = (n: number) => new Float32Array(n);
    const tint = new Color();
    return {
      t: 0,
      ready: false,
      o: new Object3D(),
      tint,
      px: a(N), py: a(N), pz: a(N), vx: a(N), vy: a(N),
      rx: a(N), ry: a(N), rz: a(N), wx: a(N), wy: a(N), wz: a(N), sc: a(N), ph: a(N),
      hx: a(STREAKS), hy: a(STREAKS), len: a(STREAKS), spd: a(STREAKS), amp: a(STREAKS), sph: a(STREAKS),
      spawn(i: number, initial: boolean, ew: number, eh: number) {
        this.px[i] = initial ? (Math.random() * 2 - 1) * (ew + 0.5) : -ew - 0.6 - Math.random() * 1.2;
        // mais folhas em cima e embaixo: o meio é do retrato
        const u = Math.random() * 2 - 1;
        this.py[i] = Math.sign(u) * Math.pow(Math.abs(u), 0.6) * (eh + 0.3);
        this.pz[i] = -1.5 + Math.random() * 2.6;
        this.vx[i] = 0.8 + Math.random() * 0.6;
        this.vy[i] = 0;
        this.rx[i] = Math.random() * 6.283;
        this.ry[i] = Math.random() * 6.283;
        this.rz[i] = Math.random() * 6.283;
        this.wx[i] = (Math.random() - 0.5) * 1.6;
        this.wy[i] = 1.2 + Math.random() * 2.6;
        this.wz[i] = (Math.random() - 0.5) * 1.2;
        this.sc[i] = 0.6 + Math.random() * 0.9;
        this.ph[i] = Math.random() * 6.283;
        // cinza dourado: osso → acento, com variação de brilho
        const k = Math.random();
        this.tint.set(accent).lerp(TINT_GREY, 0.25 + k * 0.5).multiplyScalar(0.62 + Math.random() * 0.4);
      },
    };
  }, [N, accent]);

  useFrame((_, rawDt) => {
    const w = fxWeight[id] ?? 0;
    const im = mesh.current;
    if (!im) return;
    // cria o atributo de cor logo no primeiro quadro: se ele surgisse só com o peso > 0, o programa mudaria (recompilação na rolagem)
    if (!im.instanceColor) im.setColorAt(0, sim.tint);
    im.visible = streak.lines.visible = w > 0.01;
    if (w <= 0.01) return;
    const rm = live.reducedMotion;
    const dt = Math.min(rawDt, 0.05) * (rm ? 0.35 : 1);
    const aspect = size.width / size.height;
    const e = halfExtents(0, aspect);
    updateFrame(frame, side, size.width, size.height, e.h);
    mat.opacity = 0.78 * w;
    if (amb.current) amb.current.intensity = 0.8 * w;
    if (sun.current) sun.current.intensity = 1.6 * w;
    streak.mat.opacity = w;

    const m = mouseAt(0, aspect);
    motion.update(m.x, m.y, rawDt);
    const mx = m.x;
    const my = m.y;
    const gust = rm ? 0 : 1;
    sim.t += dt;
    const t = sim.t;

    if (!sim.ready) {
      for (let i = 0; i < N; i++) {
        sim.spawn(i, true, e.w, e.h);
        im.setColorAt(i, sim.tint);
      }
      for (let i = 0; i < STREAKS; i++) {
        sim.hx[i] = (Math.random() * 2 - 1) * e.w;
        sim.hy[i] = (Math.random() * 2 - 1) * e.h;
        sim.len[i] = 1.6 + Math.random() * 1.8;
        sim.spd[i] = 2.2 + Math.random() * 2.2;
        sim.amp[i] = 0.05 + Math.random() * 0.12;
        sim.sph[i] = Math.random() * 6.283;
      }
      sim.ready = true;
    }

    const R2 = 2 * 2;
    const o = sim.o;
    for (let i = 0; i < N; i++) {
      // vento de fundo: sopra para a direita, ondula com o tempo e a altura
      const wx = 1.15 + 0.55 * Math.sin(t * 0.23 + sim.py[i] * 0.55);
      const wy = 0.28 * Math.sin(t * 0.41 + sim.px[i] * 0.6 + sim.ph[i]) - 0.1;
      sim.vx[i] += (wx - sim.vx[i]) * dt * 1.4;
      sim.vy[i] += (wy - sim.vy[i]) * dt * 1.4;
      const dx = sim.px[i] - mx;
      const dy = sim.py[i] - my;
      const f = Math.exp(-(dx * dx + dy * dy) / R2);
      if (f > 0.01) {
        // rajada: leva a folha no sentido do mouse e a faz girar
        sim.vx[i] += motion.vx * f * 0.12 * gust;
        sim.vy[i] += motion.vy * f * 0.12 * gust;
        sim.wy[i] += f * motion.speed * 0.02 * gust;
      }
      sim.wy[i] += (1.6 - sim.wy[i]) * dt * 0.8;
      sim.px[i] += sim.vx[i] * dt;
      sim.py[i] += sim.vy[i] * dt;
      sim.rx[i] += sim.wx[i] * dt;
      sim.ry[i] += sim.wy[i] * dt;
      sim.rz[i] += (sim.wz[i] + sim.vy[i] * 0.8) * dt;
      if (sim.px[i] > e.w + 0.7 || Math.abs(sim.py[i]) > e.h + 1) sim.spawn(i, false, e.w, e.h);
      o.position.set(sim.px[i], sim.py[i], sim.pz[i]);
      o.rotation.set(sim.rx[i], sim.ry[i], sim.rz[i]);
      const edge = Math.min(1, (e.w + 0.7 - sim.px[i]) / 1.2, (sim.px[i] + e.w + 1.2) / 1.2);
      o.scale.setScalar(Math.max(0.001, sim.sc[i] * (0.3 + 0.7 * frameMask(frame, sim.px[i], sim.py[i])) * edge));
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;

    // linhas de vento: poucas, finas, tênues; fogem do cursor
    const P = streak.pos;
    const C = streak.col;
    let k = 0;
    let c = 0;
    for (let s = 0; s < STREAKS; s++) {
      sim.hx[s] += (sim.spd[s] + motion.speed * 0.25 * gust) * dt;
      if (sim.hx[s] - sim.len[s] > e.w) {
        sim.hx[s] = -e.w - 0.5;
        sim.hy[s] = (Math.random() * 2 - 1) * e.h;
      }
      for (let j = 0; j < SEGS; j++) {
        for (let end = 0; end < 2; end++) {
          const u = (j + end) / SEGS;
          const x = sim.hx[s] - sim.len[s] * u;
          let y = sim.hy[s] + sim.amp[s] * Math.sin(x * 1.3 + sim.sph[s] + t * 0.6);
          const dx = x - mx;
          const dy = y - my;
          y += dy * Math.exp(-(dx * dx + dy * dy) / 1.4) * 0.45 * gust;
          const fade = Math.sin(Math.PI * u) * 0.5 * frameMask(frame, x, y);
          P[k] = x;
          P[k + 1] = y;
          P[k + 2] = -0.5;
          C[c] = acc.r;
          C[c + 1] = acc.g;
          C[c + 2] = acc.b;
          C[c + 3] = fade;
          k += 3;
          c += 4;
        }
      }
    }
    (streak.geo.attributes.position as BufferAttribute).needsUpdate = true;
    (streak.geo.attributes.color as BufferAttribute).needsUpdate = true;
  });

  return (
    <group>
      <ambientLight ref={amb} intensity={0} />
      <directionalLight ref={sun} position={[-3, 4, 6]} intensity={0} />
      <instancedMesh ref={mesh} args={[geom, mat, N]} frustumCulled={false} renderOrder={11} />
      <primitive object={streak.lines} />
    </group>
  );
}

const TINT_GREY = new Color('#8f8a7c');
