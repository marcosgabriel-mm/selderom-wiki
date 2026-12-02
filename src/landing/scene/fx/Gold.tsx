import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AmbientLight,
  Color,
  CylinderGeometry,
  DirectionalLight,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  PointLight,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { live } from '../../store';
import { fxWeight, halfExtents, mouseAt, type FxProps } from './common';
import { MouseMotion, createField, edgeBiased, frameMask, makeFrame, sideOf, tierScale, updateFrame } from './frame';

function coinGeometry() {
  const body = new CylinderGeometry(0.3, 0.3, 0.05, 32);
  const face = new CylinderGeometry(0.22, 0.22, 0.066, 32);
  return mergeGeometries([body, face]);
}

/**
 * Morgana: poeira de ouro caindo. O mouse é um ímã: puxa a poeira. (As moedas 3D
 * ficaram desligadas com NC = 0; as moedas agora são a camada pintada do retrato.)
 */
export function Gold({ id, accent }: FxProps) {
  const { size } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  const coins = useRef<InstancedMesh>(null);
  const amb = useRef<AmbientLight>(null);
  const sun = useRef<DirectionalLight>(null);
  const lamp = useRef<PointLight>(null);
  const frame = useMemo(makeFrame, []);
  const side = useMemo(() => sideOf(id), [id]);
  const motion = useMemo(() => new MouseMotion(), []);

  const ND = Math.round(1300 * tierScale());
  // moedas 3D desligadas: a camada pintada da Morgana (public/recortes/morgana/moedas.webp) faz esse papel
  const NC = 0;

  const dust = useMemo(() => createField(ND, { color: accent, hot: '#fff3cf', additive: true, frame }), [ND, accent, frame]);
  const geom = useMemo(coinGeometry, []);
  const mat = useMemo(
    () =>
      new MeshStandardMaterial({
        color: new Color(accent),
        metalness: 0.85,
        roughness: 0.3,
        emissive: new Color(accent).multiplyScalar(0.12),
        transparent: true,
      }),
    [accent],
  );
  useEffect(
    () => () => {
      dust.dispose();
      geom.dispose();
      mat.dispose();
    },
    [dust, geom, mat],
  );

  const sim = useMemo(() => {
    const a = (n: number) => new Float32Array(n);
    return {
      t: 0,
      ready: false,
      o: new Object3D(),
      x: a(ND), y: a(ND), vx: a(ND), vy: a(ND), fall: a(ND), ph: a(ND), sz: a(ND), tw: a(ND),
      cx: a(NC), cy: a(NC), cz: a(NC), cfall: a(NC), spin: a(NC), rate: a(NC), boost: a(NC), tilt: a(NC), wob: a(NC), cs: a(NC),
      spawn(i: number, initial: boolean, ew: number, eh: number) {
        this.x[i] = edgeBiased() * ew;
        this.y[i] = initial ? (Math.random() * 2 - 1) * eh : eh + Math.random() * 0.4;
        this.fall[i] = 0.14 + Math.random() * 0.5;
        this.vx[i] = 0;
        this.vy[i] = -this.fall[i];
        this.ph[i] = Math.random() * 6.283;
        this.sz[i] = 0.03 + Math.pow(Math.random(), 2.2) * 0.1;
        this.tw[i] = 0.8 + Math.random() * 2.4;
      },
      spawnCoin(i: number, initial: boolean, ew: number, eh: number) {
        this.cx[i] = edgeBiased() * (ew - 0.2);
        this.cy[i] = initial ? (Math.random() * 2 - 1) * eh : eh + 0.5 + Math.random();
        this.cz[i] = -1.2 + Math.random() * 1.8;
        this.cfall[i] = 0.18 + Math.random() * 0.25;
        this.spin[i] = Math.random() * 6.283;
        this.rate[i] = (0.7 + Math.random() * 0.9) * (Math.random() < 0.5 ? -1 : 1);
        this.boost[i] = 1;
        this.tilt[i] = (Math.random() - 0.5) * 0.7;
        this.wob[i] = Math.random() * 6.283;
        this.cs[i] = 0.85 + Math.random() * 0.6;
      },
    };
  }, [ND, NC]);

  useFrame((_, rawDt) => {
    const w = fxWeight[id] ?? 0;
    const im = coins.current;
    if (!im) return;
    dust.points.visible = im.visible = w > 0.01;
    if (amb.current) amb.current.intensity = 0.35 * w;
    if (sun.current) sun.current.intensity = 2.4 * w;
    if (w <= 0.01) {
      if (lamp.current) lamp.current.intensity = 0;
      return;
    }
    const rm = live.reducedMotion;
    const dt = Math.min(rawDt, 0.05) * (rm ? 0.35 : 1);
    const aspect = size.width / size.height;
    const e = halfExtents(0, aspect);
    updateFrame(frame, side, size.width, size.height, e.h);
    dust.setPixels(size.height, dpr);
    dust.mat.uniforms.uWeight.value = w;
    mat.opacity = w;

    const m = mouseAt(0, aspect);
    motion.update(m.x, m.y, rawDt);
    const mx = m.x;
    const my = m.y;
    sim.t += dt;
    const t = sim.t;
    if (lamp.current) {
      lamp.current.position.set(mx, my, 2.5);
      lamp.current.intensity = 55 * w;
    }

    if (!sim.ready) {
      for (let i = 0; i < ND; i++) sim.spawn(i, true, e.w, e.h);
      for (let i = 0; i < NC; i++) sim.spawnCoin(i, true, e.w, e.h);
      sim.ready = true;
    }

    // ímã: puxa a poeira em direção ao cursor, com um pouco de giro
    const R = 2.6;
    const R2 = R * R;
    const P = dust.pos;
    for (let i = 0; i < ND; i++) {
      const ph = sim.ph[i];
      sim.vx[i] += (Math.sin(t * 0.6 + ph) * 0.12 - sim.vx[i] * 1.2) * dt;
      sim.vy[i] += (-sim.fall[i] - sim.vy[i]) * dt * 1.3;
      const dx = mx - sim.x[i];
      const dy = my - sim.y[i];
      const d2 = dx * dx + dy * dy;
      const f = Math.exp(-d2 / R2);
      if (f > 0.01 && !rm) {
        const inv = 1 / Math.sqrt(d2 + 0.02);
        const pull = f * 9 * Math.min(1, d2 * 3);
        sim.vx[i] += (dx * inv * pull - dy * inv * f * 2.2) * dt;
        sim.vy[i] += (dy * inv * pull + dx * inv * f * 2.2) * dt;
      }
      sim.x[i] += sim.vx[i] * dt;
      sim.y[i] += sim.vy[i] * dt;
      if (sim.y[i] < -e.h - 0.2 || Math.abs(sim.x[i]) > e.w + 1) sim.spawn(i, false, e.w, e.h);
      const twk = 0.5 + 0.5 * Math.sin(t * sim.tw[i] + ph * 5);
      const spark = twk * twk * twk * twk;
      const edgeFade = Math.min(1, (e.h + 0.2 - sim.y[i]) / 0.4);
      dust.alpha[i] = Math.min(1, (0.28 + 0.9 * spark + f * 0.35) * edgeFade);
      dust.heat[i] = Math.min(1, 0.15 + spark * 0.8 + f * 0.4);
      dust.size[i] = sim.sz[i] * (0.8 + spark * 1.1);
      P[i * 3] = sim.x[i];
      P[i * 3 + 1] = sim.y[i];
      P[i * 3 + 2] = 0;
    }
    dust.commit();

    // moedas: giram sempre; giram mais perto do cursor
    const o = sim.o;
    for (let i = 0; i < NC; i++) {
      const dx = mx - sim.cx[i];
      const dy = my - sim.cy[i];
      const f = Math.exp(-(dx * dx + dy * dy) / (1.8 * 1.8));
      sim.boost[i] += ((rm ? 1 : 1 + 7 * f) - sim.boost[i]) * Math.min(1, dt * 3);
      sim.spin[i] += sim.rate[i] * sim.boost[i] * dt;
      sim.cx[i] += dx * f * 0.25 * dt * (rm ? 0 : 1);
      sim.cy[i] += (-sim.cfall[i] + dy * f * 0.25) * dt * (rm ? 0.5 : 1);
      if (sim.cy[i] < -e.h - 0.6) sim.spawnCoin(i, false, e.w, e.h);
      o.position.set(sim.cx[i], sim.cy[i], sim.cz[i]);
      // eixo do cilindro vira para a câmera (π/2 em X); o giro é em Y, como moeda na mesa
      o.rotation.set(Math.PI / 2 + Math.sin(t * 0.5 + sim.wob[i]) * 0.25, sim.spin[i], sim.tilt[i], 'YXZ');
      const fade = Math.min(1, (e.h + 0.6 - sim.cy[i]) / 0.5, (sim.cy[i] + e.h + 1.2) / 0.6);
      o.scale.setScalar(Math.max(0.001, sim.cs[i] * (0.25 + 0.75 * frameMask(frame, sim.cx[i], sim.cy[i])) * fade));
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <ambientLight ref={amb} intensity={0} />
      <directionalLight ref={sun} position={[-3, 4, 6]} intensity={0} color="#fff1d0" />
      <pointLight ref={lamp} color={accent} distance={12} decay={1.4} intensity={0} />
      <primitive object={dust.points} />
      <instancedMesh ref={coins} args={[geom, mat, NC]} frustumCulled={false} renderOrder={11} />
    </group>
  );
}
