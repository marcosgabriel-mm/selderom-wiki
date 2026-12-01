import { Html, MapControls, useTexture } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  PointLight,
  SRGBColorSpace,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { MapControls as MapControlsImpl } from 'three-stdlib';
import { live } from '../landing/store';

export interface Pin {
  id: string;
  nome: string;
  sub?: string;
  x: number;
  y: number;
  nota?: string;
  mapa?: string;
  destaque?: boolean;
}

interface Props {
  src: string;
  aspect: number; // largura / altura da imagem
  pins: Pin[];
  selected: string | null;
  hover: string | null;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  editMode: boolean;
  onPick: (x: number, y: number) => void;
}

const W = 16;

/** Mapa visto à luz de um lampião: relevo da tinta, névoa e pinos de luz. */
export function MapScene({ src, aspect, pins, selected, hover, onSelect, onHover, editMode, onPick }: Props) {
  const H = W / aspect;
  const tex = useTexture(src);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  const controls = useRef<MapControlsImpl>(null);
  const lamp = useRef<PointLight>(null);
  const plane = useRef<Mesh>(null);
  const { camera, gl } = useThree();
  const fly = useRef<{ target: Vector3; pos: Vector3 } | null>(null);
  const lampTarget = useMemo(() => new Vector3(0, 1.4, 0), []);

  const toWorld = (p: { x: number; y: number }) => new Vector3((p.x - 0.5) * W, 0, (p.y - 0.5) * H);

  // voo até o pino selecionado
  useEffect(() => {
    if (!selected) return;
    const p = pins.find((q) => q.id === selected);
    if (!p) return;
    const t = toWorld(p);
    fly.current = { target: t, pos: t.clone().add(new Vector3(0, 4.2, 3.6)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  // reenquadra ao trocar de mapa
  useEffect(() => {
    fly.current = { target: new Vector3(0, 0, 0), pos: new Vector3(0, H * 0.95, H * 0.62) };
  }, [src, H]);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const cancel = () => (fly.current = null);
    c.addEventListener('start', cancel);
    return () => c.removeEventListener('start', cancel);
  }, []);

  const ray = useMemo(() => new Vector2(), []);
  useFrame((state, dt) => {
    const c = controls.current;
    if (fly.current && c) {
      const k = Math.min(1, dt * 2.6);
      c.target.lerp(fly.current.target, k);
      camera.position.lerp(fly.current.pos, k);
      if (camera.position.distanceTo(fly.current.pos) < 0.02) fly.current = null;
      c.update();
    }
    // limites do pan
    if (c) {
      c.target.x = Math.max(-W / 2, Math.min(W / 2, c.target.x));
      c.target.z = Math.max(-H / 2, Math.min(H / 2, c.target.z));
    }
    // o lampião segue o mouse sobre o pergaminho
    ray.set(live.mouse.x, live.mouse.y);
    state.raycaster.setFromCamera(ray, camera);
    if (plane.current) {
      const hit = state.raycaster.intersectObject(plane.current, false)[0];
      if (hit) lampTarget.set(hit.point.x, 1.3, hit.point.z);
    }
    if (lamp.current) {
      lamp.current.position.lerp(lampTarget, Math.min(1, dt * 5));
      lamp.current.intensity = 18 + Math.sin(state.clock.elapsedTime * 7.3) * 0.8 + Math.sin(state.clock.elapsedTime * 3.1) * 1.2;
    }
  });

  const handlePlaneClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4) return; // foi arrasto
    if (editMode && e.uv) {
      onPick(Number(e.uv.x.toFixed(3)), Number((1 - e.uv.y).toFixed(3)));
      return;
    }
    onSelect(null);
  };

  return (
    <>
      <color attach="background" args={['#050506']} />
      <fog attach="fog" args={['#050506', 12, 30]} />
      <ambientLight intensity={0.28} />
      <directionalLight position={[-6, 5, -4]} intensity={0.55} color="#d9cfbd" />
      <pointLight ref={lamp} color="#ffcf8f" intensity={18} distance={9} decay={1.6} position={[0, 1.4, 0]} />

      <mesh ref={plane} rotation-x={-Math.PI / 2} onClick={handlePlaneClick}>
        <planeGeometry args={[W, H]} />
        <meshStandardMaterial
          map={tex}
          bumpMap={tex}
          bumpScale={-3.2}
          roughness={0.92}
          metalness={0}
          color="#d8d0c2"
        />
      </mesh>
      {/* borda: o pergaminho termina na escuridão */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01}>
        <planeGeometry args={[W * 3, H * 3]} />
        <meshBasicMaterial color="#050506" side={DoubleSide} />
      </mesh>

      <Clouds w={W} h={H} />

      {pins.map((p) => (
        <PinMark
          key={p.id}
          pin={p}
          pos={toWorld(p)}
          active={p.id === selected || p.id === hover}
          onSelect={onSelect}
          onHover={onHover}
        />
      ))}

      <MapControls
        ref={controls}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={2.6}
        maxDistance={H * 1.6}
        minPolarAngle={0.15}
        maxPolarAngle={1.05}
        minAzimuthAngle={-0.6}
        maxAzimuthAngle={0.6}
        screenSpacePanning={false}
        domElement={gl.domElement}
      />
    </>
  );
}

