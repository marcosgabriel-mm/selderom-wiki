import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Path,
  PointLight,
  Shape,
  ShapeGeometry,
} from 'three';
import { live } from '../../store';
import { fxWeight, halfExtents, mouseAt, type FxProps } from './common';
import { MouseMotion, createField, frameMask, makeFrame, sideOf, tierScale, updateFrame } from './frame';

const MODULE = 0.043;

interface GearSpec {
  teeth: number;
  /** ancora: índice da engrenagem anterior da corrente (-1: ancorada num canto) */
  prev: number;
  /** ângulo (rad) da engrenagem anterior até esta; para a âncora, usado como direção base */
  phi: number;
  /** canto da âncora em unidades da tela (-1..1), já espelhado pelo lado */
  anchor?: [number, number];
  z: number;
  dir: number;
}

function gearGeometry(teeth: number) {
  const rp = teeth * MODULE;
  const rOut = rp + MODULE * 1.05;
  const rRoot = rp - MODULE * 1.25;
  const p = (Math.PI * 2) / teeth;
  const s = new Shape();
  for (let i = 0; i < teeth; i++) {
    const a = i * p;
    const pts: [number, number][] = [
      [a - 0.3 * p, rRoot],
      [a - 0.15 * p, rOut],
      [a + 0.15 * p, rOut],
      [a + 0.3 * p, rRoot],
    ];
    pts.forEach(([ang, r], k) => {
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      if (i === 0 && k === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    });
  }
  s.closePath();
  const hole = new Path();
  hole.absarc(0, 0, rRoot * 0.18, 0, Math.PI * 2, true);
  s.holes.push(hole);
  // furos de alívio: quatro a seis, conforme o tamanho
  const n = teeth > 14 ? 6 : 4;
  for (let i = 0; i < n; i++) {
    const h = new Path();
    const a = (i / n) * Math.PI * 2 + Math.PI / n;
    h.absarc(Math.cos(a) * rRoot * 0.58, Math.sin(a) * rRoot * 0.58, rRoot * 0.17, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const g = new ExtrudeGeometry(s, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.02,
    bevelSegments: 1,
    curveSegments: 6,
  });
  g.translate(0, 0, -0.08);
  return g;
}

function featherGeometry() {
  const s = new Shape();
  s.moveTo(-0.5, 0);
  s.bezierCurveTo(-0.25, 0.2, 0.25, 0.15, 0.5, 0.01);
  s.bezierCurveTo(0.25, -0.1, -0.2, -0.16, -0.5, 0);
  const g = new ShapeGeometry(s, 8);
  g.scale(0.5, 0.5, 1);
  return g;
}

const BOLTS = 5;
const BOLT_SEGS = 8;
const FEATHERS = 18;

/**
 * Corvo: engrenagens de latão girando nas quinas, encaixadas umas nas outras.
 * Perto do cursor saltam arcos elétricos; penas de metal escuro caem devagar.
 */
/** liga as engrenagens 3D dos cantos (antes da arte em camadas do Corvo) */
const ENGRENAGENS_3D = false;

export function Gears({ id, accent }: FxProps) {
  const { size } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  const frame = useMemo(makeFrame, []);
  const side = useMemo(() => sideOf(id), [id]);
  const motion = useMemo(() => new MouseMotion(), []);
  const groupRef = useRef<Group>(null);
  const feathers = useRef<InstancedMesh>(null);
  const amb = useRef<AmbientLight>(null);
  const sun = useRef<DirectionalLight>(null);
  const lamp = useRef<PointLight>(null);
  const NF = Math.round(FEATHERS * tierScale());

  const specs = useMemo<GearSpec[]>(() => {
    // direção "para dentro da tela": longe do lado do retrato e do texto, perto das quinas
    const s = side;
    const all: GearSpec[] = [
      { teeth: 20, prev: -1, phi: 0, anchor: [s * 0.98, -1.0], z: -1.2, dir: 1 },
      { teeth: 12, prev: 0, phi: s > 0 ? Math.PI - 0.25 : 0.25, z: -1.2, dir: -1 },
      { teeth: 16, prev: -1, phi: 0, anchor: [-s * 1.06, 1.08], z: -1.4, dir: 1 },
      { teeth: 11, prev: 2, phi: s > 0 ? -0.55 : Math.PI + 0.55, z: -1.4, dir: -1 },
      { teeth: 14, prev: -1, phi: 0, anchor: [s * 1.0, 0.98], z: -1.6, dir: -1 },
    ];
    return live.tier === 'low' ? all.slice(0, 4) : all;
  }, [side]);

  const gears = useMemo(() => {
    const geos = new Map<number, ExtrudeGeometry>();
    for (const sp of specs) if (!geos.has(sp.teeth)) geos.set(sp.teeth, gearGeometry(sp.teeth));
    const mats = [
      new MeshStandardMaterial({ color: '#7a5d31', metalness: 0.85, roughness: 0.42, emissive: new Color(accent).multiplyScalar(0.05), transparent: true }),
      new MeshStandardMaterial({ color: '#4d4a48', metalness: 0.9, roughness: 0.4, transparent: true }),
    ];
    const meshes = specs.map((sp, i) => {
      const m = new Mesh(geos.get(sp.teeth), mats[i % 2 === 0 ? 0 : 1]);
      m.frustumCulled = false;
      m.renderOrder = 11;
      return m;
    });
    return { geos, mats, meshes };
  }, [specs, accent]);

  const featherGeo = useMemo(featherGeometry, []);
  const featherMat = useMemo(
    () => new MeshStandardMaterial({ color: '#1b1815', metalness: 0.75, roughness: 0.38, side: DoubleSide, transparent: true }),
    [],
  );

  const arc = useMemo(() => {
    const geo = new BufferGeometry();
    const n = BOLTS * BOLT_SEGS * 2;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 4);
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('color', new BufferAttribute(col, 4));
    const mat = new LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest: false });
    const lines = new LineSegments(geo, mat);
    lines.frustumCulled = false;
    lines.renderOrder = 13;
    return { geo, mat, lines, pos, col };
  }, []);

  const NS = Math.round(60 * tierScale());
  const sparks = useMemo(() => createField(NS, { color: accent, hot: '#fff1d6', additive: true, frame }), [NS, accent, frame]);

  useEffect(
    () => () => {
      gears.geos.forEach((g) => g.dispose());
      gears.mats.forEach((m) => m.dispose());
      featherGeo.dispose();
      featherMat.dispose();
      arc.geo.dispose();
      arc.mat.dispose();
      sparks.dispose();
    },
    [gears, featherGeo, featherMat, arc, sparks],
  );

  const accCol = useMemo(() => new Color(accent).lerp(new Color('#ffffff'), 0.45), [accent]);

  const sim = useMemo(() => {
    const a = (n: number) => new Float32Array(n);
    return {
      t: 0,
      ready: false,
      o: new Object3D(),
      theta: a(specs.length), boost: a(specs.length), gx: a(specs.length), gy: a(specs.length), gr: a(specs.length),
      fx: a(NF), fy: a(NF), fz: a(NF), fvx: a(NF), fvy: a(NF), rx: a(NF), ry: a(NF), rz: a(NF),
      wx: a(NF), wy: a(NF), wz: a(NF), fs: a(NF), ph: a(NF),
      sx: a(NS), sy: a(NS), svx: a(NS), svy: a(NS), sl: a(NS), snext: 0,
      boltT: 0,
      activity: 0,
      spawnFeather(i: number, initial: boolean, ew: number, eh: number) {
        this.fx[i] = (Math.random() < 0.5 ? -1 : 1) * Math.pow(Math.random(), 0.55) * ew;
        this.fy[i] = initial ? (Math.random() * 2 - 1) * eh : eh + 0.5 + Math.random() * 1.2;
        this.fz[i] = -1 + Math.random() * 2;
        this.fvx[i] = 0;
        this.fvy[i] = -(0.22 + Math.random() * 0.3);
        this.rx[i] = Math.random() * 6.283;
        this.ry[i] = Math.random() * 6.283;
        this.rz[i] = Math.random() * 6.283;
        this.wx[i] = (Math.random() - 0.5) * 1.2;
        this.wy[i] = (Math.random() - 0.5) * 1.6;
        this.wz[i] = (Math.random() - 0.5) * 0.8;
        this.fs[i] = 0.7 + Math.random() * 0.7;
        this.ph[i] = Math.random() * 6.283;
      },
    };
  }, [specs, NF, NS]);

  useFrame((_, rawDt) => {
    const w = fxWeight[id] ?? 0;
    const g = groupRef.current;
    const fm = feathers.current;
    if (!g || !fm) return;
    fm.visible = arc.lines.visible = sparks.points.visible = w > 0.01;
    // engrenagens 3D desligadas: a camada pintada do Corvo (public/recortes/corvo/engrenagens.webp) faz esse papel
    g.visible = ENGRENAGENS_3D && w > 0.01;
    if (amb.current) amb.current.intensity = 0.55 * w;
    if (sun.current) sun.current.intensity = 2.2 * w;
    if (w <= 0.01) {
      if (lamp.current) lamp.current.intensity = 0;
      return;
    }
    const rm = live.reducedMotion;
    const dt = Math.min(rawDt, 0.05) * (rm ? 0.35 : 1);
    const aspect = size.width / size.height;
    const e = halfExtents(0, aspect);
    updateFrame(frame, side, size.width, size.height, e.h);
    sparks.setPixels(size.height, dpr);
    sparks.mat.uniforms.uWeight.value = w;
    for (const m of gears.mats) m.opacity = 0.72 * w;
    featherMat.opacity = 0.9 * w;
    arc.mat.opacity = w;

    const m = mouseAt(0, aspect);
    motion.update(m.x, m.y, rawDt);
    const mx = m.x;
    const my = m.y;
    sim.t += dt;
    const t = sim.t;
    if (lamp.current) {
      lamp.current.position.set(mx, my, 2.2);
      lamp.current.intensity = 40 * w;
    }

    if (!sim.ready) {
      for (let i = 0; i < NF; i++) sim.spawnFeather(i, true, e.w, e.h);
      sim.ready = true;
    }

    // engrenagens: posição pela quina, giro encaixado com a engrenagem anterior
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const rp = sp.teeth * MODULE;
      sim.gr[i] = rp;
      if (sp.prev < 0 && sp.anchor) {
        sim.gx[i] = sp.anchor[0] * e.w;
        sim.gy[i] = sp.anchor[1] * e.h;
      } else {
        const pr = sim.gr[sp.prev];
        sim.gx[i] = sim.gx[sp.prev] + Math.cos(sp.phi) * (pr + rp);
        sim.gy[i] = sim.gy[sp.prev] + Math.sin(sp.phi) * (pr + rp);
      }
      const dx = mx - sim.gx[i];
      const dy = my - sim.gy[i];
      const near = Math.exp(-(dx * dx + dy * dy) / (2.6 * 2.6));
      // a âncora acelera perto do cursor; as encaixadas seguem pela razão dos dentes
      if (sp.prev < 0) {
        sim.boost[i] += ((rm ? 1 : 1 + 5 * near) - sim.boost[i]) * Math.min(1, dt * 2.5);
        sim.theta[i] += ((sp.dir * 9 * sim.boost[i]) / sp.teeth) * dt;
      } else {
        const prev = specs[sp.prev];
        const pTeeth = prev.teeth;
        const p = (Math.PI * 2) / sp.teeth;
        sim.boost[i] = sim.boost[sp.prev];
        sim.theta[i] = -sim.theta[sp.prev] * (pTeeth / sp.teeth) + sp.phi * (1 + pTeeth / sp.teeth) + Math.PI - p / 2;
      }
      const mesh = gears.meshes[i];
      // no celular só a corrente de baixo, que fica atrás do texto; as de cima cobririam o retrato
      mesh.visible = size.width > 860 || i < 2;
      mesh.position.set(sim.gx[i], sim.gy[i], sp.z);
      mesh.rotation.z = sim.theta[i];
    }

    // penas: caem, giram e são levadas pela rajada do mouse
    const o = sim.o;
    for (let i = 0; i < NF; i++) {
      const dx = sim.fx[i] - mx;
      const dy = sim.fy[i] - my;
      const f = Math.exp(-(dx * dx + dy * dy) / (1.8 * 1.8));
      sim.fvx[i] += (Math.sin(t * 0.7 + sim.ph[i]) * 0.2 - sim.fvx[i] * 0.9 + motion.vx * f * 0.1 * (rm ? 0 : 1)) * dt;
      sim.fvy[i] += ((-0.32 - sim.fvy[i]) * 0.9 + motion.vy * f * 0.1 * (rm ? 0 : 1)) * dt;
      sim.fx[i] += sim.fvx[i] * dt;
      sim.fy[i] += sim.fvy[i] * dt;
      sim.rx[i] += sim.wx[i] * dt;
      sim.ry[i] += (sim.wy[i] + f * motion.speed * 0.1) * dt;
      sim.rz[i] += (sim.wz[i] + sim.fvx[i] * 0.6) * dt;
      if (sim.fy[i] < -e.h - 0.6) sim.spawnFeather(i, false, e.w, e.h);
      o.position.set(sim.fx[i], sim.fy[i], sim.fz[i]);
      o.rotation.set(sim.rx[i], sim.ry[i], sim.rz[i]);
      const fade = Math.min(1, (e.h + 0.6 - sim.fy[i]) / 0.6, (sim.fy[i] + e.h + 1.8) / 0.6);
      o.scale.setScalar(Math.max(0.001, sim.fs[i] * (0.25 + 0.75 * frameMask(frame, sim.fx[i], sim.fy[i])) * fade));
      o.updateMatrix();
      fm.setMatrixAt(i, o.matrix);
    }
    fm.instanceMatrix.needsUpdate = true;

    // arcos elétricos: o cursor em movimento é a faísca; parado, o brilho morre
    sim.activity = Math.min(1, sim.activity * Math.pow(0.12, dt) + (rm ? 0 : motion.speed * dt * 0.35));
    sim.boltT -= dt;
    const BP = arc.pos;
    const BC = arc.col;
    if (sim.boltT <= 0) {
      sim.boltT = 0.05 + Math.random() * 0.05;
      let k = 0;
      let c = 0;
      for (let b = 0; b < BOLTS; b++) {
        const on = Math.random() < 0.35 + sim.activity * 0.65 && sim.activity > 0.04;
        const ang = Math.random() * 6.283;
        const len = 0.45 + Math.random() * 0.9;
        const ex = mx + Math.cos(ang) * len;
        const ey = my + Math.sin(ang) * len;
        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);
        let px = mx;
        let py = my;
        for (let s = 0; s < BOLT_SEGS; s++) {
          const u = (s + 1) / BOLT_SEGS;
          const jit = s === BOLT_SEGS - 1 ? 0 : (Math.random() - 0.5) * 0.28 * len;
          const qx = mx + (ex - mx) * u + nx * jit;
          const qy = my + (ey - my) * u + ny * jit;
          const a = on ? (1 - u * 0.7) * Math.min(1, 0.4 + sim.activity) : 0;
          BP[k] = px;
          BP[k + 1] = py;
          BP[k + 2] = 1;
          BP[k + 3] = qx;
          BP[k + 4] = qy;
          BP[k + 5] = 1;
          for (let q = 0; q < 2; q++) {
            BC[c] = accCol.r;
            BC[c + 1] = accCol.g;
            BC[c + 2] = accCol.b;
            BC[c + 3] = a;
            c += 4;
          }
          k += 6;
          px = qx;
          py = qy;
        }
      }
      (arc.geo.attributes.position as BufferAttribute).needsUpdate = true;
      (arc.geo.attributes.color as BufferAttribute).needsUpdate = true;
    }

    // faíscas: saem do cursor quando há atividade e caem
    const SP = sparks.pos;
    sim.snext -= dt;
    for (let i = 0; i < NS; i++) {
      if (sim.sl[i] <= 0) {
        if (sim.snext <= 0 && sim.activity > 0.1) {
          sim.sl[i] = 0.35 + Math.random() * 0.5;
          sim.sx[i] = mx + (Math.random() - 0.5) * 0.3;
          sim.sy[i] = my + (Math.random() - 0.5) * 0.3;
          const a = Math.random() * 6.283;
          const sp = 0.8 + Math.random() * 2.2;
          sim.svx[i] = Math.cos(a) * sp + motion.vx * 0.1;
          sim.svy[i] = Math.sin(a) * sp + motion.vy * 0.1;
          sim.snext = 0.012;
        } else {
          sparks.alpha[i] = 0;
          continue;
        }
      }
      sim.sl[i] -= dt;
      sim.svy[i] -= 3 * dt;
      sim.svx[i] *= Math.pow(0.2, dt);
      sim.sx[i] += sim.svx[i] * dt;
      sim.sy[i] += sim.svy[i] * dt;
      sparks.alpha[i] = Math.min(1, sim.sl[i] * 3);
      sparks.heat[i] = Math.min(1, sim.sl[i] * 2.5);
      sparks.size[i] = 0.05;
      SP[i * 3] = sim.sx[i];
      SP[i * 3 + 1] = sim.sy[i];
      SP[i * 3 + 2] = 1;
    }
    sparks.commit();
  });

  return (
    <group>
      <ambientLight ref={amb} intensity={0} />
      <directionalLight ref={sun} position={[-3, 4, 6]} intensity={0} color="#ffe7c2" />
      <pointLight ref={lamp} color={accent} distance={10} decay={1.4} intensity={0} />
      <group ref={groupRef}>
        {gears.meshes.map((m, i) => (
          <primitive key={i} object={m} />
        ))}
      </group>
      <instancedMesh ref={feathers} args={[featherGeo, featherMat, NF]} frustumCulled={false} renderOrder={11} />
      <primitive object={arc.lines} />
      <primitive object={sparks.points} />
    </group>
  );
}
