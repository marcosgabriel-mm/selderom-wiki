import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  PointLight,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { personagens } from '../../data';
import { fxWeight, mouseAt, type FxProps } from './common';

const COUNT = 64;
const FAR = -34;
const NEAR = 9.5;

function arrowGeometry() {
  const shaft = new CylinderGeometry(0.022, 0.022, 2.4, 6);
  shaft.rotateX(Math.PI / 2);
  const head = new ConeGeometry(0.08, 0.32, 4);
  head.rotateX(Math.PI / 2);
  head.translate(0, 0, 1.36);
  const fl = (rot: number) => {
    const g = new BoxGeometry(0.006, 0.14, 0.38);
    g.translate(0, 0.08, -1.02);
    g.rotateZ(rot);
    return g;
  };
  return mergeGeometries([shaft, head, fl(0), fl((Math.PI * 2) / 3), fl((Math.PI * 4) / 3)]);
}

/**
 * Mike: flechas vindo do fundo e saindo da tela. O mouse empurra as flechas
 * (deslocamento com mola) e é uma luz azul que as ilumina.
 */
export function Arrows({ id, accent }: FxProps) {
  const mesh = useRef<InstancedMesh>(null);
  const light = useRef<PointLight>(null);
  const { size } = useThree();
  const geom = useMemo(arrowGeometry, []);
  const mat = useMemo(
    () =>
      new MeshStandardMaterial({
        color: new Color('#2a2018'),
        roughness: 0.55,
        metalness: 0.35,
        emissive: new Color(accent),
        emissiveIntensity: 0.16,
        transparent: true,
      }),
    [accent],
  );

  // lado do retrato (pares à esquerda): as flechas nascem desse lado e nas bordas, longe do texto
  const side = personagens.findIndex((p) => p.id === id) % 2 === 0 ? -1 : 1;
  const sim = useMemo(() => {
    const pos = Array.from({ length: COUNT }, () => new Vector3());
    const vel = Array.from({ length: COUNT }, () => new Vector3());
    const off = Array.from({ length: COUNT }, () => new Vector3());
    const offV = Array.from({ length: COUNT }, () => new Vector3());
    const spawn = (i: number, initial: boolean) => {
      const x = side * (Math.random() * 5.4 - 0.4);
      const y = (Math.random() - 0.5) * 5.6;
      pos[i].set(x, y, initial ? FAR + Math.random() * (NEAR - FAR) : FAR - Math.random() * 10);
      // leve divergência: as flechas abrem em leque ao se aproximar
      vel[i].set(x * 0.07 + side * 0.15, y * 0.06, 15 + Math.random() * 9);
      off[i].set(0, 0, 0);
      offV[i].set(0, 0, 0);
    };
    for (let i = 0; i < COUNT; i++) spawn(i, true);
    return { pos, vel, off, offV, spawn };
  }, [side]);

  const o = useMemo(() => new Object3D(), []);
  const q = useMemo(() => new Quaternion(), []);
  const dir = useMemo(() => new Vector3(), []);
  const fwd = useMemo(() => new Vector3(0, 0, 1), []);

  useFrame((_, rawDt) => {
    const w = fxWeight[id] ?? 0;
    if (!mesh.current) return;
    mesh.current.visible = w > 0.01;
    if (w <= 0.01) return;
    const dt = Math.min(rawDt, 0.05);
    const aspect = size.width / size.height;
    mat.opacity = w;
    for (let i = 0; i < COUNT; i++) {
      const p = sim.pos[i];
      p.addScaledVector(sim.vel[i], dt);
      if (p.z > NEAR) sim.spawn(i, false);
      // mouse no plano da flecha: empurra para fora, com mola
      const m = mouseAt(p.z, aspect);
      const dx = p.x + sim.off[i].x - m.x;
      const dy = p.y + sim.off[i].y - m.y;
      const d2 = dx * dx + dy * dy;
      const reach = 1.4;
      const f = Math.exp(-d2 / (reach * reach)) * 26;
      const inv = 1 / Math.sqrt(d2 + 1e-4);
      const ov = sim.offV[i];
      ov.x += (dx * inv * f - sim.off[i].x * 9) * dt;
      ov.y += (dy * inv * f - sim.off[i].y * 9) * dt;
      ov.multiplyScalar(Math.pow(0.04, dt));
      sim.off[i].addScaledVector(ov, dt);

      o.position.set(p.x + sim.off[i].x, p.y + sim.off[i].y, p.z);
      dir.copy(sim.vel[i]).addScaledVector(ov, 1.2).normalize();
      q.setFromUnitVectors(fwd, dir);
      o.quaternion.copy(q);
      const fade = Math.min(1, (p.z - FAR) / 8);
      o.scale.setScalar(Math.max(0.001, fade));
      o.updateMatrix();
      mesh.current.setMatrixAt(i, o.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
    if (light.current) {
      const m = mouseAt(2, aspect);
      light.current.position.set(m.x, m.y, 2);
      light.current.intensity = 34 * w;
    }
  });

  return (
    <group>
      <ambientLight intensity={0.35} />
      <directionalLight position={[3, 4, 6]} intensity={1.4} />
      <pointLight ref={light} color={accent} distance={14} decay={1.4} />
      <instancedMesh ref={mesh} args={[geom, mat, COUNT]} frustumCulled={false} />
    </group>
  );
}