function PinMark({
  pin,
  pos,
  active,
  onSelect,
  onHover,
}: {
  pin: Pin;
  pos: Vector3;
  active: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const mystery = pin.nome === '???';
  const color = mystery ? '#ff5a4f' : '#37f8fb';
  const height = pin.destaque ? 1.6 : 0.95;
  const beam = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uColor: { value: new Color(color) }, uTime: { value: 0 }, uActive: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor; uniform float uTime, uActive;
          varying vec2 vUv;
          void main(){
            float fade = pow(1.0 - vUv.y, 1.6);
            float flick = 0.85 + 0.15 * sin(uTime * 3.0 + vUv.y * 12.0);
            gl_FragColor = vec4(uColor * (1.2 + uActive), fade * flick * (0.55 + uActive * 0.45));
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      }),
    [color],
  );
  const ring = useRef<Mesh>(null);
  useFrame((s) => {
    beam.uniforms.uTime.value = s.clock.elapsedTime;
    const u = beam.uniforms.uActive;
    u.value += ((active ? 1 : 0) - u.value) * 0.12;
    if (ring.current) {
      const t = (s.clock.elapsedTime * 0.6 + pos.x) % 1;
      ring.current.scale.setScalar(0.4 + t * (pin.destaque ? 1.4 : 0.9));
      (ring.current.material as unknown as { opacity: number }).opacity = (1 - t) * 0.5;
    }
  });

  return (
    <group position={pos}>
      <mesh position-y={height / 2} material={beam}>
        <cylinderGeometry args={[0.018, 0.05, height, 8, 1, true]} />
      </mesh>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.01}>
        <ringGeometry args={[0.16, 0.19, 40]} />
        <meshBasicMaterial color={color} transparent opacity={0.5} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* alvo de clique generoso */}
      <mesh
        position-y={0.3}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(pin.id);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          onHover(null);
          document.body.style.cursor = '';
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(pin.id);
        }}
      >
        <sphereGeometry args={[0.32, 10, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <Html position={[0, height + 0.12, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
        <div className={`map-label ${pin.destaque ? 'is-big' : ''} ${active ? 'is-active' : ''} ${mystery ? 'is-mystery' : ''}`}>
          <b>{pin.nome}</b>
          {pin.sub && <small>{pin.sub}</small>}
        </div>
      </Html>
    </group>
  );
}

/** Névoa baixa passando sobre o mapa. */
function Clouds({ w, h }: { w: number; h: number }) {
  const count = live.tier === 'high' ? 70 : 32;
  const geo = useMemo(() => {
    const g = new BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * w * 1.3;
      pos[i * 3 + 1] = 0.5 + Math.random() * 1.6;
      pos[i * 3 + 2] = (Math.random() - 0.5) * h * 1.3;
      seed[i] = Math.random();
    }
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new BufferAttribute(seed, 1));
    return g;
  }, [count, w, h]);
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uW: { value: w } },
        vertexShader: /* glsl */ `
          uniform float uTime, uW;
          attribute float aSeed;
          varying float vA;
          void main(){
            vec3 p = position;
            p.x = mod(p.x + uTime * (0.08 + aSeed * 0.12) + uW * 0.65, uW * 1.3) - uW * 0.65;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = (260.0 + aSeed * 420.0) / -mv.z;
            vA = 0.05 + aSeed * 0.07;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vA;
          void main(){
            float d = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.0, d);
            gl_FragColor = vec4(vec3(0.78, 0.76, 0.72), a * a * vA);
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    [w],
  );
  useFrame((s) => (mat.uniforms.uTime.value = s.clock.elapsedTime));
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}
